import request from 'supertest';
import { createApp } from '../../src/app';
import { AppConfig } from '../../src/config/app.config';

function createTestConfig(): AppConfig {
  return {
    serviceName: 'restaurant-api',
    serviceVersion: '1.0.0',
    environment: 'test',
    host: '127.0.0.1',
    port: 3000,
    apiPrefix: '/api',
    apiVersion: 'v1',
    corsOrigin: ['http://localhost:4200'],
    corsCredentials: true,
    jsonBodyLimit: '1mb',
    swaggerEnabled: false,
    logLevel: 'silent',
    auth: {
      passwordSaltRounds: 12,
      accessSecret: 'replace-with-a-long-random-string-at-least-32-chars',
      refreshSecret: 'replace-with-a-long-random-string-at-least-32-chars',
      issuer: 'restaurant-api',
      audience: 'restaurant-web',
      accessTokenExpiresIn: '15m',
      refreshTokenExpiresIn: '30d',
    },
    database: {
      enabled: false,
      poolMax: 5,
      idleTimeoutMillis: 1000,
      connectionTimeoutMillis: 1000,
    },
  };
}

describe('auth routes', () => {
  it('return service unavailable when the database is not configured', async () => {
    const app = createApp({ config: createTestConfig() });
    const response = await request(app).post('/api/v1/auth/login').send({ email: 'user@example.com', password: 'StrongPass123!' });

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('DATABASE_ERROR');
    expect(response.body.error.message).toContain('Authentication module requires a configured database');
  });

  it('registers the current-user route under the versioned API prefix', async () => {
    const app = createApp({ config: createTestConfig() });
    const response = await request(app).get('/api/v1/auth/me');

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('DATABASE_ERROR');
  });
});
