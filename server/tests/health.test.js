import { describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../app.js';

describe('GET /api/health', () => {
  it('returns 200 with the standard { success, data, message } envelope', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe('Dev-Collab API is healthy');
    expect(res.body.data).toMatchObject({
      status: 'ok',
      environment: expect.any(String),
      uptimeSeconds: expect.any(Number),
      timestamp: expect.any(String),
      database: expect.any(String),
    });
  });

  it('returns 404 envelope without stack traces for unknown routes', async () => {
    const res = await request(app).get('/api/non-existent-route');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      data: null,
      message: 'Route not found: GET /api/non-existent-route',
    });
    expect(res.body.stack).toBeUndefined();
  });
});
