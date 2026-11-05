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
  if (!value || typeof value !== 'object') {
    return refs;
  }

  if (Array.isArray(value)) {
    for (const item of value) collectRefs(item, refs);
    return refs;
  }

  const objectValue = value as Record<string, unknown>;
  if (typeof objectValue['$ref'] === 'string') {
    refs.add(objectValue['$ref']);
  }

  for (const nested of Object.values(objectValue)) {
    collectRefs(nested, refs);
  }

  return refs;
}

describe('openapi catalog contract', () => {
  it('documents the actual catalog route surface and reusable schemas', () => {
    const spec = buildOpenApiSpec(createConfig() as never) as any;

    const expectedPaths: Record<string, Array<'get' | 'post' | 'patch' | 'put' | 'delete'>> = {
      '/api/v1/menus': ['get', 'post'],
      '/api/v1/menus/{id}': ['get', 'patch'],
      '/api/v1/menu-categories': ['get', 'post'],
      '/api/v1/menu-categories/{id}': ['get', 'patch'],
      '/api/v1/menu-items': ['get', 'post'],
      '/api/v1/menu-items/{id}': ['get', 'patch'],
      '/api/v1/menu-items/{id}/modifier-groups': ['get', 'post'],
      '/api/v1/menu-items/{id}/modifier-groups/{modifierGroupId}': ['delete'],
      '/api/v1/menu-items/{id}/availability': ['get', 'put'],
      '/api/v1/menu-item-prices': ['get', 'post'],
      '/api/v1/menu-item-prices/{id}': ['patch'],
      '/api/v1/tax-categories': ['get', 'post'],
      '/api/v1/tax-categories/{id}': ['get', 'patch'],
      '/api/v1/modifier-groups': ['get', 'post'],
      '/api/v1/modifier-groups/{id}': ['get', 'patch'],
      '/api/v1/modifiers': ['get', 'post'],
      '/api/v1/modifiers/{id}': ['get', 'patch'],
    };

    const actualCatalogPaths = Object.keys(spec.paths)
      .filter((path) => path.startsWith('/api/v1/menu') || path.startsWith('/api/v1/tax-categories') || path.startsWith('/api/v1/modifier-groups') || path.startsWith('/api/v1/modifiers'))
      .sort();

    expect(actualCatalogPaths).toEqual(Object.keys(expectedPaths).sort());

    for (const [path, methods] of Object.entries(expectedPaths)) {
      expect(spec.paths[path]).toBeDefined();
      expect(Object.keys(spec.paths[path]).sort()).toEqual(methods.sort());
    }

    const schemaNames = [
      'CatalogMenu',
      'CatalogMenuCategory',
      'CatalogMenuItem',
      'CatalogMenuItemPrice',
      'CatalogTaxCategory',
      'CatalogModifierGroup',
      'CatalogModifier',
      'CatalogMenuItemModifierGroup',
      'CatalogMenuItemAvailability',
      'CreateMenuRequest',
      'UpdateMenuRequest',
      'CreateMenuCategoryRequest',
      'UpdateMenuCategoryRequest',
      'CreateMenuItemRequest',
      'UpdateMenuItemRequest',
      'CreateMenuItemPriceRequest',
      'UpdateMenuItemPriceRequest',
      'CreateTaxCategoryRequest',
      'UpdateTaxCategoryRequest',
      'CreateModifierGroupRequest',
      'UpdateModifierGroupRequest',
      'CreateModifierRequest',
      'UpdateModifierRequest',
      'CreateMenuItemModifierGroupRequest',
      'UpdateMenuItemAvailabilityRequest',
      'CatalogMenuListResponse',
      'CatalogMenuResponse',
      'CatalogMenuMutationResponse',
      'CatalogMenuCategoryListResponse',
      'CatalogMenuCategoryResponse',
      'CatalogMenuCategoryMutationResponse',
      'CatalogMenuItemListResponse',
      'CatalogMenuItemResponse',
      'CatalogMenuItemMutationResponse',
      'CatalogMenuItemPriceListResponse',
      'CatalogMenuItemPriceResponse',
      'CatalogMenuItemPriceMutationResponse',
      'CatalogTaxCategoryListResponse',
      'CatalogTaxCategoryResponse',
      'CatalogTaxCategoryMutationResponse',
      'CatalogModifierGroupListResponse',
      'CatalogModifierGroupResponse',
      'CatalogModifierGroupMutationResponse',
      'CatalogModifierListResponse',
      'CatalogModifierResponse',
      'CatalogModifierMutationResponse',
      'CatalogMenuItemModifierGroupListResponse',
      'CatalogMenuItemModifierGroupResponse',
      'CatalogMenuItemModifierGroupMutationResponse',
      'CatalogMenuItemAvailabilityListResponse',
      'CatalogMenuItemAvailabilityResponse',
      'CatalogMenuItemAvailabilityMutationResponse',
      'CatalogOperationAckResponse',
    ];

    for (const schemaName of schemaNames) {
      expect(spec.components.schemas[schemaName]).toBeDefined();
    }

    const catalogRefs = new Set<string>();
    for (const path of Object.keys(expectedPaths)) {
      const pathItem = spec.paths[path] as Record<string, unknown>;
      collectRefs(pathItem, catalogRefs);
    }

    for (const ref of catalogRefs) {
      if (!ref.startsWith('#/components/schemas/')) continue;
      const schemaName = ref.split('/').pop() as string;
      expect(spec.components.schemas[schemaName]).toBeDefined();
    }

    expect(spec.paths['/api/v1/menu-item-prices']?.get?.responses?.[200]?.content?.['application/json']?.schema?.$ref).toBe('#/components/schemas/CatalogMenuItemPriceListResponse');
    expect(spec.paths['/api/v1/menu-item-prices']?.get?.parameters).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'menuItemIds', in: 'query' }),
    ]));
    expect(spec.paths['/api/v1/menu-items/{id}/modifier-groups/{modifierGroupId}']?.delete?.responses?.[200]?.content?.['application/json']?.schema?.$ref).toBe('#/components/schemas/CatalogOperationAckResponse');
    expect(spec.paths['/api/v1/menu-items/{id}/availability']?.put?.requestBody?.content?.['application/json']?.schema?.$ref).toBe('#/components/schemas/UpdateMenuItemAvailabilityRequest');
    expect(spec.paths['/api/v1/menu-item-prices/{id}']?.patch?.requestBody?.content?.['application/json']?.schema?.$ref).toBe('#/components/schemas/UpdateMenuItemPriceRequest');
  });
});