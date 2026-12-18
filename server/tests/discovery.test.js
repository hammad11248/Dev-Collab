import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../app.js';
import Project from '../models/Project.js';
import User from '../models/User.js';

let mongoServer;
const VALID_MD = Buffer.from('# Secret Readme\n', 'utf8');

async function seedProjects() {
  const userRes = await request(app).post('/api/auth/register').send({
    name: 'Amina Tariq',
    username: 'amina_dev',
    email: 'amina@example.com',
    password: 'Password123',
    confirmPassword: 'Password123',
  });

  const ownerId = userRes.body.data.user._id;
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({
    email: 'amina@example.com',
    password: 'Password123',
  });

  // Create published projects
  const p1 = await Project.create({
    title: 'Realtime Kanban Board',
    summary: 'Collaborative board built with React and Socket.io.',
    status: 'in-progress',
    category: 'Web App',
    techStack: ['React', 'Socket.io', 'MongoDB'],
    tags: ['kanban', 'realtime'],
    isOpenToCollab: true,
    isForSale: false,
    price: 0,
    views: 150,
    owner: ownerId,
    isDraft: false,
  });

  // Attach a private file to verify fileId is stripped in public discovery responses
  await agent
    .post(`/api/projects/${p1._id}/files`)
    .attach('file', VALID_MD, 'architecture.md');

  const p2 = await Project.create({
    title: 'Node API Boilerplate',
    summary: 'Production Express starter with Zod validation.',
    status: 'completed',
    category: 'Backend / API',
    techStack: ['Node.js', 'Express', 'MongoDB'],
    tags: ['api', 'starter'],
    isOpenToCollab: false,
    isForSale: true,
    price: 49,
    views: 90,
    owner: ownerId,
    isDraft: false,
  });

  const p3 = await Project.create({
    title: 'Python ML CLI Helper',
    summary: 'Command line tool for training small models.',
    status: 'abandoned',
    category: 'Developer Tools',
    techStack: ['Python'],
    tags: ['ml', 'cli'],
    isOpenToCollab: true,
    isForSale: true,
    price: 120,
    views: 300,
    owner: ownerId,
    isDraft: false,
    createdAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000), // > 30 days old (excluded from trending)
  });

  // Draft project (must never appear in public endpoints)
  await Project.create({
    title: 'Secret Draft Reactor',
    summary: 'Unpublished draft project.',
    status: 'idea',
    category: 'Web App',
    techStack: ['React'],
    tags: ['secret-draft'],
    owner: ownerId,
    isDraft: true,
    views: 999,
  });

  // Soft-deleted project (must never appear in public endpoints)
  await Project.create({
    title: 'Deleted Legacy Tool',
    summary: 'Soft deleted project.',
    status: 'abandoned',
    category: 'Developer Tools',
    techStack: ['React'],
    tags: ['deleted-tag'],
    owner: ownerId,
    isDraft: false,
    deletedAt: new Date(),
    views: 888,
  });

  return { p1, p2, p3 };
}

