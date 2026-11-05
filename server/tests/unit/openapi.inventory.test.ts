import { buildOpenApiSpec } from '../../src/infrastructure/openapi/openapi';
import { reorderConfigurationUpsertSchema, stockConsumeSchema } from '../../src/modules/inventory/presentation/validators';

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
  } as any;
}

describe('openapi inventory contract', () => {
  it('accepts only manual source metadata and does not require a reference', () => {
    const base = {
      inventoryItemId: '20000000-0000-4000-8000-000000000001',
      outletId: '20000000-0000-4000-8000-000000000002',
      quantity: '1',
    };

    expect(stockConsumeSchema.validate(base).error).toBeUndefined();
    expect(stockConsumeSchema.validate({ ...base, referenceType: 'MANUAL', referenceId: 'note-1' }).error).toBeUndefined();
    expect(stockConsumeSchema.validate({ ...base, referenceType: 'KOT', referenceId: 'kot-1' }).error).toBeDefined();
  });

  it('documents inventory routes, reusable schemas, and idempotency headers', () => {
    const spec = buildOpenApiSpec(createConfig() as any) as any;

    const expectedPaths: any[] = [
      ['/api/v1/inventory/categories', ['get', 'post']],
      ['/api/v1/inventory/categories/{id}', ['get', 'patch']],
      ['/api/v1/inventory/units', ['get', 'post']],
      ['/api/v1/inventory/units/{id}', ['get', 'patch']],
      ['/api/v1/inventory/items', ['get', 'post']],
      ['/api/v1/inventory/items/{id}', ['get', 'patch']],
      ['/api/v1/inventory/stock', ['get']],
      ['/api/v1/inventory/stock/{inventoryItemId}', ['get']],
      ['/api/v1/inventory/stock/opening', ['post']],
      ['/api/v1/inventory/stock/adjust', ['post']],
      ['/api/v1/inventory/stock/transfers', ['post']],
      ['/api/v1/inventory/stock/reserve', ['post']],
      ['/api/v1/inventory/stock/release', ['post']],
      ['/api/v1/inventory/stock/consume', ['post']],
      ['/api/v1/inventory/movements', ['get']],
      ['/api/v1/inventory/movements/{id}', ['get']],
      ['/api/v1/inventory/consumptions', ['get']],
      ['/api/v1/inventory/low-stock', ['get']],
    ];

    for (const [path, methods] of expectedPaths) {
      expect(spec.paths[path]).toBeDefined();
      expect(Object.keys(spec.paths[path]).sort()).toEqual(methods.sort());
    }

    const schemaNames = [
      'InventoryCategory',
      'InventoryUnit',
      'InventoryItem',
      'StockBalance',
      'StockMovement',
      'InventoryCategoryCreateRequest',
      'InventoryCategoryUpdateRequest',
      'InventoryUnitCreateRequest',
      'InventoryUnitUpdateRequest',
      'InventoryItemCreateRequest',
      'InventoryItemUpdateRequest',
      'OpeningStockRequest',
      'StockAdjustmentRequest',
      'StockTransferRequest',
      'StockReservationRequest',
      'StockReleaseRequest',
      'StockConsumptionRequest',
      'InventoryCategoryListResponse',
      'InventoryUnitListResponse',
      'InventoryItemListResponse',
      'StockBalanceListResponse',
      'StockMovementListResponse',
      'LowStockItemListResponse',
    ];

    for (const schemaName of schemaNames) {
      expect(spec.components.schemas[schemaName]).toBeDefined();
    }

    expect(spec.paths['/api/v1/inventory/stock/opening']?.post?.parameters?.some((parameter: any) => parameter.name === 'Idempotency-Key' && parameter.in === 'header')).toBe(true);
    expect(spec.paths['/api/v1/inventory/stock/adjust']?.post?.parameters?.some((parameter: any) => parameter.name === 'Idempotency-Key' && parameter.in === 'header')).toBe(true);
    expect(spec.paths['/api/v1/inventory/stock/transfers']?.post?.parameters?.some((parameter: any) => parameter.name === 'Idempotency-Key' && parameter.in === 'header')).toBe(true);
    expect(spec.paths['/api/v1/inventory/stock/reserve']?.post?.parameters?.some((parameter: any) => parameter.name === 'Idempotency-Key' && parameter.in === 'header')).toBe(true);
    expect(spec.paths['/api/v1/inventory/stock/release']?.post?.parameters?.some((parameter: any) => parameter.name === 'Idempotency-Key' && parameter.in === 'header')).toBe(true);
    expect(spec.paths['/api/v1/inventory/stock/consume']?.post?.parameters?.some((parameter: any) => parameter.name === 'Idempotency-Key' && parameter.in === 'header')).toBe(true);
    expect(spec.components.schemas.StockConsumptionRequest.required).toEqual(['inventoryItemId', 'outletId', 'quantity']);
    expect(spec.components.schemas.StockConsumptionRequest.properties.referenceType.enum).toEqual(['MANUAL']);
    expect(spec.components.schemas.InventoryConsumption.properties.lines.items.$ref).toBe('#/components/schemas/InventoryConsumptionLine');
  });

  it('documents reorder configuration, backend stock alerts, and their outlet paging contracts', () => {
    const spec = buildOpenApiSpec(createConfig() as any) as any;
    expect(Object.keys(spec.paths['/api/v1/inventory/reorder-config']).sort()).toEqual(['get', 'put']);
    expect(spec.paths['/api/v1/inventory/stock-alerts'].get).toBeDefined();
    expect(spec.components.schemas.InventoryStockAlertListResponse.properties.pagination.$ref)
      .toBe('#/components/schemas/Pagination');
    expect(spec.components.schemas.InventoryStockAlert.allOf).toBeDefined();
    expect(reorderConfigurationUpsertSchema.validate({
      inventoryItemId: '20000000-0000-4000-8000-000000000001',
      reorderPoint: '10',
      reorderQuantity: '20',
      maximumStockLevel: '30',
      enabled: true,
    }).error).toBeUndefined();
    expect(reorderConfigurationUpsertSchema.validate({
      inventoryItemId: '20000000-0000-4000-8000-000000000001',
      restaurantId: '20000000-0000-4000-8000-000000000002',
      reorderPoint: '10',
      reorderQuantity: '20',
      enabled: true,
    }).error).toBeDefined();
  });
});