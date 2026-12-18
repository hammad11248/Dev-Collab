import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

export const DEFAULT_TIMEOUT_MS = 20000;
export const DEFAULT_MAX_INPUT_CHARS = 8000;

let cachedClient = null;
let cachedKey = '';

function getAiConfig() {
  const apiKey = process.env.GEMINI_API_KEY || env.geminiApiKey || '';
  const model = process.env.GEMINI_MODEL || env.geminiModel || '';

  if (!apiKey || !model) {
    throw new AppError(
      'AI features are currently unavailable because the server AI configuration is not set.',
      503
    );
  }

  return { apiKey, model };
}

function getClient(apiKey) {
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({ apiKey });
    cachedKey = apiKey;
  }
  return cachedClient;
}

/**
 * Strips optional markdown code fences (```json ... ``` or ``` ... ```) from model text.
 */
export function stripCodeFences(rawText) {
  const trimmed = String(rawText || '').trim();
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

/**
 * Maps raw Gemini/network errors into safe, user-friendly AppErrors without leaking keys or internals.
 */
export function mapProviderError(error) {
  if (error instanceof AppError) {
    return error;
  }

  const status = error?.status || error?.statusCode || error?.response?.status;
  const msg = String(error?.message || '').toLowerCase();

  if (
    error?.name === 'AbortError' ||
    error?.code === 'ETIMEDOUT' ||
    msg.includes('timed out') ||
    msg.includes('timeout')
  ) {
    return new AppError(
      'The AI service took too long to respond. Please try again in a moment.',
      504
    );
  }

  if (
    status === 429 ||
    msg.includes('quota') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit')
  ) {
    return new AppError(
      'AI usage quota has been temporarily reached. Please wait a bit and try again.',
      429
    );
  }

  if (msg.includes('safety') || msg.includes('blocked')) {
    return new AppError(
      'The AI could not process these notes due to content safety filters. Try rephrasing.',
      422
    );
  }

  if (status === 401 || status === 403 || msg.includes('api key')) {
    return new AppError('AI service is temporarily unavailable due to configuration.', 503);
  }

  return new AppError(
    'The AI service is temporarily unavailable. You can continue editing manually or retry.',
    503
  );
}

function validatePromptInput(prompt, maxInputChars) {
  const text = String(prompt || '').trim();
  if (!text) {
    throw new AppError('AI prompt cannot be empty.', 400);
  }
  if (text.length > maxInputChars) {
    throw new AppError(`AI input exceeds maximum length of ${maxInputChars} characters.`, 400);
  }
  return text;
}

async function callModelWithTimeout({
  prompt,
  systemInstruction,
  responseMimeType,
  timeoutMs,
  clientOverride = null,
}) {
  const { apiKey, model } = getAiConfig();
  const client = clientOverride || getClient(apiKey);
  const controller = new AbortController();

  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new AppError('The AI service took too long to respond. Please try again.', 504));
    }, timeoutMs);
  });

  try {
    const config = {
      abortSignal: controller.signal,
    };
    if (systemInstruction) config.systemInstruction = systemInstruction;
    if (responseMimeType) config.responseMimeType = responseMimeType;

    const response = await Promise.race([
      client.models.generateContent({
        model,
        contents: prompt,
        config,
      }),
      timeoutPromise,
    ]);

    const blockReason = response?.candidates?.[0]?.finishReason;
    if (blockReason && String(blockReason).toUpperCase() === 'SAFETY') {
      throw new AppError(
        'The AI could not generate a response due to safety filters. Try rephrasing your notes.',
        422
      );
    }

    const text = typeof response?.text === 'function' ? response.text() : response?.text;
    if (!text || !String(text).trim()) {
      throw new AppError('The AI service returned an empty response. Please try again.', 503);
    }

    return String(text).trim();
  } catch (error) {
    throw mapProviderError(error);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Generates plain text from Gemini with timeout and input validation.
 */
export async function generateText({
  prompt,
  systemInstruction = '',
  maxInputChars = DEFAULT_MAX_INPUT_CHARS,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  clientOverride = null,
}) {
  const cleanPrompt = validatePromptInput(prompt, maxInputChars);
  return callModelWithTimeout({
    prompt: cleanPrompt,
    systemInstruction,
    timeoutMs,
    clientOverride,
  });
}

/**
 * Generates and Zod-validates structured JSON from Gemini.
 * Strips code fences and retries once if the first output is invalid JSON or fails Zod validation.
 */
export async function generateJson({
  prompt,
  systemInstruction = '',
  schema,
  maxInputChars = DEFAULT_MAX_INPUT_CHARS,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  clientOverride = null,
}) {
  if (!schema) {
    throw new Error('generateJson requires a Zod schema');
  }

  const cleanPrompt = validatePromptInput(prompt, maxInputChars);
  const strictSystemInstruction = [
    systemInstruction,
    'Return ONLY a single valid JSON object matching the requested schema. Do not wrap output in markdown code fences or include extra prose.',
  ]
    .filter(Boolean)
    .join('\n\n');

  let lastValidationIssue = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const attemptPrompt =
      attempt === 0
        ? cleanPrompt
        : `${cleanPrompt}\n\nPrevious response was invalid (${lastValidationIssue}). Return ONLY valid JSON matching all schema constraints.`;

    const rawText = await callModelWithTimeout({
      prompt: attemptPrompt,
      systemInstruction: strictSystemInstruction,
      responseMimeType: 'application/json',
      timeoutMs,
      clientOverride,
    });

    const stripped = stripCodeFences(rawText);

    try {
      const parsed = JSON.parse(stripped);
      const validated = schema.safeParse(parsed);
      if (validated.success) {
        return validated.data;
      }
      lastValidationIssue = validated.error.issues
        .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
        .join('; ');
    } catch (jsonErr) {
      lastValidationIssue = jsonErr.message || 'Invalid JSON syntax';
    }
  }

  throw new AppError(
    'The AI returned an unexpected format twice. Please try generating again.',
    503
  );
}