describe('Project Discovery API', () => {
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
    await Promise.all([User.deleteMany({}), Project.deleteMany({})]);
  });

  describe('GET /api/projects', () => {
    it('excludes drafts, soft-deleted projects, and private fileIds while returning minimal owner', async () => {
      await seedProjects();

      const res = await request(app).get('/api/projects');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.pagination).toEqual({
        page: 1,
        limit: 12,
        total: 3,
        totalPages: 1,
      });

      const titles = res.body.data.items.map((item) => item.title);
      expect(titles).not.toContain('Secret Draft Reactor');
      expect(titles).not.toContain('Deleted Legacy Tool');

      const kanban = res.body.data.items.find((i) => i.title === 'Realtime Kanban Board');
      expect(kanban.files).toEqual([{ name: 'architecture.md', size: VALID_MD.length }]);
      expect(kanban.files[0].fileId).toBeUndefined();
      expect(kanban.owner).toMatchObject({
        name: 'Amina Tariq',
        username: 'amina_dev',
        availability: 'open-to-collab',
      });
      expect(kanban.owner.email).toBeUndefined();
    });

    it('supports combined filters, text search, sorting, and pagination', async () => {
      await seedProjects();

      // Combined techStack (comma-separated match any) + isForSale + price range
      const filtered = await request(app).get(
        '/api/projects?techStack=Express,Python&isForSale=true&minPrice=40&maxPrice=150&sort=price-desc'
      );
      expect(filtered.status).toBe(200);
      expect(filtered.body.data.items.map((i) => i.title)).toEqual([
        'Python ML CLI Helper',
        'Node API Boilerplate',
      ]);

      // Status + isOpenToCollab
      const collab = await request(app).get(
        '/api/projects?status=in-progress&isOpenToCollab=true'
      );
      expect(collab.status).toBe(200);
      expect(collab.body.data.items).toHaveLength(1);
      expect(collab.body.data.items[0].title).toBe('Realtime Kanban Board');

      // Text search on title, summary, tags
      const searchRes = await request(app).get('/api/projects?q=Kanban');
      expect(searchRes.status).toBe(200);
      expect(searchRes.body.data.items).toHaveLength(1);
      expect(searchRes.body.data.items[0].title).toBe('Realtime Kanban Board');

      // Pagination limit=2, page=2
      const page2 = await request(app).get('/api/projects?limit=2&page=2&sort=popular');
      expect(page2.status).toBe(200);
      expect(page2.body.data.pagination).toEqual({
        page: 2,
        limit: 2,
        total: 3,
        totalPages: 2,
      });
      expect(page2.body.data.items).toHaveLength(1);
      expect(page2.body.data.items[0].title).toBe('Node API Boilerplate');
    });

    it('validates query parameters with Zod and returns 400 on invalid inputs', async () => {
      const badPriceRange = await request(app).get('/api/projects?minPrice=100&maxPrice=20');
      expect(badPriceRange.status).toBe(400);
      expect(badPriceRange.body.success).toBe(false);

      const badSort = await request(app).get('/api/projects?sort=invalid-sort');
      expect(badSort.status).toBe(400);

      const badLimit = await request(app).get('/api/projects?limit=100');
      expect(badLimit.status).toBe(400);
    });
  });

  describe('GET /api/projects/trending, /meta/filters & /api/search/suggestions', () => {
    it('returns top trending projects from last 30 days only', async () => {
      await seedProjects();

      const res = await request(app).get('/api/projects/trending');
      expect(res.status).toBe(200);
      // p3 has 300 views but is 45 days old, draft/deleted excluded -> only p1 and p2
      expect(res.body.data.items.map((i) => i.title)).toEqual([
        'Realtime Kanban Board',
        'Node API Boilerplate',
      ]);
      expect(res.body.data.items[0].files[0].fileId).toBeUndefined();
    });

    it('returns filter metadata counts excluding drafts and deleted projects', async () => {
      await seedProjects();

      const res = await request(app).get('/api/projects/meta/filters');
      expect(res.status).toBe(200);
      expect(res.body.data.categories).toEqual(
        expect.arrayContaining([
          { value: 'Web App', count: 1 },
          { value: 'Backend / API', count: 1 },
          { value: 'Developer Tools', count: 1 },
        ])
      );
      expect(res.body.data.techStack).toEqual(
        expect.arrayContaining([
          { value: 'MongoDB', count: 2 },
          { value: 'React', count: 1 },
          { value: 'Python', count: 1 },
        ])
      );
    });

    it('returns up to 8 search suggestions and ignores queries under 2 characters', async () => {
      await seedProjects();

      const shortQuery = await request(app).get('/api/search/suggestions?q=r');
      expect(shortQuery.status).toBe(200);
      expect(shortQuery.body.data.items).toEqual([]);

      const res = await request(app).get('/api/search/suggestions?q=re');
      expect(res.status).toBe(200);
      expect(res.body.data.items.length).toBeGreaterThan(0);
      expect(res.body.data.items.length).toBeLessThanOrEqual(8);

      const labels = res.body.data.items.map((s) => s.label);
      expect(labels).toContain('Realtime Kanban Board');
      expect(labels).not.toContain('Secret Draft Reactor');
    });
  });
});
