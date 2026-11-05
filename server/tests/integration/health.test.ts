import request from 'supertest';
import { createApp } from '../../src/app';
import { AppConfig } from '../../src/config/app.config';
import { DatabaseManager } from '../../src/infrastructure/database/sequelize';

function createTestConfig(overrides: Partial<AppConfig> = {}): AppConfig {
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
    ...overrides,
  };
}

describe('health endpoints', () => {
  it('returns liveness information', async () => {
    const app = createApp({ config: createTestConfig() });
    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: 'ok',
      service: 'restaurant-api',
      version: 'v1',
    });
    expect(response.body.redis).toMatchObject({ enabled: false, status: 'DISABLED', latencyMs: null });
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('DENY');
    expect(response.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(response.headers['permissions-policy']).toContain('camera=()');
  });

  it('returns readiness when database is disabled', async () => {
    const app = createApp({ config: createTestConfig() });
    const response = await request(app).get('/api/v1/health/readiness');

    expect(response.status).toBe(200);
    expect(response.body.database.status).toBe('disabled');
  });

  it('returns readiness failure when database authentication fails', async () => {
    const config = createTestConfig({
      database: {
        enabled: true,
        url: 'postgres://localhost:5432/restaurant_app',
        poolMax: 5,
        idleTimeoutMillis: 1000,
        connectionTimeoutMillis: 1000,
      },
    });

    const failingDatabaseManager: Pick<DatabaseManager, 'authenticate' | 'close' | 'connect'> = {
      connect: () => null,
      authenticate: async () => {
        throw new Error('Database unavailable');
      },
      close: async () => undefined,
    };

    const app = createApp({ config, databaseManager: failingDatabaseManager as DatabaseManager });
    const response = await request(app).get('/api/v1/health/readiness');

    expect(response.status).toBe(503);
    expect(response.body.database.connected).toBe(false);
  });

  it('allows configured CORS origins but does not reflect untrusted origins', async () => {
    const app = createApp({ config: createTestConfig() });
    const allowed = await request(app).get('/api/v1/health').set('Origin', 'http://localhost:4200');
    const denied = await request(app).get('/api/v1/health').set('Origin', 'https://attacker.example');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:4200');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('rejects oversized JSON bodies with a normalized 413 error', async () => {
    const config = createTestConfig({ jsonBodyLimit: '64b' });
    const app = createApp({ config });
    const response = await request(app).post('/api/v1/auth/login').send({ payload: 'x'.repeat(256) });
    expect(response.status).toBe(413);
    expect(response.body.error).toMatchObject({ code: 'REQUEST_TOO_LARGE', message: 'Request body exceeds the configured limit.' });
  });

  it('adds HSTS for configured production HTTPS behind a trusted proxy', async () => {
    const config = createTestConfig({ environment: 'production', security: { trustProxy: 'loopback', hstsEnabled: true, contentSecurityPolicyEnabled: true, shutdownTimeoutMs: 3000, requestTimeoutMs: 5000, headersTimeoutMs: 4000, keepAliveTimeoutMs: 1000 } });
    const app = createApp({ config });
    const response = await request(app).get('/api/v1/health').set('X-Forwarded-Proto', 'https');
    expect(response.status).toBe(200);
    expect(response.headers['strict-transport-security']).toContain('max-age=31536000');
  });
});