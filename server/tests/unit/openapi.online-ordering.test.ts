import { buildOpenApiSpec } from '../../src/infrastructure/openapi/openapi';

describe('online ordering OpenAPI contract', () => {
  it('documents the session-scoped public menu and order idempotency header', () => {
    const spec = buildOpenApiSpec({
      apiPrefix: '/api',
      apiVersion: 'v1',
      serviceName: 'restaurant-api',
      serviceVersion: '1.0.0',
      environment: 'test',
      host: 'localhost',
      port: 3000,
      corsOrigin: ['http://localhost:4200'],
      corsCredentials: true,
      jsonBodyLimit: '1mb',
      swaggerEnabled: true,
      logLevel: 'silent',
      auth: { passwordSaltRounds: 10, accessSecret: 'access-secret', refreshSecret: 'refresh-secret', issuer: 'restaurant-api', audience: 'restaurant-web', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' },
      database: { enabled: false, poolMax: 20, idleTimeoutMillis: 30000, connectionTimeoutMillis: 2000 },
    } as any) as any;

    const menuPath = spec.paths['/api/v1/public/ordering-sessions/{sessionToken}/menu'];
    const orderPath = spec.paths['/api/v1/public/ordering-sessions/{sessionToken}/orders'];
    const sessionPath = spec.paths['/api/v1/public/ordering-sessions'];
    const contextPath = spec.paths['/api/v1/public/ordering-sessions/{sessionToken}'];

    expect(menuPath.get.responses['200'].content['application/json'].schema.$ref).toBe('#/components/schemas/PublicMenuResponse');
    expect(menuPath.get.security).toEqual([]);
    expect(sessionPath.post.security).toEqual([]);
    expect(contextPath.get.security).toEqual([]);
    expect(orderPath.post.security).toEqual([]);
    expect(orderPath.post.parameters).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'Idempotency-Key', in: 'header' })]));
    expect(spec.components.schemas.PublicMenuResponse).toBeDefined();
  });
});