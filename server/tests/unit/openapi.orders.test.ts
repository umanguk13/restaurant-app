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
    database: {
      enabled: false,
      poolMax: 5,
      idleTimeoutMillis: 1000,
      connectionTimeoutMillis: 1000,
    },
  } as const;
}

describe('openapi orders contract', () => {
  it('documents the actual orders route surface and reusable schemas', () => {
    const spec = buildOpenApiSpec(createConfig() as never) as any;

    const expectedPaths: Record<string, Array<'get' | 'post' | 'patch'>> = {
      '/api/v1/orders': ['get', 'post'],
      '/api/v1/orders/{id}': ['get', 'patch'],
      '/api/v1/orders/{id}/place': ['post'],
      '/api/v1/orders/{id}/confirm': ['post'],
      '/api/v1/orders/{id}/cancel': ['post'],
      '/api/v1/orders/{id}/status': ['post'],
      '/api/v1/orders/{id}/status-history': ['get'],
    };

    for (const [path, methods] of Object.entries(expectedPaths)) {
      expect(spec.paths[path]).toBeDefined();
      expect(Object.keys(spec.paths[path]).sort()).toEqual(methods.sort());
    }

    const schemaNames = [
      'OrderItemModifier',
      'OrderItem',
      'OrderDiscount',
      'OrderTax',
      'OrderPayment',
      'OrderStatusHistory',
      'Order',
      'CreateOrderRequest',
      'UpdateOrderRequest',
      'OrderTransitionRequest',
      'OrderResponse',
      'OrderMutationResponse',
      'OrderListResponse',
      'OrderStatusHistoryListResponse',
    ];

    for (const schemaName of schemaNames) {
      expect(spec.components.schemas[schemaName]).toBeDefined();
    }

    expect(spec.paths['/api/v1/orders']?.post?.requestBody?.content?.['application/json']?.schema?.$ref).toBe('#/components/schemas/CreateOrderRequest');
    expect(spec.paths['/api/v1/orders']?.post?.parameters).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'Idempotency-Key', in: 'header', required: false }),
      expect.objectContaining({ name: 'X-Restaurant-Id', in: 'header', required: true }),
    ]));
    expect(spec.paths['/api/v1/orders/{id}/status-history']?.get?.responses?.[200]?.content?.['application/json']?.schema?.$ref).toBe('#/components/schemas/OrderStatusHistoryListResponse');
  });
});
