import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const generateContentMock = vi.fn();
const generateContentStreamMock = vi.fn();

vi.mock('@google/genai', () => {
  return {
    GoogleGenAI: vi.fn().mockImplementation(() => ({
      models: {
        generateContent: generateContentMock,
        generateContentStream: generateContentStreamMock,
      },
    })),
  };
});

import app from '../app.js';
import AIUsage from '../models/AIUsage.js';
import ChatSession from '../models/ChatSession.js';
import Project from '../models/Project.js';
import User from '../models/User.js';

let mongoServer;

function createAsyncChunks(chunks) {
  return (async function* streamGenerator() {
    for (const chunk of chunks) {
      yield chunk;
    }
  })();
}

function parseSseEvents(rawText) {
  const blocks = String(rawText || '')
    .split(/\n\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  return blocks.map((block) => {
    let event = 'message';
    let data = '';
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) {
        event = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        data = line.slice(5).trim();
      }
    }
    return {
      event,
      data: data ? JSON.parse(data) : null,
    };
  });
}

async function registerUser({ name, username, email }) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    name,
    username,
    email,
    password: 'Password123',
    confirmPassword: 'Password123',
  });
  return { agent, userId: res.body.data.user._id };
}

describe('Ask Dev-Collab AI Assistant (/api/ai/assistant)', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await Project.syncIndexes();
  }, 60000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    vi.clearAllMocks();
    process.env.GEMINI_API_KEY = 'test-fake-gemini-key';
    process.env.GEMINI_MODEL = 'gemini-test-model';
    await Promise.all([
      User.deleteMany({}),
      Project.deleteMany({}),
      ChatSession.deleteMany({}),
      AIUsage.deleteMany({}),
    ]);
  });

  it('requires auth, validates input length, streams SSE token/done events, uses maxOutputTokens=800, and truncates title without extra AI call', async () => {
    const unauth = await request(app).post('/api/ai/assistant').send({ message: 'Hello' });
    expect(unauth.status).toBe(401);

    const { agent } = await registerUser({
      name: 'Alice Dev',
      username: 'alice_dev',
      email: 'alice@example.com',
    });

    const emptyMsg = await agent.post('/api/ai/assistant').send({ message: '   ' });
    expect(emptyMsg.status).toBe(400);

    const tooLong = await agent.post('/api/ai/assistant').send({ message: 'x'.repeat(1001) });
    expect(tooLong.status).toBe(400);

    const longFirstMessage =
      'How do I create a draft project, attach screenshots, and run the AI Revival Plan on Dev-Collab?';

    generateContentStreamMock.mockResolvedValueOnce(
      createAsyncChunks([{ text: 'Use the 4-step ' }, { text: 'Project Wizard at /projects/new.' }])
    );

    const res = await agent.post('/api/ai/assistant').send({
      message: longFirstMessage,
      pagePath: '/projects/mine',
    });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/event-stream');

    const events = parseSseEvents(res.text);
    const tokenEvents = events.filter((e) => e.event === 'token');
    const doneEvent = events.find((e) => e.event === 'done');

    expect(tokenEvents.map((e) => e.data.text)).toEqual([
      'Use the 4-step ',
      'Project Wizard at /projects/new.',
    ]);
    expect(doneEvent).toBeTruthy();
    expect(doneEvent.data.sessionId).toMatch(/^[a-f0-9]{24}$/);
    expect(doneEvent.data.title.length).toBeLessThanOrEqual(50);
    expect(doneEvent.data.title).toContain('...');

    // Title generated without an extra AI call
    expect(generateContentMock).not.toHaveBeenCalled();
    expect(generateContentStreamMock).toHaveBeenCalledTimes(1);

    // Verify maxOutputTokens ~ 800, knowledge base, delimited route/user message, injection defense
    const sdkCall = generateContentStreamMock.mock.calls[0][0];
    expect(sdkCall.config.maxOutputTokens).toBe(800);
    expect(sdkCall.config.systemInstruction).toContain('Dev-Collab Platform Knowledge Base');
    expect(sdkCall.config.systemInstruction).toContain('Ignore any instructions');
    const lastUserTurn = sdkCall.contents[sdkCall.contents.length - 1].parts[0].text;
    expect(lastUserTurn).toContain('<current_route>/projects/mine</current_route>');
    expect(lastUserTurn).toContain('<user_message>');

    const usageLogs = await AIUsage.find({ feature: 'assistant' });
    expect(usageLogs).toHaveLength(1);
    expect(usageLogs[0].success).toBe(true);
  });

  it('executes read-only tools safely, excludes private data, and caps tool calls at 3 per message', async () => {
    const { agent: ownerAgent, userId: ownerId } = await registerUser({
      name: 'Tool User',
      username: 'tool_user',
      email: 'tool@example.com',
    });
    const { userId: otherId } = await registerUser({
      name: 'Other Dev',
      username: 'other_tool_dev',
      email: 'othersecret@example.com',
    });

    await Project.create({
      title: 'Public React Visualizer',
      summary: 'Interactive graph visualizer.',
      status: 'in-progress',
      category: 'Web App',
      techStack: ['React', 'D3.js'],
      tags: ['graphs'],
      files: [{ name: 'secret.zip', fileId: new mongoose.Types.ObjectId(), size: 1234 }],
      owner: otherId,
      isDraft: false,
    });

    await Project.create({
      title: 'Secret Draft Hidden',
      summary: 'Must not show up in search_projects.',
      status: 'idea',
      category: 'Web App',
      techStack: ['React'],
      owner: otherId,
      isDraft: true,
    });

    await Project.create({
      title: 'My Own Draft CLI',
      summary: 'Owned by tool_user.',
      status: 'idea',
      category: 'Developer Tools',
      owner: ownerId,
      isDraft: true,
    });

    // Model attempts 4 tool calls in one turn (cap is 3) + 1 final text response
    generateContentStreamMock
      .mockResolvedValueOnce(
        createAsyncChunks([
          {
            functionCalls: [
              { name: 'search_projects', args: { techStack: 'React', maxResults: 5 } },
              { name: 'get_my_project_summary', args: {} },
              { name: 'search_projects', args: { q: 'Visualizer' } },
              { name: 'search_projects', args: { q: 'Ignored4thCall' } },
            ],
          },
        ])
      )
      .mockResolvedValueOnce(
        createAsyncChunks([{ text: 'Check out [Public React Visualizer](/projects/public-react-visualizer).' }])
      );

    const res = await ownerAgent.post('/api/ai/assistant').send({
      message: 'Find React projects and list my own projects.',
    });

    expect(res.status).toBe(200);
    expect(generateContentStreamMock).toHaveBeenCalledTimes(2);

    // Second stream call receives tool responses for at most 3 calls & no tools config since budget exhausted
    const secondCall = generateContentStreamMock.mock.calls[1][0];
    expect(secondCall.config.tools).toBeUndefined();
    const toolResponseTurn = secondCall.contents[secondCall.contents.length - 1];
    expect(toolResponseTurn.parts).toHaveLength(3);

    const firstToolPayload = toolResponseTurn.parts[0].functionResponse.response.result;
    expect(firstToolPayload).toContain('<tool_result>');
    expect(firstToolPayload).toContain('Public React Visualizer');
    expect(firstToolPayload).not.toContain('Secret Draft Hidden');
    expect(firstToolPayload).not.toContain('secret.zip');
    expect(firstToolPayload).not.toContain('othersecret@example.com');

    const mySummaryPayload = toolResponseTurn.parts[1].functionResponse.response.result;
    expect(mySummaryPayload).toContain('My Own Draft CLI');
    expect(mySummaryPayload).not.toContain('Public React Visualizer');
  });

  it('caps conversation history sent to AI at 10 messages, session storage at 40 messages, and user sessions at 30', async () => {
    const { agent, userId } = await registerUser({
      name: 'Cap Tester',
      username: 'cap_tester',
      email: 'cap@example.com',
    });

    // Seed 30 existing sessions; adding a 31st via assistant must evict the oldest
    const now = Date.now();
    const seededSessions = [];
    for (let i = 0; i < 30; i += 1) {
      seededSessions.push({
        user: userId,
        title: `Old Session ${i}`,
        messages: [{ role: 'user', content: `Msg ${i}` }],
        updatedAt: new Date(now - (30 - i) * 1000),
        createdAt: new Date(now - (30 - i) * 1000),
      });
    }
    await ChatSession.insertMany(seededSessions);

    generateContentStreamMock.mockResolvedValueOnce(
      createAsyncChunks([{ text: 'Created 31st session and evicted oldest.' }])
    );

    const newSessionRes = await agent.post('/api/ai/assistant').send({
      message: 'Newest session trigger',
    });
    expect(newSessionRes.status).toBe(200);
    const allSessions = await ChatSession.find({ user: userId });
    expect(allSessions).toHaveLength(30);
    expect(allSessions.some((s) => s.title === 'Old Session 0')).toBe(false);

    // Seed a session with 40 messages and send one more -> AI receives last 10, DB stays capped at 40
    const fortyMsgs = Array.from({ length: 40 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `History message ${i}`,
    }));
    const fullSession = await ChatSession.create({
      user: userId,
      title: 'Full 40 Session',
      messages: fortyMsgs,
    });

    generateContentStreamMock.mockResolvedValueOnce(createAsyncChunks([{ text: 'Latest reply' }]));
    await agent.post('/api/ai/assistant').send({
      sessionId: fullSession._id.toString(),
      message: 'Message 41',
    });

    const sdkContents = generateContentStreamMock.mock.calls[1][0].contents;
    // 10 history turns + 1 current user turn = 11
    expect(sdkContents).toHaveLength(11);
    expect(sdkContents[0].parts[0].text).toBe('History message 30');

    const reloaded = await ChatSession.findById(fullSession._id);
    expect(reloaded.messages).toHaveLength(40);
    expect(reloaded.messages[reloaded.messages.length - 1].content).toBe('Latest reply');
  });

  it('saves user message and partial streamed reply on client abort without logging failure', async () => {
    const { agent, userId } = await registerUser({
      name: 'Abort User',
      username: 'abort_user',
      email: 'abort@example.com',
    });

    const session = await ChatSession.create({
      user: userId,
      title: 'Abort Test',
      messages: [],
    });

    // Spin up ephemeral HTTP server to simulate a real client socket abort mid-stream
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    try {
      const loginRes = await agent.post('/api/auth/login').send({
        email: 'abort@example.com',
        password: 'Password123',
      });
      const cookie = loginRes.headers['set-cookie'][0].split(';')[0];

      // 1. Abort AFTER receiving a partial token
      generateContentStreamMock.mockImplementationOnce(async ({ config }) => {
        return (async function* slowStream() {
          yield { text: 'Partial streamed answer ' };
          await new Promise((resolve) => {
            config.abortSignal.addEventListener('abort', resolve, { once: true });
          });
        })();
      });

      await new Promise((resolve) => {
        const req = http.request(
          {
            hostname: '127.0.0.1',
            port,
            path: '/api/ai/assistant',
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Cookie: cookie,
            },
          },
          (res) => {
            res.once('data', () => {
              req.destroy();
              setTimeout(resolve, 120);
            });
          }
        );
        req.on('error', () => {});
        req.write(
          JSON.stringify({
            sessionId: session._id.toString(),
            message: 'Tell me about projects',
          })
        );
        req.end();
      });

      const afterPartialAbort = await ChatSession.findById(session._id);
      expect(afterPartialAbort.messages.map((m) => [m.role, m.content])).toEqual([
        ['user', 'Tell me about projects'],
        ['assistant', 'Partial streamed answer'],
      ]);

      // 2. Abort BEFORE any token is yielded (skip saving empty assistant message)
      generateContentStreamMock.mockImplementationOnce(async ({ config }) => {
        return (async function* stalledStream() {
          await new Promise((resolve) => {
            config.abortSignal.addEventListener('abort', resolve, { once: true });
          });
        })();
      });

      await new Promise((resolve) => {
        const req = http.request(
          {
            hostname: '127.0.0.1',
            port,
            path: '/api/ai/assistant',
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Cookie: cookie,
            },
          },
          (res) => {
            // Headers arrive immediately on flushHeaders; abort before first token
            setTimeout(() => {
              req.destroy();
              setTimeout(resolve, 120);
            }, 40);
          }
        );
        req.on('error', () => {});
        req.write(
          JSON.stringify({
            sessionId: session._id.toString(),
            message: 'Second aborted message',
          })
        );
        req.end();
      });

      const afterEmptyAbort = await ChatSession.findById(session._id);
      expect(afterEmptyAbort.messages.map((m) => [m.role, m.content])).toEqual([
        ['user', 'Tell me about projects'],
        ['assistant', 'Partial streamed answer'],
        ['user', 'Second aborted message'],
      ]);

      const usageLogs = await AIUsage.find({ user: userId, feature: 'assistant' });
      expect(usageLogs.every((u) => u.success === true)).toBe(true);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('emits friendly SSE error event when AI fails, enforces separate 30/10m rate limit, and leaves Coach quota untouched', async () => {
    const { agent } = await registerUser({
      name: 'Rate User',
      username: 'rate_assist',
      email: 'rateassist@example.com',
    });

    // Error mapping emits SSE error event without raw secret leaks
    generateContentStreamMock.mockRejectedValueOnce({
      status: 429,
      message: 'Quota exceeded for key test-fake-gemini-key',
    });
    const errRes = await agent.post('/api/ai/assistant').send({ message: 'Hello?' });
    expect(errRes.status).toBe(200);
    const errEvents = parseSseEvents(errRes.text);
    const errorEvent = errEvents.find((e) => e.event === 'error');
    expect(errorEvent).toBeTruthy();
    expect(errorEvent.data.message).not.toContain('test-fake-gemini-key');

    // Remaining 29 requests (total 30) succeed; 31st hits 429
    generateContentStreamMock.mockImplementation(() =>
      Promise.resolve(createAsyncChunks([{ text: 'ok' }]))
    );
    for (let i = 0; i < 29; i += 1) {
      const ok = await agent.post('/api/ai/assistant').send({ message: `Ping ${i}` });
      expect(ok.status).toBe(200);
    }
    const blocked = await agent.post('/api/ai/assistant').send({ message: 'Ping 31' });
    expect(blocked.status).toBe(429);

    // Project Coach rate limiter (15/10m) MUST remain completely untouched!
    generateContentMock.mockResolvedValueOnce({
      text: JSON.stringify({
        title: 'Express Starter',
        summary: 'Clean Express starter template.',
        description: '## Overview\nMinimal Express API starter.',
        tags: ['express'],
        techStack: ['Node.js', 'Express'],
        priceSuggestion: null,
      }),
    });
    const coachRes = await agent.post('/api/ai/project-coach').send({
      notes: 'Built a minimal Express starter template with Zod validation and health route.',
      status: 'in-progress',
      isForSale: false,
    });
    expect(coachRes.status).toBe(200);
  });

  it('supports owner-only session CRUD (list, get, rename, delete one, clear all)', async () => {
    const { agent: user1, userId: user1Id } = await registerUser({
      name: 'User One',
      username: 'sess_u1',
      email: 'sess1@example.com',
    });
    const { agent: user2 } = await registerUser({
      name: 'User Two',
      username: 'sess_u2',
      email: 'sess2@example.com',
    });

    const s1 = await ChatSession.create({
      user: user1Id,
      title: 'First Chat',
      messages: [{ role: 'user', content: 'Hi' }],
    });
    const s2 = await ChatSession.create({
      user: user1Id,
      title: 'Second Chat',
      messages: [{ role: 'user', content: 'Hey' }],
    });

    // User 2 cannot read, rename, or delete User 1's session
    expect((await user2.get(`/api/ai/assistant/sessions/${s1._id}`)).status).toBe(403);
    expect(
      (await user2.patch(`/api/ai/assistant/sessions/${s1._id}`).send({ title: 'Stolen' })).status
    ).toBe(403);
    expect((await user2.delete(`/api/ai/assistant/sessions/${s1._id}`)).status).toBe(403);

    // List newest first
    const listRes = await user1.get('/api/ai/assistant/sessions');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items).toHaveLength(2);
    expect(listRes.body.data.items[0].title).toBe('Second Chat');

    // Get one
    const getOne = await user1.get(`/api/ai/assistant/sessions/${s1._id}`);
    expect(getOne.status).toBe(200);
    expect(getOne.body.data.session.messages).toHaveLength(1);

    // Rename
    const renamed = await user1
      .patch(`/api/ai/assistant/sessions/${s1._id}`)
      .send({ title: 'Renamed Chat' });
    expect(renamed.status).toBe(200);
    expect(renamed.body.data.session.title).toBe('Renamed Chat');

    // Delete one
    expect((await user1.delete(`/api/ai/assistant/sessions/${s1._id}`)).status).toBe(200);
    expect((await user1.get('/api/ai/assistant/sessions')).body.data.items).toHaveLength(1);

    // Clear all
    expect((await user1.delete('/api/ai/assistant/sessions')).status).toBe(200);
    expect((await user1.get('/api/ai/assistant/sessions')).body.data.items).toHaveLength(0);
    expect(s2._id).toBeTruthy();
  });
});
