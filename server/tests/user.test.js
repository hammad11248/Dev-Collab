import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../app.js';
import User from '../models/User.js';

let mongoServer;

const baseUser = {
  name: 'Bilal Khan',
  username: 'bilal_codes',
  email: 'bilal@example.com',
  password: 'Password123',
  confirmPassword: 'Password123',
};

describe('Profile & Experience API (/api/users)', () => {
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
    await User.deleteMany({});
  });

  describe('GET /api/users/:username', () => {
    it('returns public profile without email, password, or isBanned', async () => {
      const agent = request.agent(app);
      await agent.post('/api/auth/register').send(baseUser);
      await agent.patch('/api/users/me').send({
        headline: 'Full-stack MERN developer',
        bio: 'Building open-source tooling.',
        location: 'Lahore, PK',
        availability: 'open-to-collab',
        skills: ['React', 'Node.js', 'MongoDB'],
        links: {
          github: 'https://github.com/bilal-codes',
        },
      });

      const res = await request(app).get('/api/users/bilal_codes');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.profile).toMatchObject({
        name: 'Bilal Khan',
        username: 'bilal_codes',
        headline: 'Full-stack MERN developer',
        bio: 'Building open-source tooling.',
        location: 'Lahore, PK',
        availability: 'open-to-collab',
        skills: ['React', 'Node.js', 'MongoDB'],
      });
      expect(res.body.data.profile.links.github).toBe('https://github.com/bilal-codes');
      expect(res.body.data.profile.email).toBeUndefined();
      expect(res.body.data.profile.password).toBeUndefined();
      expect(res.body.data.profile.isBanned).toBeUndefined();
    });

    it('returns 404 for unknown or banned users', async () => {
      const missing = await request(app).get('/api/users/nobody_here');
      expect(missing.status).toBe(404);

      await request(app).post('/api/auth/register').send(baseUser);
      await User.updateOne({ username: baseUser.username }, { isBanned: true });

      const banned = await request(app).get('/api/users/bilal_codes');
      expect(banned.status).toBe(404);
      expect(banned.body.data).toBeNull();
    });
  });

  describe('PATCH /api/users/me', () => {
    it('requires authentication', async () => {
      const res = await request(app).patch('/api/users/me').send({ headline: 'Test' });
      expect(res.status).toBe(401);
    });

    it('updates profile fields partially, deduplicates skills, and validates limits', async () => {
      const agent = request.agent(app);
      await agent.post('/api/auth/register').send(baseUser);

      const updateRes = await agent.patch('/api/users/me').send({
        headline: 'Systems & UI Engineer',
        availability: 'busy',
        skills: ['React', 'react', 'Express'],
      });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.user.headline).toBe('Systems & UI Engineer');
      expect(updateRes.body.data.user.availability).toBe('busy');
      expect(updateRes.body.data.user.skills).toEqual(['React', 'Express']);

      const tooManySkills = Array.from({ length: 16 }, (_, i) => `Skill${i + 1}`);
      const failSkills = await agent.patch('/api/users/me').send({ skills: tooManySkills });
      expect(failSkills.status).toBe(400);

      const badUrl = await agent.patch('/api/users/me').send({
        links: { github: 'not-a-valid-url' },
      });
      expect(badUrl.status).toBe(400);
    });
  });

  describe('Experience CRUD (/api/users/me/experience)', () => {
    it('adds, updates, and deletes experience entries and validates IDs', async () => {
      const unauth = await request(app).post('/api/users/me/experience').send({
        title: 'Dev',
        company: 'Acme',
        from: '2024',
      });
      expect(unauth.status).toBe(401);

      const agent = request.agent(app);
      await agent.post('/api/auth/register').send(baseUser);

      // Create
      const createRes = await agent.post('/api/users/me/experience').send({
        title: 'Frontend Intern',
        company: 'DevStudio',
        from: 'Jun 2024',
        to: 'Sep 2024',
        description: 'Built reusable UI components in React.',
      });
      expect(createRes.status).toBe(201);
      const expId = createRes.body.data.experience._id;
      expect(expId).toBeTruthy();

      // Update
      const updateRes = await agent.patch(`/api/users/me/experience/${expId}`).send({
        title: 'Junior Frontend Developer',
        to: 'Present',
      });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.experience.title).toBe('Junior Frontend Developer');
      expect(updateRes.body.data.experience.to).toBe('Present');

      // Malformed ID
      const badId = await agent.patch('/api/users/me/experience/not-an-id').send({
        title: 'Updated',
      });
      expect(badId.status).toBe(400);

      // Delete
      const deleteRes = await agent.delete(`/api/users/me/experience/${expId}`);
      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.data.user.experience).toHaveLength(0);

      // Deleting again returns 404
      const deleteMissing = await agent.delete(`/api/users/me/experience/${expId}`);
      expect(deleteMissing.status).toBe(404);
    });
  });
});
