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

function collectRefs(value: unknown, refs = new Set<string>()): Set<string> {
  if (!value || typeof value !== 'object') return refs;
  if (Array.isArray(value)) {
    for (const item of value) collectRefs(item, refs);
    return refs;
  }
  const objectValue = value as Record<string, unknown>;
  if (typeof objectValue['$ref'] === 'string') refs.add(objectValue['$ref']);
  for (const nested of Object.values(objectValue)) collectRefs(nested, refs);
  return refs;
}

describe('openapi procurement contract', () => {
  it('documents the procurement route surface, reusable schemas, and idempotency headers', () => {
    const spec = buildOpenApiSpec(createConfig() as any) as any;

    const expectedPaths: Record<string, Array<'get' | 'post' | 'patch'>> = {
      '/api/v1/procurement/suppliers': ['get', 'post'],
      '/api/v1/procurement/suppliers/{id}': ['get', 'patch'],
      '/api/v1/procurement/suppliers/{supplierId}/purchase-orders': ['get'],
      '/api/v1/procurement/purchase-orders': ['get', 'post'],
      '/api/v1/procurement/purchase-orders/{id}': ['get', 'patch'],
      '/api/v1/procurement/purchase-orders/{id}/submit': ['post'],
      '/api/v1/procurement/purchase-orders/{id}/approve': ['post'],
      '/api/v1/procurement/purchase-orders/{id}/reject': ['post'],
      '/api/v1/procurement/purchase-orders/{id}/cancel': ['post'],
      '/api/v1/procurement/goods-receipts': ['get', 'post'],
      '/api/v1/procurement/goods-receipts/{id}': ['get'],
      '/api/v1/procurement/goods-receipts/{id}/post': ['post'],
      '/api/v1/procurement/goods-receipts/{id}/cancel': ['post'],
    };

    for (const [path, methods] of Object.entries(expectedPaths)) {
      expect(spec.paths[path]).toBeDefined();
      expect(Object.keys(spec.paths[path]).sort()).toEqual(methods.sort());
    }

    const schemaNames = [
      'Supplier',
      'PurchaseOrderItem',
      'PurchaseOrder',
      'GoodsReceiptItem',
      'GoodsReceipt',
      'CreateSupplierRequest',
      'UpdateSupplierRequest',
      'CreatePurchaseOrderRequest',
      'UpdatePurchaseOrderRequest',
      'SubmitPurchaseOrderRequest',
      'ApprovePurchaseOrderRequest',
      'RejectPurchaseOrderRequest',
      'CancelPurchaseOrderRequest',
      'CreateGoodsReceiptRequest',
      'PostGoodsReceiptRequest',
      'CancelGoodsReceiptRequest',
      'SupplierResponse',
      'SupplierMutationResponse',
      'SupplierListResponse',
      'PurchaseOrderResponse',
      'PurchaseOrderMutationResponse',
      'PurchaseOrderListResponse',
      'GoodsReceiptResponse',
      'GoodsReceiptMutationResponse',
      'GoodsReceiptListResponse',
    ];

    for (const schemaName of schemaNames) {
      expect(spec.components.schemas[schemaName]).toBeDefined();
    }

    expect(spec.paths['/api/v1/procurement/purchase-orders']?.post?.parameters?.some((parameter: any) => parameter.name === 'Idempotency-Key' && parameter.in === 'header')).toBe(true);
    expect(spec.paths['/api/v1/procurement/purchase-orders/{id}/submit']?.post?.parameters?.some((parameter: any) => parameter.name === 'Idempotency-Key' && parameter.in === 'header')).toBe(true);
    expect(spec.paths['/api/v1/procurement/purchase-orders/{id}/approve']?.post?.parameters?.some((parameter: any) => parameter.name === 'Idempotency-Key' && parameter.in === 'header')).toBe(true);
    expect(spec.paths['/api/v1/procurement/purchase-orders/{id}/reject']?.post?.parameters?.some((parameter: any) => parameter.name === 'Idempotency-Key' && parameter.in === 'header')).toBe(true);
    expect(spec.paths['/api/v1/procurement/purchase-orders/{id}/cancel']?.post?.parameters?.some((parameter: any) => parameter.name === 'Idempotency-Key' && parameter.in === 'header')).toBe(true);
    expect(spec.paths['/api/v1/procurement/goods-receipts']?.post?.parameters?.some((parameter: any) => parameter.name === 'Idempotency-Key' && parameter.in === 'header')).toBe(true);
    expect(spec.paths['/api/v1/procurement/goods-receipts/{id}/post']?.post?.parameters?.some((parameter: any) => parameter.name === 'Idempotency-Key' && parameter.in === 'header')).toBe(true);
    expect(spec.paths['/api/v1/procurement/goods-receipts/{id}/cancel']?.post?.parameters?.some((parameter: any) => parameter.name === 'Idempotency-Key' && parameter.in === 'header')).toBe(true);

    const refs = new Set<string>();
    for (const path of Object.keys(expectedPaths)) {
      collectRefs(spec.paths[path], refs);
    }

    for (const ref of refs) {
      if (!ref.startsWith('#/components/schemas/')) continue;
      const schemaName = ref.split('/').pop() as string;
      expect(spec.components.schemas[schemaName]).toBeDefined();
    }
  });
});