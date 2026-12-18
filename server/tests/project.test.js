import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../app.js';
import Project from '../models/Project.js';
import User from '../models/User.js';

let mongoServer;

// Minimal valid magic-byte buffers
const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const VALID_WEBP = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x10, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
  Buffer.from('VP8 ', 'ascii'),
]);
const VALID_PDF = Buffer.from('%PDF-1.4\n%sample pdf body\n', 'ascii');
const VALID_ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]);
const VALID_MD = Buffer.from('# Project Readme\n\nClean markdown text.\n', 'utf8');

async function registerAgent(overrides = {}) {
  const agent = request.agent(app);
  const payload = {
    name: overrides.name || 'Owner Dev',
    username: overrides.username || 'owner_dev',
    email: overrides.email || 'owner@example.com',
    password: 'Password123',
    confirmPassword: 'Password123',
  };
  const res = await agent.post('/api/auth/register').send(payload);
  return { agent, user: res.body.data.user };
}

describe('Project Backend & GridFS Storage', () => {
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
    await Promise.all([User.deleteMany({}), Project.deleteMany({})]);
  });

  describe('POST /api/users/me/avatar & GET /api/files/:bucket/:id', () => {
    it('uploads an avatar to GridFS, serves it publicly with cache headers, and deletes old avatar on replace', async () => {
      const { agent } = await registerAgent();

      const firstRes = await agent
        .post('/api/users/me/avatar')
        .attach('avatar', VALID_PNG, 'avatar.png');

      expect(firstRes.status).toBe(200);
      const firstUrl = firstRes.body.data.avatarUrl;
      expect(firstUrl).toMatch(/^\/api\/files\/avatars\/[a-f0-9]{24}$/);

      const servedFirst = await request(app).get(firstUrl);
      expect(servedFirst.status).toBe(200);
      expect(servedFirst.headers['content-type']).toBe('image/png');
      expect(servedFirst.headers['cache-control']).toContain('public');

      // Replace with WebP
      const secondRes = await agent
        .post('/api/users/me/avatar')
        .attach('avatar', VALID_WEBP, 'avatar.webp');

      expect(secondRes.status).toBe(200);
      const secondUrl = secondRes.body.data.avatarUrl;
      expect(secondUrl).not.toBe(firstUrl);

      const oldServed = await request(app).get(firstUrl);
      expect(oldServed.status).toBe(404);
    });

    it('rejects disguised files (plain text named .jpg) and files over 1 MB', async () => {
      const { agent } = await registerAgent();

      const disguised = await agent
        .post('/api/users/me/avatar')
        .attach('avatar', Buffer.from('not really a jpg'), 'fake.jpg');
      expect(disguised.status).toBe(400);

      const tooBig = Buffer.concat([VALID_PNG, Buffer.alloc(1024 * 1024 + 100)]);
      const oversized = await agent
        .post('/api/users/me/avatar')
        .attach('avatar', tooBig, 'huge.png');
      expect(oversized.status).toBe(413);
    });
  });

  describe('Project CRUD, Draft Visibility, Pagination & 10s Restore', () => {
    it('creates projects with unique slugs, supports /mine pagination, and enforces draft privacy', async () => {
      const { agent: ownerAgent } = await registerAgent();
      const { agent: otherAgent } = await registerAgent({
        name: 'Other Dev',
        username: 'other_dev',
        email: 'other@example.com',
      });

      const pubRes = await ownerAgent.post('/api/projects').send({
        title: 'Dev Search CLI',
        summary: 'Fast local search across project READMEs.',
        description: '# CLI\nBuilt with Node.',
        status: 'in-progress',
        category: 'Developer Tools',
        techStack: ['Node.js', 'Express'],
        tags: ['cli', 'search'],
        isDraft: false,
      });
      expect(pubRes.status).toBe(201);
      expect(pubRes.body.data.project.slug).toBe('dev-search-cli');

      // Duplicate title gets collision-safe unique slug
      const draftRes = await ownerAgent.post('/api/projects').send({
        title: 'Dev Search CLI',
        summary: 'Second draft with same title.',
        category: 'Developer Tools',
        isDraft: true,
      });
      expect(draftRes.status).toBe(201);
      expect(draftRes.body.data.project.slug).toMatch(/^dev-search-cli-[a-f0-9]{6}$/);

      // /mine returns paginated projects including draft
      const mineRes = await ownerAgent.get('/api/projects/mine?page=1&limit=10');
      expect(mineRes.status).toBe(200);
      expect(mineRes.body.data.items).toHaveLength(2);
      expect(mineRes.body.data.pagination).toMatchObject({
        page: 1,
        limit: 10,
        total: 2,
        totalPages: 1,
      });

      // Public GET by slug works for published project
      const publicGet = await request(app).get(`/api/projects/${pubRes.body.data.project.slug}`);
      expect(publicGet.status).toBe(200);
      expect(publicGet.body.data.project.views).toBe(1);

      // Draft is visible to owner, hidden (404) from guest & other users
      const draftId = draftRes.body.data.project._id;
      expect((await ownerAgent.get(`/api/projects/${draftId}`)).status).toBe(200);
      expect((await request(app).get(`/api/projects/${draftId}`)).status).toBe(404);
      expect((await otherAgent.get(`/api/projects/${draftId}`)).status).toBe(404);
    });

    it('enforces owner/admin checks on edit/delete and 10-second restore window', async () => {
      const { agent: ownerAgent } = await registerAgent();
      const { agent: strangerAgent } = await registerAgent({
        username: 'stranger',
        email: 'stranger@example.com',
      });
      const { agent: adminAgent } = await registerAgent({
        username: 'admin_user',
        email: 'admin@example.com',
      });
      await User.updateOne({ username: 'admin_user' }, { role: 'admin' });

      const createRes = await ownerAgent.post('/api/projects').send({
        title: 'Collab Board',
        summary: 'Kanban board for unfinished projects.',
        category: 'Productivity',
        isForSale: true,
        price: 50,
      });
      const projectId = createRes.body.data.project._id;

      // Stranger cannot edit or delete
      expect(
        (await strangerAgent.patch(`/api/projects/${projectId}`).send({ title: 'Hacked' })).status
      ).toBe(403);
      expect((await strangerAgent.delete(`/api/projects/${projectId}`)).status).toBe(403);

      // Admin can edit
      const adminPatch = await adminAgent
        .patch(`/api/projects/${projectId}`)
        .send({ status: 'completed' });
      expect(adminPatch.status).toBe(200);
      expect(adminPatch.body.data.project.status).toBe('completed');

      // Owner soft-deletes and restores within 10s
      const delRes = await ownerAgent.delete(`/api/projects/${projectId}`);
      expect(delRes.status).toBe(200);
      expect((await request(app).get(`/api/projects/${projectId}`)).status).toBe(404);

      const restoreRes = await ownerAgent.post(`/api/projects/${projectId}/restore`);
      expect(restoreRes.status).toBe(200);
      expect((await request(app).get(`/api/projects/${projectId}`)).status).toBe(200);

      // Expired restore (> 10s) fails with 410
      await ownerAgent.delete(`/api/projects/${projectId}`);
      await Project.updateOne(
        { _id: projectId },
        { deletedAt: new Date(Date.now() - 15 * 1000) }
      );
      const expiredRestore = await ownerAgent.post(`/api/projects/${projectId}/restore`);
      expect(expiredRestore.status).toBe(410);
    });
  });

  describe('Project Images, Private Files, Privacy & Download Authorization', () => {
    it('uploads/deletes images and private files, hides fileIds publicly, and restricts downloads', async () => {
      const { agent: ownerAgent } = await registerAgent();
      const { agent: strangerAgent } = await registerAgent({
        username: 'stranger2',
        email: 'stranger2@example.com',
      });
      const { agent: adminAgent } = await registerAgent({
        username: 'admin2',
        email: 'admin2@example.com',
      });
      await User.updateOne({ username: 'admin2' }, { role: 'admin' });

      const createRes = await ownerAgent.post('/api/projects').send({
        title: 'Starter SaaS Kit',
        summary: 'Express + React starter with full docs.',
        category: 'Templates',
      });
      const projectId = createRes.body.data.project._id;

      // Upload image (<= 1 MB)
      const imgRes = await ownerAgent
        .post(`/api/projects/${projectId}/images`)
        .attach('image', VALID_PNG, 'preview.png');
      expect(imgRes.status).toBe(201);
      const imageUrl = imgRes.body.data.imageUrl;
      const imageId = imageUrl.split('/').pop();

      const publicImg = await request(app).get(imageUrl);
      expect(publicImg.status).toBe(200);
      expect(publicImg.headers['content-type']).toBe('image/png');

      // Stranger cannot upload image or file
      expect(
        (
          await strangerAgent
            .post(`/api/projects/${projectId}/images`)
            .attach('image', VALID_PNG, 'hack.png')
        ).status
      ).toBe(403);

      // Upload valid ZIP and Markdown files
      const zipRes = await ownerAgent
        .post(`/api/projects/${projectId}/files`)
        .attach('file', VALID_ZIP, 'source.zip');
      expect(zipRes.status).toBe(201);
      const zipFileId = zipRes.body.data.file.fileId;

      const mdRes = await ownerAgent
        .post(`/api/projects/${projectId}/files`)
        .attach('file', VALID_MD, 'README.md');
      expect(mdRes.status).toBe(201);

      // Reject disguised binary renamed to .txt
      const fakeTxt = await ownerAgent
        .post(`/api/projects/${projectId}/files`)
        .attach('file', VALID_PNG, 'disguised.txt');
      expect(fakeTxt.status).toBe(400);

      // Reject project file > 10 MB
      const oversizedPdf = Buffer.concat([VALID_PDF, Buffer.alloc(10 * 1024 * 1024 + 64)]);
      const bigFile = await ownerAgent
        .post(`/api/projects/${projectId}/files`)
        .attach('file', oversizedPdf, 'huge.pdf');
      expect(bigFile.status).toBe(413);

      // Public project response MUST NOT expose private fileId
      const publicProj = await request(app).get(`/api/projects/${projectId}`);
      expect(publicProj.status).toBe(200);
      expect(publicProj.body.data.project.files).toHaveLength(2);
      expect(publicProj.body.data.project.files[0].fileId).toBeUndefined();
      expect(publicProj.body.data.project.files[0].name).toBe('source.zip');

      // Public /api/files/project-files/:id MUST be blocked (403)
      const blockedPublicBucket = await request(app).get(`/api/files/project-files/${zipFileId}`);
      expect(blockedPublicBucket.status).toBe(403);

      // Download authorization: guest -> 401, stranger -> 403, owner -> 200, admin -> 200
      expect(
        (await request(app).get(`/api/projects/${projectId}/files/${zipFileId}/download`)).status
      ).toBe(401);
      expect(
        (await strangerAgent.get(`/api/projects/${projectId}/files/${zipFileId}/download`)).status
      ).toBe(403);

      const ownerDl = await ownerAgent.get(`/api/projects/${projectId}/files/${zipFileId}/download`);
      expect(ownerDl.status).toBe(200);
      expect(ownerDl.headers['content-disposition']).toContain('source.zip');

      const adminDl = await adminAgent.get(`/api/projects/${projectId}/files/${zipFileId}/download`);
      expect(adminDl.status).toBe(200);

      // Delete image and file cleanly
      expect(
        (await ownerAgent.delete(`/api/projects/${projectId}/images/${imageId}`)).status
      ).toBe(200);
      expect((await request(app).get(imageUrl)).status).toBe(404);

      expect(
        (await ownerAgent.delete(`/api/projects/${projectId}/files/${zipFileId}`)).status
      ).toBe(200);
      expect(
        (await ownerAgent.get(`/api/projects/${projectId}/files/${zipFileId}/download`)).status
      ).toBe(404);
    });
  });
});
