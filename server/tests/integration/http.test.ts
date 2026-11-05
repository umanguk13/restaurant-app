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

describe('http behavior', () => {
  it('generates a request id when missing', async () => {
    const app = createApp({ config: createTestConfig() });
    const response = await request(app).get('/api/v1/does-not-exist');

    expect(response.headers['x-request-id']).toBeDefined();
    expect(response.body.requestId).toBe(response.headers['x-request-id']);
  });

  it('preserves a valid incoming request id', async () => {
    const app = createApp({ config: createTestConfig() });
    const response = await request(app)
      .get('/api/v1/does-not-exist')
      .set('X-Request-Id', 'req-12345');

    expect(response.headers['x-request-id']).toBe('req-12345');
    expect(response.body.requestId).toBe('req-12345');
  });

  it('echoes correlation IDs and protects integration diagnostics behind authentication', async () => {
    const app = createApp({ config: createTestConfig() });
    const response = await request(app)
      .get('/api/v1/integration/health')
      .set('X-Correlation-Id', 'http-test:correlation');

    expect(response.headers['x-correlation-id']).toBe('http-test:correlation');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('keeps liveness available and reports degraded optional Redis readiness safely', async () => {
    const config = createTestConfig();
    config.redis = { enabled: true, host: '127.0.0.1', port: 6399, database: 0, connectTimeoutMs: 100, commandTimeoutMs: 100, reconnectLimit: 0, idempotencyTtlMs: 60000 };
    const app = createApp({ config });

    const live = await request(app).get('/api/v1/health');
    const ready = await request(app).get('/api/v1/health/readiness');

    expect(live.status).toBe(200);
    expect(live.body.redis).toMatchObject({ enabled: true, status: 'UNAVAILABLE', latencyMs: null });
    expect(ready.status).toBe(200);
    expect(ready.body.status).toBe('degraded');
    expect(JSON.stringify(ready.body)).not.toMatch(/redis:\/\/|password|credential/i);
  });

  it('returns the canonical error envelope for unknown routes', async () => {
    const app = createApp({ config: createTestConfig() });
    const response = await request(app).get('/api/v1/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
    expect(response.body.error.message).toContain('Route not found');
  });
});