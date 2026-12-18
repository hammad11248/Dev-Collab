import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../app.js';
import User from '../models/User.js';
import { adminOnly, protect } from '../middleware/authMiddleware.js';
import { errorHandler } from '../middleware/errorHandler.js';

let mongoServer;

const validUser = {
  name: 'Amina Tariq',
  username: 'amina_dev',
  email: 'amina@example.com',
  password: 'Password123',
  confirmPassword: 'Password123',
};

describe('Authentication API', () => {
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

  describe('POST /api/auth/register', () => {
    it('registers a user, hashes password, sets httpOnly cookie, and omits password', async () => {
      const res = await request(app).post('/api/auth/register').send(validUser);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user).toMatchObject({
        name: 'Amina Tariq',
        username: 'amina_dev',
        email: 'amina@example.com',
        role: 'user',
        isBanned: false,
      });
      expect(res.body.data.user.password).toBeUndefined();

      const setCookie = res.headers['set-cookie']?.[0] || '';
      expect(setCookie).toContain('token=');
      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('SameSite=Lax');

      const stored = await User.findOne({ email: validUser.email }).select('+password');
      expect(stored.password).not.toBe(validUser.password);
    });

    it('rejects duplicate email and duplicate username with 409', async () => {
      await request(app).post('/api/auth/register').send(validUser);

      const dupEmail = await request(app).post('/api/auth/register').send({
        ...validUser,
        username: 'amina_two',
      });
      expect(dupEmail.status).toBe(409);
      expect(dupEmail.body.success).toBe(false);

      const dupUsername = await request(app).post('/api/auth/register').send({
        ...validUser,
        email: 'other@example.com',
      });
      expect(dupUsername.status).toBe(409);
      expect(dupUsername.body.success).toBe(false);
    });

    it('returns 400 validation errors for weak password or mismatched confirmPassword', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'A',
        username: 'bad user!',
        email: 'not-an-email',
        password: 'weak',
        confirmPassword: 'different',
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(Array.isArray(res.body.errors)).toBe(true);
      expect(res.body.errors.length).toBeGreaterThan(0);
    });
  });

  describe('POST /api/auth/login & session behavior', () => {
    beforeEach(async () => {
      await request(app).post('/api/auth/register').send(validUser);
    });

    it('logs in with persistent cookie when rememberMe is true and session cookie when false', async () => {
      const persistentRes = await request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', '10.0.0.10')
        .send({ email: validUser.email, password: validUser.password, rememberMe: true });

      expect(persistentRes.status).toBe(200);
      expect(persistentRes.headers['set-cookie'][0]).toContain('Max-Age=');

      const sessionRes = await request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', '10.0.0.11')
        .send({ email: validUser.email, password: validUser.password, rememberMe: false });

      expect(sessionRes.status).toBe(200);
      expect(sessionRes.headers['set-cookie'][0]).not.toContain('Max-Age=');
    });

    it('returns the same generic 401 message for unknown email and wrong password', async () => {
      const wrongEmail = await request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', '10.0.0.12')
        .send({ email: 'missing@example.com', password: validUser.password });

      const wrongPass = await request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', '10.0.0.13')
        .send({ email: validUser.email, password: 'WrongPassword123' });

      expect(wrongEmail.status).toBe(401);
      expect(wrongPass.status).toBe(401);
      expect(wrongEmail.body.message).toBe('Invalid email or password.');
      expect(wrongPass.body.message).toBe('Invalid email or password.');
    });

    it('blocks banned users with 403', async () => {
      await User.updateOne({ email: validUser.email }, { isBanned: true });

      const res = await request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', '10.0.0.14')
        .send({ email: validUser.email, password: validUser.password });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it('rate limits excessive login attempts with 429', async () => {
      for (let i = 0; i < 10; i += 1) {
        await request(app)
          .post('/api/auth/login')
          .set('X-Forwarded-For', '10.0.0.99')
          .send({ email: validUser.email, password: 'WrongPassword1' });
      }

      const blocked = await request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', '10.0.0.99')
        .send({ email: validUser.email, password: 'WrongPassword1' });

      expect(blocked.status).toBe(429);
      expect(blocked.body.success).toBe(false);
    });
  });

  describe('GET /api/auth/me, POST /api/auth/logout & adminOnly middleware', () => {
    it('rejects unauthenticated /me and clears session on logout', async () => {
      const unauth = await request(app).get('/api/auth/me');
      expect(unauth.status).toBe(401);

      const agent = request.agent(app);
      await agent.post('/api/auth/register').send(validUser);

      const meRes = await agent.get('/api/auth/me');
      expect(meRes.status).toBe(200);
      expect(meRes.body.data.user.username).toBe('amina_dev');

      const logoutRes = await agent.post('/api/auth/logout');
      expect(logoutRes.status).toBe(200);

      const afterLogout = await agent.get('/api/auth/me');
      expect(afterLogout.status).toBe(401);
    });

    it('enforces adminOnly middleware for user vs admin roles', async () => {
      const miniApp = express();
      miniApp.use(cookieParser());
      miniApp.get('/admin-check', protect, adminOnly, (_req, res) => {
        res.json({ success: true, data: { ok: true }, message: 'Admin ok' });
      });
      miniApp.use(errorHandler);

      const regRes = await request(app).post('/api/auth/register').send(validUser);
      const userCookie = regRes.headers['set-cookie'];

      const userAttempt = await request(miniApp).get('/admin-check').set('Cookie', userCookie);
      expect(userAttempt.status).toBe(403);

      await User.updateOne({ email: validUser.email }, { role: 'admin' });
      const adminAttempt = await request(miniApp).get('/admin-check').set('Cookie', userCookie);
      expect(adminAttempt.status).toBe(200);
      expect(adminAttempt.body.success).toBe(true);
    });
  });

  describe('PATCH /api/auth/change-password & DELETE /api/auth/account', () => {
    it('changes password after verifying current password', async () => {
      const agent = request.agent(app);
      await agent.post('/api/auth/register').send(validUser);

      const badCurrent = await agent.patch('/api/auth/change-password').send({
        currentPassword: 'WrongPassword1',
        newPassword: 'NewPassword456',
        confirmPassword: 'NewPassword456',
      });
      expect(badCurrent.status).toBe(401);

      const okChange = await agent.patch('/api/auth/change-password').send({
        currentPassword: validUser.password,
        newPassword: 'NewPassword456',
        confirmPassword: 'NewPassword456',
      });
      expect(okChange.status).toBe(200);

      const newLogin = await request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', '10.0.0.20')
        .send({ email: validUser.email, password: 'NewPassword456' });
      expect(newLogin.status).toBe(200);
    });

    it('requires matching username confirmation before deleting account', async () => {
      const agent = request.agent(app);
      await agent.post('/api/auth/register').send(validUser);

      const mismatch = await agent.delete('/api/auth/account').send({
        username: 'wrong_username',
      });
      expect(mismatch.status).toBe(400);

      const deleted = await agent.delete('/api/auth/account').send({
        username: validUser.username,
      });
      expect(deleted.status).toBe(200);

      const userInDb = await User.findOne({ email: validUser.email });
      expect(userInDb).toBeNull();

      const meAfterDelete = await agent.get('/api/auth/me');
      expect(meAfterDelete.status).toBe(401);
    });
  });
});
