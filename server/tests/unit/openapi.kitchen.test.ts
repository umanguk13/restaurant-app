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

describe('openapi kitchen contract', () => {
  it('documents the kitchen and KOT route surface and reusable schemas', () => {
    const spec = buildOpenApiSpec(createConfig() as never) as any;

    const expectedPaths: Record<string, Array<'get' | 'post' | 'patch'>> = {
      '/api/v1/kitchens': ['get', 'post'],
      '/api/v1/kitchens/{id}': ['get', 'patch'],
      '/api/v1/kitchens/{kitchenId}/stations': ['get', 'post'],
      '/api/v1/kitchen-stations/{id}': ['get', 'patch'],
      '/api/v1/kots': ['get', 'post'],
      '/api/v1/kots/{id}': ['get', 'patch'],
      '/api/v1/kots/{id}/transition': ['post'],
      '/api/v1/kots/{id}/reprint': ['post'],
      '/api/v1/kots/{id}/void': ['post'],
      '/api/v1/kots/{id}/status-history': ['get'],
      '/api/v1/kots/{kotId}/items': ['get'],
      '/api/v1/kot-items/{id}': ['get'],
      '/api/v1/kot-items/{id}/transition': ['post'],
      '/api/v1/kot-items/{id}/status-history': ['get'],
    };

    for (const [path, methods] of Object.entries(expectedPaths)) {
      expect(spec.paths[path]).toBeDefined();
      expect(Object.keys(spec.paths[path]).sort()).toEqual(methods.sort());
    }

    const schemaNames = [
      'Kitchen',
      'KitchenStation',
      'KotItem',
      'KotStatusHistory',
      'KotItemStatusHistory',
      'Kot',
      'CreateKitchenRequest',
      'UpdateKitchenRequest',
      'CreateKitchenStationRequest',
      'UpdateKitchenStationRequest',
      'CreateKotRequest',
      'UpdateKotRequest',
      'KotTransitionRequest',
      'KotVoidRequest',
      'KotItemTransitionRequest',
      'KitchenResponse',
      'KitchenMutationResponse',
      'KitchenListResponse',
      'KitchenStationResponse',
      'KitchenStationMutationResponse',
      'KitchenStationListResponse',
      'KotResponse',
      'KotMutationResponse',
      'KotListResponse',
      'KotItemResponse',
      'KotItemMutationResponse',
      'KotItemListResponse',
      'KotStatusHistoryListResponse',
      'KotItemStatusHistoryListResponse',
    ];

    for (const schemaName of schemaNames) {
      expect(spec.components.schemas[schemaName]).toBeDefined();
    }

    expect(spec.paths['/api/v1/kots']?.post?.requestBody?.content?.['application/json']?.schema?.$ref).toBe('#/components/schemas/CreateKotRequest');
    expect(spec.paths['/api/v1/kots']?.post?.parameters?.some((parameter: any) => parameter.name === 'Idempotency-Key' && parameter.in === 'header')).toBe(true);
    expect(spec.paths['/api/v1/kots/{id}/transition']?.post?.parameters?.some((parameter: any) => parameter.name === 'Idempotency-Key' && parameter.in === 'header')).toBe(true);
    expect(spec.paths['/api/v1/kots/{id}/reprint']?.post?.parameters?.some((parameter: any) => parameter.name === 'Idempotency-Key' && parameter.in === 'header')).toBe(true);
    expect(spec.paths['/api/v1/kots/{id}/void']?.post?.parameters?.some((parameter: any) => parameter.name === 'Idempotency-Key' && parameter.in === 'header')).toBe(true);
    expect(spec.paths['/api/v1/kot-items/{id}/transition']?.post?.requestBody?.content?.['application/json']?.schema?.$ref).toBe('#/components/schemas/KotItemTransitionRequest');
  });
});
