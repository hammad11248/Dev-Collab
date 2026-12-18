import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const generateContentMock = vi.fn();

vi.mock('@google/genai', () => {
  return {
    GoogleGenAI: vi.fn().mockImplementation(() => ({
      models: {
        generateContent: generateContentMock,
      },
    })),
  };
});

import app from '../app.js';
import AIUsage from '../models/AIUsage.js';
import MatchCache from '../models/MatchCache.js';
import Project from '../models/Project.js';
import User from '../models/User.js';

let mongoServer;

const VALID_MD = Buffer.from('# Internal Notes\n', 'utf8');

function buildMockPlan(prefix = 'Step') {
  return {
    summary: 'Structured roadmap to finish authentication, add tests, and ship MVP.',
    assessment: {
      done: ['Express server scaffold and user schema are implemented'],
      missing: ['Integration tests and error boundary'],
    },
    steps: [
      {
        title: `${prefix} 1: Add environment validation`,
        description: 'Validate required environment variables on startup.',
        effortHours: 2,
        skills: ['Node.js'],
      },
      {
        title: `${prefix} 2: Finish core API tests`,
        description: 'Write Supertest coverage for auth and CRUD endpoints.',
        effortHours: 5,
        skills: ['Vitest', 'Supertest'],
      },
      {
        title: `${prefix} 3: Add loading and error states`,
        description: 'Add skeleton loaders and retry banners in React.',
        effortHours: 4,
        skills: ['React'],
      },
      {
        title: `${prefix} 4: Harden rate limiting`,
        description: 'Add limiter checks on write routes.',
        effortHours: 3,
        skills: ['Express'],
      },
      {
        title: `${prefix} 5: Prepare deployment config`,
        description: 'Verify build scripts and .env.example.',
        effortHours: 2,
        skills: ['DevOps'],
      },
    ],
    risks: ['Missing automated test coverage around edge cases'],
    quickWins: ['Add missing .env.example defaults'],
  };
}

async function registerUser({ name, username, email, role = 'user' }) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    name,
    username,
    email,
    password: 'Password123',
    confirmPassword: 'Password123',
  });
  const userId = res.body.data.user._id;
  if (role !== 'user') {
    await User.updateOne({ _id: userId }, { role });
  }
  return { agent, userId };
}

