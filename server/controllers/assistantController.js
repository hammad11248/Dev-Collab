import mongoose from 'mongoose';
import AIUsage from '../models/AIUsage.js';
import ChatSession from '../models/ChatSession.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { AppError } from '../middleware/errorHandler.js';
import { sendSuccess } from '../services/response.js';
import {
  buildSessionTitle,
  streamAssistantTurn,
} from '../services/assistantService.js';

function writeSseEvent(res, eventName, data) {
  if (res.writableEnded || res.destroyed) return;
  res.write(`event: ${eventName}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

/**
 * POST /api/ai/assistant
 * Streams assistant reply via SSE (token, done, error events).
 */
export const chatWithAssistant = asyncHandler(async (req, res, next) => {
  const { sessionId, message, pagePath } = req.body;

  let session = null;
  let isNewSession = false;

  if (sessionId) {
    session = await ChatSession.findById(sessionId);
    if (!session) {
      return next(new AppError('Chat session not found.', 404));
    }
    if (session.user.toString() !== req.user._id.toString()) {
      return next(new AppError('You do not have permission to access this chat session.', 403));
    }
  } else {
    isNewSession = true;
    session = new ChatSession({
      user: req.user._id,
      title: buildSessionTitle(message),
      messages: [],
    });
  }

  const historySnapshot = session.messages.map((m) => ({
    role: m.role,
    content: m.content,
  }));

  // Set SSE headers
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const abortController = new AbortController();
  let clientDisconnected = false;

  const handleClose = () => {
    if (!res.writableEnded) {
      clientDisconnected = true;
      abortController.abort();
    }
  };
  res.on('close', handleClose);

  const startTime = Date.now();
  let succeeded = false;
  let streamedText = '';

  try {
    const result = await streamAssistantTurn({
      historyMessages: historySnapshot,
      message,
      pagePath,
      user: req.user,
      abortSignal: abortController.signal,
      onToken: (tokenText) => {
        streamedText += tokenText;
        writeSseEvent(res, 'token', { text: tokenText });
      },
    });

    const finalText = (result.text || streamedText || '').trim();

    if (result.aborted || clientDisconnected) {
      // On client abort: save user message + any non-empty partial assistant reply; do not log as failure.
      session.messages.push({ role: 'user', content: message });
      if (finalText.length > 0) {
        session.messages.push({ role: 'assistant', content: finalText });
      }
      await session.save();
      if (isNewSession) {
        await ChatSession.pruneExcessSessions(req.user._id);
      }
      succeeded = true;
      if (!res.writableEnded) {
        res.end();
      }
      return;
    }

    if (!finalText) {
      throw new AppError('The assistant returned an empty response. Please try again.', 503);
    }

    session.messages.push({ role: 'user', content: message });
    session.messages.push({ role: 'assistant', content: finalText });
    if (session.messages.length === 2 && (!session.title || session.title === 'New chat')) {
      session.title = buildSessionTitle(message);
    }

    await session.save();
    if (isNewSession) {
      await ChatSession.pruneExcessSessions(req.user._id);
    }

    succeeded = true;
    writeSseEvent(res, 'done', {
      sessionId: session._id.toString(),
      title: session.title,
    });
    res.end();
  } catch (error) {
    if (clientDisconnected) {
      session.messages.push({ role: 'user', content: message });
      const partial = streamedText.trim();
      if (partial.length > 0) {
        session.messages.push({ role: 'assistant', content: partial });
      }
      await session.save().catch(() => {});
      if (isNewSession) {
        await ChatSession.pruneExcessSessions(req.user._id).catch(() => {});
      }
      succeeded = true;
      if (!res.writableEnded) res.end();
      return;
    }

    const safeMessage =
      error instanceof AppError
        ? error.message
        : 'The assistant is temporarily unavailable. Please try again.';
    writeSseEvent(res, 'error', { message: safeMessage });
    if (!res.writableEnded) {
      res.end();
    }
  } finally {
    res.off('close', handleClose);
    await AIUsage.create({
      user: req.user._id,
      feature: 'assistant',
      success: succeeded,
      latencyMs: Math.max(0, Date.now() - startTime),
    }).catch(() => {});
  }
});

/**
 * GET /api/ai/assistant/sessions
 * Lists the signed-in user's chat sessions, newest first.
 */
export const listAssistantSessions = asyncHandler(async (req, res) => {
  const sessions = await ChatSession.find({ user: req.user._id })
    .sort({ updatedAt: -1 })
    .select('title createdAt updatedAt messages')
    .lean();

  return sendSuccess(res, {
    statusCode: 200,
    data: {
      items: sessions.map((s) => ({
        _id: s._id,
        title: s.title,
        messageCount: s.messages?.length || 0,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
      })),
    },
    message: 'Chat sessions loaded.',
  });
});

async function loadOwnedSession(sessionId, userId) {
  if (!mongoose.Types.ObjectId.isValid(sessionId)) {
    throw new AppError('Invalid chat session ID.', 400);
  }
  const session = await ChatSession.findById(sessionId);
  if (!session) {
    throw new AppError('Chat session not found.', 404);
  }
  if (session.user.toString() !== userId.toString()) {
    throw new AppError('You do not have permission to access this chat session.', 403);
  }
  return session;
}

/**
 * GET /api/ai/assistant/sessions/:id
 */
export const getAssistantSession = asyncHandler(async (req, res) => {
  const session = await loadOwnedSession(req.params.id, req.user._id);

  return sendSuccess(res, {
    statusCode: 200,
    data: { session },
    message: 'Chat session loaded.',
  });
});

/**
 * PATCH /api/ai/assistant/sessions/:id
 */
export const renameAssistantSession = asyncHandler(async (req, res) => {
  const session = await loadOwnedSession(req.params.id, req.user._id);
  session.title = req.body.title;
  await session.save();

  return sendSuccess(res, {
    statusCode: 200,
    data: { session },
    message: 'Chat session renamed.',
  });
});

/**
 * DELETE /api/ai/assistant/sessions/:id
 */
export const deleteAssistantSession = asyncHandler(async (req, res) => {
  const session = await loadOwnedSession(req.params.id, req.user._id);
  await session.deleteOne();

  return sendSuccess(res, {
    statusCode: 200,
    data: null,
    message: 'Chat session deleted.',
  });
});

/**
 * DELETE /api/ai/assistant/sessions
 */
export const clearAssistantSessions = asyncHandler(async (req, res) => {
  await ChatSession.deleteMany({ user: req.user._id });

  return sendSuccess(res, {
    statusCode: 200,
    data: null,
    message: 'All chat sessions cleared.',
  });
});
