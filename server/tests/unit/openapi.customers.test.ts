import { buildOpenApiSpec } from '../../src/infrastructure/openapi/openapi';

describe('customers OpenAPI contract', () => {
  it('documents customer, address, and order-history routes', () => {
    const spec = buildOpenApiSpec({ apiPrefix: '/api', apiVersion: 'v1', serviceName: 'api', serviceVersion: '1', environment: 'test', host: 'localhost', port: 3000, corsOrigin: [], corsCredentials: true, jsonBodyLimit: '1mb', swaggerEnabled: false, logLevel: 'silent', auth: { passwordSaltRounds: 10, accessSecret: 'access-secret', refreshSecret: 'refresh-secret', issuer: 'api', audience: 'web', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' }, database: { enabled: false, poolMax: 1, idleTimeoutMillis: 1000, connectionTimeoutMillis: 1000 } } as any) as any;
    expect(spec.paths['/api/v1/customers'].post.security).toEqual([{ bearerAuth: [] }]);
    expect(spec.paths['/api/v1/customers/{customerId}/addresses/{addressId}'].patch).toBeDefined();
    expect(spec.paths['/api/v1/customers/{customerId}/orders'].get).toBeDefined();
    expect(spec.components.schemas.Customer).toBeDefined();
    expect(spec.components.schemas.CustomerAddress).toBeDefined();
  });
});