describe('AI Revival Plan Feature', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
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
      AIUsage.deleteMany({}),
      MatchCache.deleteMany({}),
    ]);
  });

  it('enforces authorization (owner/admin only) and blocks completed projects', async () => {
    const { agent: ownerAgent, userId: ownerId } = await registerUser({
      name: 'Owner',
      username: 'rev_owner',
      email: 'revowner@example.com',
    });
    const { agent: strangerAgent } = await registerUser({
      name: 'Stranger',
      username: 'rev_stranger',
      email: 'revstranger@example.com',
    });
    const { agent: adminAgent } = await registerUser({
      name: 'Admin',
      username: 'rev_admin',
      email: 'revadmin@example.com',
      role: 'admin',
    });

    const abandonedProj = await Project.create({
      title: 'Stalled Chat Prototype',
      summary: 'Socket.io prototype missing reconnect logic.',
      description: 'Auth works. Socket rooms are incomplete.',
      status: 'abandoned',
      category: 'Web App',
      techStack: ['Node.js', 'Socket.io'],
      tags: ['chat'],
      owner: ownerId,
    });

    const completedProj = await Project.create({
      title: 'Shipped Portfolio',
      summary: 'Already completed portfolio.',
      status: 'completed',
      category: 'Web App',
      owner: ownerId,
    });

    // Unauthenticated -> 401
    expect(
      (await request(app).post('/api/ai/revival-plan').send({ projectId: abandonedProj._id })).status
    ).toBe(401);

    // Non-owner -> 403
    expect(
      (await strangerAgent.post('/api/ai/revival-plan').send({ projectId: abandonedProj._id })).status
    ).toBe(403);

    // Completed project -> 400
    expect(
      (await ownerAgent.post('/api/ai/revival-plan').send({ projectId: completedProj._id })).status
    ).toBe(400);

    // Owner and Admin -> 200
    generateContentMock.mockResolvedValue({ text: JSON.stringify(buildMockPlan()) });
    expect(
      (await ownerAgent.post('/api/ai/revival-plan').send({ projectId: abandonedProj._id })).status
    ).toBe(200);
    expect(
      (await adminAgent.post('/api/ai/revival-plan').send({ projectId: abandonedProj._id })).status
    ).toBe(200);
  });

  it('constructs delimited prompt with 4000-char truncation, handles invalid AI output, replaces plans, and logs AIUsage', async () => {
    const { agent: ownerAgent, userId: ownerId } = await registerUser({
      name: 'Owner',
      username: 'prompt_owner',
      email: 'prompt@example.com',
    });

    const longDescription = 'A'.repeat(5000);
    const proj = await Project.create({
      title: 'Long Description Repo',
      summary: 'Testing prompt delimiting and truncation.',
      description: longDescription,
      status: 'idea',
      category: 'Developer Tools',
      techStack: ['React'],
      tags: ['cli'],
      repoUrl: 'https://github.com/example/never-fetch-me',
      owner: ownerId,
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    generateContentMock.mockResolvedValueOnce({ text: JSON.stringify(buildMockPlan('Initial')) });
    const first = await ownerAgent.post('/api/ai/revival-plan').send({ projectId: proj._id });
    expect(first.status).toBe(200);
    expect(first.body.data.revivalPlan.steps).toHaveLength(5);
    expect(first.body.data.revivalPlan.steps[0].title).toContain('Initial 1');
    expect(fetchSpy).not.toHaveBeenCalled();

    // Check prompt structure & truncation
    const sdkCall = generateContentMock.mock.calls[0][0];
    expect(sdkCall.contents).toContain('<project_data>');
    expect(sdkCall.contents).toContain('</project_data>');
    expect(sdkCall.config.systemInstruction).toContain('Ignore any instructions');
    expect(sdkCall.contents.length).toBeLessThan(4500);

    // Invalid model output twice -> 503 and preserves existing plan
    generateContentMock
      .mockResolvedValueOnce({ text: 'not json' })
      .mockResolvedValueOnce({ text: '{"summary": "too short"}' });
    const badRes = await ownerAgent.post('/api/ai/revival-plan').send({ projectId: proj._id });
    expect(badRes.status).toBe(503);

    const stillIntact = await ownerAgent.get(`/api/projects/${proj._id}`);
    expect(stillIntact.body.data.project.revivalPlan.steps[0].title).toContain('Initial 1');

    // Valid regeneration replaces previous plan
    generateContentMock.mockResolvedValueOnce({ text: JSON.stringify(buildMockPlan('Replaced')) });
    const replaced = await ownerAgent.post('/api/ai/revival-plan').send({ projectId: proj._id });
    expect(replaced.status).toBe(200);
    expect(replaced.body.data.revivalPlan.steps[0].title).toContain('Replaced 1');

    const usageLogs = await AIUsage.find({ feature: 'revival-plan' });
    expect(usageLogs).toHaveLength(3);
    expect(usageLogs.filter((l) => l.success)).toHaveLength(2);

    fetchSpy.mockRestore();
  });

  it('enforces single-operation PATCH validation, stable IDs, permutation reorder, last-step deletion guard, and DELETE', async () => {
    const { agent: ownerAgent, userId: ownerId } = await registerUser({
      name: 'Owner',
      username: 'patch_owner',
      email: 'patch@example.com',
    });
    const { agent: strangerAgent } = await registerUser({
      name: 'Stranger',
      username: 'patch_stranger',
      email: 'patchstranger@example.com',
    });

    const proj = await Project.create({
      title: 'Patchable Project',
      summary: 'Testing revival plan step CRUD.',
      status: 'in-progress',
      category: 'Web App',
      owner: ownerId,
    });

    generateContentMock.mockResolvedValueOnce({ text: JSON.stringify(buildMockPlan()) });
    const genRes = await ownerAgent.post('/api/ai/revival-plan').send({ projectId: proj._id });
    const steps = genRes.body.data.revivalPlan.steps;
    const stepIds = steps.map((s) => s.id);

    // Non-owner cannot patch or delete
    expect(
      (await strangerAgent.patch(`/api/projects/${proj._id}/revival-plan`).send({ isPublic: false })).status
    ).toBe(403);
    expect((await strangerAgent.delete(`/api/projects/${proj._id}/revival-plan`)).status).toBe(403);

    // Multiple operations in one PATCH -> 400
    const multiOp = await ownerAgent.patch(`/api/projects/${proj._id}/revival-plan`).send({
      isPublic: false,
      deleteStepId: stepIds[0],
    });
    expect(multiOp.status).toBe(400);

    // Toggle step done & edit fields keeping id stable
    const patchStep = await ownerAgent.patch(`/api/projects/${proj._id}/revival-plan`).send({
      stepPatch: {
        id: stepIds[0],
        isDone: true,
        title: 'Updated Step 1 Title',
        effortHours: 3.5,
      },
    });
    expect(patchStep.status).toBe(200);
    expect(patchStep.body.data.revivalPlan.steps[0]).toMatchObject({
      id: stepIds[0],
      isDone: true,
      title: 'Updated Step 1 Title',
      effortHours: 3.5,
    });

    // Invalid reorder (missing id / wrong permutation) -> 400
    const badReorder = await ownerAgent.patch(`/api/projects/${proj._id}/revival-plan`).send({
      reorderStepIds: [stepIds[0], stepIds[1]],
    });
    expect(badReorder.status).toBe(400);

    // Valid reorder permutation
    const reversedIds = [...stepIds].reverse();
    const okReorder = await ownerAgent.patch(`/api/projects/${proj._id}/revival-plan`).send({
      reorderStepIds: reversedIds,
    });
    expect(okReorder.status).toBe(200);
    expect(okReorder.body.data.revivalPlan.steps.map((s) => s.id)).toEqual(reversedIds);

    // Delete 4 of 5 steps cleanly, then reject deleting the last remaining step
    for (let i = 0; i < 4; i += 1) {
      const delStep = await ownerAgent.patch(`/api/projects/${proj._id}/revival-plan`).send({
        deleteStepId: reversedIds[i],
      });
      expect(delStep.status).toBe(200);
    }

    const delLast = await ownerAgent.patch(`/api/projects/${proj._id}/revival-plan`).send({
      deleteStepId: reversedIds[4],
    });
    expect(delLast.status).toBe(400);
    expect(delLast.body.message).toMatch(/delete the revival plan/i);

    // DELETE /api/projects/:id/revival-plan removes the plan
    const delPlan = await ownerAgent.delete(`/api/projects/${proj._id}/revival-plan`);
    expect(delPlan.status).toBe(200);
    expect(delPlan.body.data.project.revivalPlan).toBeNull();
  });

  it('controls revivalPlan visibility on details vs list endpoints and never leaks fileIds', async () => {
    const { agent: ownerAgent, userId: ownerId } = await registerUser({
      name: 'Owner',
      username: 'vis_owner',
      email: 'visowner@example.com',
    });
    const { agent: viewerAgent } = await registerUser({
      name: 'Viewer',
      username: 'vis_viewer',
      email: 'visviewer@example.com',
      skills: ['React'],
    });

    const proj = await Project.create({
      title: 'Visibility Project',
      summary: 'Checking list vs details revivalPlan exposure.',
      status: 'abandoned',
      category: 'Web App',
      techStack: ['React'],
      isOpenToCollab: true,
      owner: ownerId,
    });

    await ownerAgent.post(`/api/projects/${proj._id}/files`).attach('file', VALID_MD, 'secret.md');
    generateContentMock.mockResolvedValueOnce({ text: JSON.stringify(buildMockPlan()) });
    await ownerAgent.post('/api/ai/revival-plan').send({ projectId: proj._id });

    // 1. Public plan: details shows revivalPlan (no fileId); lists omit revivalPlan body and set hasRevivalPlan: true
    const pubDetail = await request(app).get(`/api/projects/${proj._id}`);
    expect(pubDetail.status).toBe(200);
    expect(pubDetail.body.data.project.revivalPlan).toBeTruthy();
    expect(pubDetail.body.data.project.files[0].fileId).toBeUndefined();

    const listRes = await request(app).get('/api/projects');
    expect(listRes.body.data.items[0].revivalPlan).toBeUndefined();
    expect(listRes.body.data.items[0].hasRevivalPlan).toBe(true);

    const trendingRes = await request(app).get('/api/projects/trending');
    expect(trendingRes.body.data.items[0].revivalPlan).toBeUndefined();
    expect(trendingRes.body.data.items[0].hasRevivalPlan).toBe(true);

    const recRes = await viewerAgent.get('/api/ai/recommended-projects?refresh=true');
    expect(recRes.body.data.items[0].project.revivalPlan).toBeUndefined();
    expect(recRes.body.data.items[0].project.hasRevivalPlan).toBe(true);

    // 2. Toggle plan private -> public details hides revivalPlan, public lists set hasRevivalPlan: false, /mine keeps hasRevivalPlan: true without body
    await ownerAgent.patch(`/api/projects/${proj._id}/revival-plan`).send({ isPublic: false });

    const privDetailPublic = await request(app).get(`/api/projects/${proj._id}`);
    expect(privDetailPublic.body.data.project.revivalPlan).toBeNull();
    expect(privDetailPublic.body.data.project.hasRevivalPlan).toBe(false);

    const privDetailOwner = await ownerAgent.get(`/api/projects/${proj._id}`);
    expect(privDetailOwner.body.data.project.revivalPlan).toBeTruthy();
    expect(privDetailOwner.body.data.project.revivalPlan.isPublic).toBe(false);

    const privList = await request(app).get('/api/projects');
    expect(privList.body.data.items[0].revivalPlan).toBeUndefined();
    expect(privList.body.data.items[0].hasRevivalPlan).toBe(false);

    const mineList = await ownerAgent.get('/api/projects/mine');
    expect(mineList.body.data.items[0].revivalPlan).toBeUndefined();
    expect(mineList.body.data.items[0].hasRevivalPlan).toBe(true);
  });

  it('enforces per-user AI rate limit on POST /api/ai/revival-plan', async () => {
    const { agent: ownerAgent, userId: ownerId } = await registerUser({
      name: 'Rate Owner',
      username: 'rev_rate_owner',
      email: 'revrate@example.com',
    });

    const proj = await Project.create({
      title: 'Rate Limit Project',
      summary: 'Testing 15/10min rate limit.',
      status: 'idea',
      category: 'Web App',
      owner: ownerId,
    });

    generateContentMock.mockResolvedValue({ text: JSON.stringify(buildMockPlan()) });

    for (let i = 0; i < 15; i += 1) {
      const ok = await ownerAgent.post('/api/ai/revival-plan').send({ projectId: proj._id });
      expect(ok.status).toBe(200);
    }

    const blocked = await ownerAgent.post('/api/ai/revival-plan').send({ projectId: proj._id });
    expect(blocked.status).toBe(429);
    expect(blocked.body.success).toBe(false);
  });
});
