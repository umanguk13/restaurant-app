import { buildOpenApiSpec } from '../../src/infrastructure/openapi/openapi';

function config() {
  return {
    serviceName: 'restaurant-api', serviceVersion: '1.0.0', environment: 'test', host: '127.0.0.1', port: 3000, apiPrefix: '/api', apiVersion: 'v1', corsOrigin: [], corsCredentials: true, jsonBodyLimit: '1mb', swaggerEnabled: false, logLevel: 'silent',
    auth: { passwordSaltRounds: 10, accessSecret: '12345678901234567890123456789012', refreshSecret: 'abcdefghijklmnopqrstuvwxyz123456', issuer: 'restaurant-api', audience: 'restaurant-web', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' },
    database: { enabled: false, poolMax: 5, idleTimeoutMillis: 1000, connectionTimeoutMillis: 1000 },
  };
}

describe('Loyalty OpenAPI parity', () => {
  it('documents every implemented Loyalty endpoint and method', () => {
    const spec = buildOpenApiSpec(config() as never) as any;
    const expected: Record<string, string[]> = {
      '/api/v1/loyalty/programs': ['get', 'post'],
      '/api/v1/loyalty/programs/{programId}': ['patch'],
      '/api/v1/loyalty/accounts': ['get', 'post'],
      '/api/v1/loyalty/accounts/{accountId}': ['delete', 'get', 'patch'],
      '/api/v1/loyalty/accounts/{accountId}/transactions': ['get'],
      '/api/v1/loyalty/accounts/{accountId}/earn': ['post'],
      '/api/v1/loyalty/accounts/{accountId}/redeem': ['post'],
      '/api/v1/loyalty/accounts/{accountId}/adjust': ['post'],
      '/api/v1/loyalty/transactions/{transactionId}/reverse': ['post'],
      '/api/v1/loyalty/orders/{orderId}/earn': ['post'],
      '/api/v1/loyalty/rewards': ['get', 'post'],
      '/api/v1/loyalty/rewards/{rewardId}': ['delete', 'get', 'patch'],
    };
    for (const [path, methods] of Object.entries(expected)) {
      expect(spec.paths[path]).toBeDefined();
      expect(Object.keys(spec.paths[path]).sort()).toEqual(methods.sort());
      for (const method of methods) {
        expect(spec.paths[path][method].security).toEqual([{ bearerAuth: [] }]);
      }
    }
  });
});