/**
 * Streams text from Gemini using generateContentStream with timeout, abort support,
 * optional function-calling tools, and safe error mapping.
 * Returns { text, functionCalls, aborted }.
 */
export async function generateTextStream({
  contents,
  systemInstruction = '',
  tools = null,
  maxOutputTokens = 800,
  maxInputChars = DEFAULT_MAX_INPUT_CHARS * 2,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  abortSignal = null,
  clientOverride = null,
  onChunk = null,
}) {
  if (typeof contents === 'string') {
    validatePromptInput(contents, maxInputChars);
  } else if (!Array.isArray(contents) || contents.length === 0) {
    throw new AppError('AI input cannot be empty.', 400);
  } else {
    const approxLen = JSON.stringify(contents).length;
    if (approxLen > maxInputChars * 2) {
      throw new AppError('Conversation payload exceeds maximum allowed size.', 400);
    }
  }

  const { apiKey, model } = getAiConfig();
  const client = clientOverride || getClient(apiKey);
  const controller = new AbortController();

  let timedOut = false;
  let abortedByCaller = Boolean(abortSignal?.aborted);

  const onCallerAbort = () => {
    abortedByCaller = true;
    controller.abort();
  };

  if (abortSignal) {
    if (abortSignal.aborted) {
      return { text: '', functionCalls: [], aborted: true };
    }
    abortSignal.addEventListener('abort', onCallerAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let fullText = '';
  const collectedFunctionCalls = [];

  try {
    const config = {
      abortSignal: controller.signal,
      maxOutputTokens,
    };
    if (systemInstruction) config.systemInstruction = systemInstruction;
    if (tools) config.tools = tools;

    const streamPromise = client.models.generateContentStream({
      model,
      contents,
      config,
    });

    const timeoutRace = new Promise((_, reject) => {
      const checkInterval = setInterval(() => {
        if (timedOut) {
          clearInterval(checkInterval);
          reject(new AppError('The AI service took too long to respond. Please try again.', 504));
        } else if (abortedByCaller) {
          clearInterval(checkInterval);
          const err = new Error('Aborted by caller');
          err.name = 'CallerAbortError';
          reject(err);
        }
      }, 25);
      // Unref or clear when stream resolves via finally
      streamPromise.finally(() => clearInterval(checkInterval)).catch(() => {});
    });

    const stream = await Promise.race([streamPromise, timeoutRace]);

    for await (const chunk of stream) {
      if (abortedByCaller) {
        return { text: fullText, functionCalls: collectedFunctionCalls, aborted: true };
      }
      if (timedOut) {
        throw new AppError('The AI service took too long to respond. Please try again.', 504);
      }

      const blockReason = chunk?.candidates?.[0]?.finishReason;
      if (blockReason && String(blockReason).toUpperCase() === 'SAFETY') {
        throw new AppError(
          'The assistant could not complete this reply due to safety filters. Try rephrasing.',
          422
        );
      }

      const chunkCalls = chunk?.functionCalls;
      if (Array.isArray(chunkCalls) && chunkCalls.length > 0) {
        for (const call of chunkCalls) {
          if (call?.name) {
            collectedFunctionCalls.push(call);
          }
        }
      }

      const chunkText = typeof chunk?.text === 'function' ? chunk.text() : chunk?.text;
      if (chunkText) {
        fullText += chunkText;
        if (onChunk) {
          onChunk(chunkText);
        }
      }
    }

    return {
      text: fullText,
      functionCalls: collectedFunctionCalls,
      aborted: false,
    };
  } catch (error) {
    if (abortedByCaller || error?.name === 'CallerAbortError') {
      return { text: fullText, functionCalls: collectedFunctionCalls, aborted: true };
    }
    if (timedOut) {
      throw new AppError('The AI service took too long to respond. Please try again.', 504);
    }
    throw mapProviderError(error);
  } finally {
    clearTimeout(timer);
    if (abortSignal) {
      abortSignal.removeEventListener('abort', onCallerAbort);
    }
  }
}
