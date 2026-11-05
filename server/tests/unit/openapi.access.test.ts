import { buildOpenApiSpec } from '../../src/infrastructure/openapi/openapi';

function createConfig() {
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
    database: { enabled: false, poolMax: 5, idleTimeoutMillis: 1000, connectionTimeoutMillis: 1000 },
  } as const;
}

describe('OpenAPI access contract', () => {
  it('documents the user, role, assignment, and permission routes without exposing password hashes', () => {
    const spec = buildOpenApiSpec(createConfig() as never) as any;
    const expectedMethods: Record<string, string[]> = {
      '/api/v1/users': ['get', 'post'],
      '/api/v1/users/{id}': ['get', 'patch'],
      '/api/v1/users/{id}/roles': ['get', 'post'],
      '/api/v1/users/{id}/roles/{roleId}': ['delete'],
      '/api/v1/roles': ['get', 'post'],
      '/api/v1/roles/{id}': ['get', 'patch'],
      '/api/v1/roles/{id}/permissions': ['get', 'post'],
      '/api/v1/roles/{id}/permissions/{permissionId}': ['delete'],
      '/api/v1/permissions': ['get'],
      '/api/v1/permissions/{id}': ['get'],
    };

    for (const [path, methods] of Object.entries(expectedMethods)) {
      expect(Object.keys(spec.paths[path]).sort()).toEqual(methods.sort());
      for (const method of methods) expect(spec.paths[path][method].security).toEqual([{ bearerAuth: [] }]);
    }

    const schemas = spec.components.schemas;
    expect(schemas.CreateAccessUserRequest.properties.password.writeOnly).toBe(true);
    expect(JSON.stringify(schemas.AccessUser)).not.toContain('passwordHash');
    expect(spec.paths['/api/v1/users/{id}/roles/{roleId}'].delete.parameters).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'scopeType', required: true }),
      expect.objectContaining({ name: 'scopeId', required: true }),
    ]));
  });
});
