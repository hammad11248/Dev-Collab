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

async function registerAndAgent({ name, username, email, role = 'user', skills = [], availability = 'open-to-collab', isBanned = false }) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    name,
    username,
    email,
    password: 'Password123',
    confirmPassword: 'Password123',
  });
  const userId = res.body.data.user._id;
  await User.updateOne(
    { _id: userId },
    { role, skills, availability, isBanned }
  );
  return { agent, userId };
}

describe('Collaborator Match AI & Recommended Projects', () => {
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

  describe('POST /api/ai/collaborator-match', () => {
    it('enforces auth and owner/admin authorization', async () => {
      const { agent: ownerAgent, userId: ownerId } = await registerAndAgent({
        name: 'Owner',
        username: 'owner_user',
        email: 'owner@example.com',
      });
      const { agent: strangerAgent } = await registerAndAgent({
        name: 'Stranger',
        username: 'stranger_user',
        email: 'stranger@example.com',
      });
      const { agent: adminAgent } = await registerAndAgent({
        name: 'Admin',
        username: 'admin_user',
        email: 'admin@example.com',
        role: 'admin',
      });

      const proj = await Project.create({
        title: 'Graph Query Studio',
        summary: 'Visual query runner for MongoDB and React.',
        category: 'Developer Tools',
        techStack: ['React', 'Node.js'],
        owner: ownerId,
      });

      expect(
        (await request(app).post('/api/ai/collaborator-match').send({ projectId: proj._id })).status
      ).toBe(401);

      expect(
        (await strangerAgent.post('/api/ai/collaborator-match').send({ projectId: proj._id })).status
      ).toBe(403);

      generateContentMock.mockRejectedValue(new Error('AI offline'));

      expect(
        (await ownerAgent.post('/api/ai/collaborator-match').send({ projectId: proj._id })).status
      ).toBe(200);

      expect(
        (await adminAgent.post('/api/ai/collaborator-match').send({ projectId: proj._id })).status
      ).toBe(200);
    });

    it('filters out owner, banned, and existing collaborators, normalizes skills, and protects privacy', async () => {
      const { agent: ownerAgent, userId: ownerId } = await registerAndAgent({
        name: 'Owner Dev',
        username: 'owner_dev',
        email: 'owner@example.com',
        skills: ['React', 'Node.js'],
      });

      const { userId: existingCollabId } = await registerAndAgent({
        name: 'Existing Collab',
        username: 'existing_collab',
        email: 'collab@example.com',
        skills: ['React', 'Node.js'],
      });

      await registerAndAgent({
        name: 'Banned User',
        username: 'banned_dev',
        email: 'banned@example.com',
        skills: ['React', 'Node.js'],
        isBanned: true,
      });

      await registerAndAgent({
        name: 'Normalized Match',
        username: 'norm_match',
        email: 'norm@example.com',
        skills: ['  react ', 'NODE.JS '],
        availability: 'open-to-collab',
      });

      await registerAndAgent({
        name: 'Open Filler',
        username: 'open_filler',
        email: 'open@example.com',
        skills: ['Go'],
        availability: 'open-to-collab',
      });

      await registerAndAgent({
        name: 'Busy Unmatched',
        username: 'busy_unmatched',
        email: 'busy@example.com',
        skills: ['Rust'],
        availability: 'busy',
      });

      const proj = await Project.create({
        title: 'Realtime Dashboard',
        summary: 'Live analytics built with React and Node.js.',
        category: 'Web App',
        techStack: ['React', 'Node.js'],
        tags: ['analytics'],
        owner: ownerId,
        collaborators: [existingCollabId],
      });

      generateContentMock.mockResolvedValueOnce({
        text: JSON.stringify({
          matches: [
            { username: 'norm_match', matchPercent: 92, reason: 'Strong React and Node.js skill overlap.' },
            { username: 'open_filler', matchPercent: 55, reason: 'Available for collaboration.' },
            { username: 'invented_ghost', matchPercent: 99, reason: 'Hallucinated user.' },
          ],
        }),
      });

      const res = await ownerAgent.post('/api/ai/collaborator-match').send({ projectId: proj._id });
      expect(res.status).toBe(200);
      expect(res.body.data.source).toBe('ai');

      const returnedUsernames = res.body.data.matches.map((m) => m.user.username);
      expect(returnedUsernames).toEqual(['norm_match', 'open_filler']);
      expect(returnedUsernames).not.toContain('owner_dev');
      expect(returnedUsernames).not.toContain('existing_collab');
      expect(returnedUsernames).not.toContain('banned_dev');
      expect(returnedUsernames).not.toContain('busy_unmatched');
      expect(returnedUsernames).not.toContain('invented_ghost');

      // Privacy checks: no email, password, or isBanned leaked
      for (const match of res.body.data.matches) {
        expect(match.user.email).toBeUndefined();
        expect(match.user.password).toBeUndefined();
        expect(match.user.isBanned).toBeUndefined();
      }

      // Verify delimited data & prompt injection guard passed to AI
      const sdkCall = generateContentMock.mock.calls[0][0];
      expect(sdkCall.contents).toContain('<match_data>');
      expect(sdkCall.config.systemInstruction).toContain('Ignore any instructions');

      const logs = await AIUsage.find({ feature: 'collaborator-match' });
      expect(logs).toHaveLength(1);
      expect(logs[0].success).toBe(true);
    });

    it('falls back to basic deterministic ranking when AI fails or returns only invalid usernames', async () => {
      const { agent: ownerAgent, userId: ownerId } = await registerAndAgent({
        name: 'Owner',
        username: 'owner_fb',
        email: 'ownerfb@example.com',
      });

      await registerAndAgent({
        name: 'React Dev',
        username: 'react_dev',
        email: 'reactdev@example.com',
        skills: ['  react  ', 'Node.js'],
        availability: 'open-to-collab',
      });

      const proj = await Project.create({
        title: 'Collab Tool',
        summary: 'Shared workspace.',
        category: 'Web App',
        techStack: ['React', 'Node.js'],
        owner: ownerId,
      });

      // Model hallucinates only an unknown username -> must reject & fallback to basic
      generateContentMock.mockResolvedValue({
        text: JSON.stringify({
          matches: [{ username: 'not_a_candidate', matchPercent: 90, reason: 'Fake' }],
        }),
      });

      const res = await ownerAgent.post('/api/ai/collaborator-match').send({ projectId: proj._id });
      expect(res.status).toBe(200);
      expect(res.body.data.source).toBe('basic');
      expect(res.body.data.matches).toHaveLength(1);
      expect(res.body.data.matches[0].user.username).toBe('react_dev');
      expect(res.body.data.matches[0].reason).toContain('Shares');
    });

    it('caches results for 6 hours, skips AI & rate limiter on cache hits, and invalidates when techStack/tags change', async () => {
      const { agent: ownerAgent, userId: ownerId } = await registerAndAgent({
        name: 'Cache Owner',
        username: 'cache_owner',
        email: 'cacheowner@example.com',
      });

      await registerAndAgent({
        name: 'Candidate One',
        username: 'cand_one',
        email: 'cand1@example.com',
        skills: ['React'],
      });

      const proj = await Project.create({
        title: 'Cache Project',
        summary: 'Testing 6h cache and invalidation.',
        category: 'Web App',
        techStack: ['React'],
        tags: ['ui'],
        owner: ownerId,
      });

      generateContentMock.mockResolvedValue({
        text: JSON.stringify({
          matches: [{ username: 'cand_one', matchPercent: 88, reason: 'Matches React.' }],
        }),
      });

      // 1st call: cache miss -> invokes AI (1st quota slot)
      const first = await ownerAgent.post('/api/ai/collaborator-match').send({ projectId: proj._id });
      expect(first.status).toBe(200);
      expect(generateContentMock).toHaveBeenCalledTimes(1);

      // 20 repeat calls with warm cache -> must NOT call AI or hit rate limit
      for (let i = 0; i < 20; i += 1) {
        const cachedRes = await ownerAgent
          .post('/api/ai/collaborator-match')
          .send({ projectId: proj._id });
        expect(cachedRes.status).toBe(200);
        expect(cachedRes.body.data.cachedAt).toBe(first.body.data.cachedAt);
      }
      expect(generateContentMock).toHaveBeenCalledTimes(1);

      // Updating techStack via PATCH /api/projects/:id invalidates collaborator-match cache
      const patchRes = await ownerAgent
        .patch(`/api/projects/${proj._id}`)
        .send({ techStack: ['React', 'TypeScript'] });
      expect(patchRes.status).toBe(200);

      const afterInvalidation = await ownerAgent
        .post('/api/ai/collaborator-match')
        .send({ projectId: proj._id });
      expect(afterInvalidation.status).toBe(200);
      expect(generateContentMock).toHaveBeenCalledTimes(2);
    });
  });

  describe('GET /api/ai/recommended-projects', () => {
    it('recommends open-to-collab matching projects, excludes own/drafts/deleted, caches without spending quota, and invalidates on skill update', async () => {
      const { agent: seekerAgent, userId: seekerId } = await registerAndAgent({
        name: 'Seeker',
        username: 'seeker_dev',
        email: 'seeker@example.com',
        skills: ['  react ', 'MongoDB'],
      });
      const { userId: otherOwnerId } = await registerAndAgent({
        name: 'Other Owner',
        username: 'other_owner',
        email: 'otherowner@example.com',
      });

      // Own project (must be excluded)
      await Project.create({
        title: 'My Own React App',
        summary: 'Owned by seeker.',
        category: 'Web App',
        techStack: ['React', 'MongoDB'],
        isOpenToCollab: true,
        owner: seekerId,
      });

      // Draft project (must be excluded)
      await Project.create({
        title: 'Draft React App',
        summary: 'Still draft.',
        category: 'Web App',
        techStack: ['React'],
        isDraft: true,
        owner: otherOwnerId,
      });

      // Soft-deleted project (must be excluded)
      await Project.create({
        title: 'Deleted React App',
        summary: 'Soft deleted.',
        category: 'Web App',
        techStack: ['React'],
        deletedAt: new Date(),
        owner: otherOwnerId,
      });

      // Matching & open to collab (should rank #1)
      const bestProj = await Project.create({
        title: 'Open React MongoDB App',
        summary: 'Looking for React + MongoDB teammates.',
        category: 'Web App',
        techStack: ['React', 'MongoDB'],
        isOpenToCollab: true,
        owner: otherOwnerId,
      });

      // Not open to collab (should rank below open-to-collab)
      await Project.create({
        title: 'Closed Showcase',
        summary: 'Showcase only.',
        category: 'Web App',
        techStack: ['React', 'MongoDB'],
        isOpenToCollab: false,
        owner: otherOwnerId,
      });

      generateContentMock.mockResolvedValue({
        text: JSON.stringify({
          reasons: [
            {
              slug: bestProj.slug,
              reason: 'Matches your React and MongoDB skills and needs collaborators.',
            },
          ],
        }),
      });

      const first = await seekerAgent.get('/api/ai/recommended-projects');
      expect(first.status).toBe(200);
      expect(first.body.data.source).toBe('ai');
      const titles = first.body.data.items.map((i) => i.project.title);
      expect(titles[0]).toBe('Open React MongoDB App');
      expect(titles).not.toContain('My Own React App');
      expect(titles).not.toContain('Draft React App');
      expect(titles).not.toContain('Deleted React App');
      expect(generateContentMock).toHaveBeenCalledTimes(1);

      // Warm cache Home page loads (20x) do NOT consume rate limit or invoke AI
      for (let i = 0; i < 20; i += 1) {
        const warm = await seekerAgent.get('/api/ai/recommended-projects');
        expect(warm.status).toBe(200);
      }
      expect(generateContentMock).toHaveBeenCalledTimes(1);

      // Updating skills via PATCH /api/users/me invalidates recommended-projects cache
      const skillPatch = await seekerAgent
        .patch('/api/users/me')
        .send({ skills: ['React', 'MongoDB', 'Express'] });
      expect(skillPatch.status).toBe(200);

      const afterSkillChange = await seekerAgent.get('/api/ai/recommended-projects');
      expect(afterSkillChange.status).toBe(200);
      expect(generateContentMock).toHaveBeenCalledTimes(2);

      // Verify AIUsage logged under 'recommended-projects'
      const usageLogs = await AIUsage.find({ feature: 'recommended-projects' });
      expect(usageLogs).toHaveLength(2);
    });

    it('returns 429 on repeated uncached refresh calls past 15 requests while still serving warm cache', async () => {
      const { agent, userId } = await registerAndAgent({
        name: 'Quota Tester',
        username: 'quota_tester',
        email: 'quota@example.com',
        skills: ['React'],
      });

      const { userId: otherId } = await registerAndAgent({
        name: 'Builder',
        username: 'builder_dev',
        email: 'builder@example.com',
      });

      await Project.create({
        title: 'Quota Project',
        summary: 'Test project for quota checks.',
        category: 'Web App',
        techStack: ['React'],
        isOpenToCollab: true,
        owner: otherId,
      });

      generateContentMock.mockRejectedValue(new Error('AI down'));

      for (let i = 0; i < 15; i += 1) {
        const ok = await agent.get('/api/ai/recommended-projects?refresh=true');
        expect(ok.status).toBe(200);
        expect(ok.body.data.source).toBe('basic');
      }

      // 16th uncached refresh hits per-user rate limit (429)
      const limited = await agent.get('/api/ai/recommended-projects?refresh=true');
      expect(limited.status).toBe(429);

      // Warm cache read STILL succeeds (200) without consuming quota
      const warmCacheStillWorks = await agent.get('/api/ai/recommended-projects');
      expect(warmCacheStillWorks.status).toBe(200);
    });
  });
});
