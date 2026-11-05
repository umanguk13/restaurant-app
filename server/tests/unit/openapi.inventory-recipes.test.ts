import { buildOpenApiSpec } from '../../src/infrastructure/openapi/openapi';
import { recipeInputSchema, recipeListSchema, recipePreviewSchema } from '../../src/modules/inventory/presentation/recipe-validators';

function config() {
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
  } as any;
}

const id = '20000000-0000-4000-8000-000000000001';

describe('inventory recipe API contract', () => {
  it('validates outlet recipe fields and requires explicit component data', () => {
    const valid = {
      menuItemId: id,
      name: 'Rice Bowl',
      yieldQuantity: '1',
      yieldUnitId: id,
      components: [{ inventoryItemId: id, quantity: '0.25', unitId: id, wastePercent: '2.5' }],
    };
    expect(recipeInputSchema.validate(valid).error).toBeUndefined();
    expect(recipeInputSchema.validate({ ...valid, components: [] }).error).toBeDefined();
    expect(recipeInputSchema.validate({ ...valid, outletId: id }).error).toBeDefined();
  });

  it('bounds pagination and accepts only positive preview quantities', () => {
    expect(recipeListSchema.validate({ page: 1, pageSize: 100 }).error).toBeUndefined();
    expect(recipeListSchema.validate({ page: 1, pageSize: 101 }).error).toBeDefined();
    expect(recipePreviewSchema.validate({ quantity: '2.5' }).error).toBeUndefined();
    expect(recipePreviewSchema.validate({ quantity: '0' }).error).toBeDefined();
  });

  it('documents outlet recipe routes and the theoretical-only preview boundary', () => {
    const spec = buildOpenApiSpec(config()) as any;
    expect(spec.paths['/api/v1/inventory/recipes']?.get).toBeDefined();
    expect(spec.paths['/api/v1/inventory/recipes']?.post).toBeDefined();
    expect(spec.paths['/api/v1/inventory/recipes/{id}/activate']?.post).toBeDefined();
    expect(spec.paths['/api/v1/inventory/recipes/{id}/preview']?.post.responses['200'].description)
      .toContain('no stock movement');
  });
});
