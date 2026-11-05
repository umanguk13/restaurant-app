import { buildOpenApiSpec } from '../../src/infrastructure/openapi/openapi';

function createConfig() { return { serviceName: 'restaurant-api', serviceVersion: '1.0.0', environment: 'test', host: '127.0.0.1', port: 3000, apiPrefix: '/api', apiVersion: 'v1', corsOrigin: ['http://localhost:4200'], corsCredentials: true, jsonBodyLimit: '1mb', swaggerEnabled: false, logLevel: 'silent', auth: { passwordSaltRounds: 12, accessSecret: 'replace-with-a-long-random-string-at-least-32-chars', refreshSecret: 'replace-with-a-long-random-string-at-least-32-chars', issuer: 'restaurant-api', audience: 'restaurant-web', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' }, database: { enabled: false, poolMax: 5, idleTimeoutMillis: 1000, connectionTimeoutMillis: 1000 } } as const; }

describe('openapi payments contract', () => {
  it('documents the payment and refund route surface', () => {
    const spec = buildOpenApiSpec(createConfig() as any) as any;
    const expectedPaths = [
      '/api/v1/payments',
      '/api/v1/payments/{id}',
      '/api/v1/payments/{id}/transition',
      '/api/v1/payments/{id}/capture',
      '/api/v1/payments/{id}/cancel',
      '/api/v1/payments/{id}/status-history',
      '/api/v1/payments/refunds',
      '/api/v1/payments/refunds/{id}',
      '/api/v1/payments/refunds/{id}/process',
      '/api/v1/payments/refunds/{id}/cancel',
    ];

    for (const path of expectedPaths) expect(spec.paths[path]).toBeDefined();
    expect(spec.paths['/api/v1/payments']?.post?.parameters?.some((parameter: any) => parameter.name === 'Idempotency-Key' && parameter.in === 'header')).toBe(true);
    expect(spec.components.schemas.Payment).toBeDefined();
    expect(spec.components.schemas.Refund).toBeDefined();
    expect(spec.components.schemas.CreatePaymentRequest).toBeDefined();
    expect(spec.components.schemas.CreateRefundRequest).toBeDefined();
    expect(spec.components.schemas.PaymentListResponse).toBeDefined();
    expect(spec.components.schemas.RefundListResponse).toBeDefined();
    expect(spec.components.schemas.PaymentResponse).toEqual({ $ref: '#/components/schemas/Payment' });
    expect(spec.components.schemas.RefundResponse).toEqual({ $ref: '#/components/schemas/Refund' });
    expect(spec.components.schemas.PaymentStatusHistoryListResponse.type).toBe('array');
    expect(spec.components.schemas.PaymentListResponse.properties.data.type).toBe('array');
  });
});