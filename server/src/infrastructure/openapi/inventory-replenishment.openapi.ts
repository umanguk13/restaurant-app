type Schema = Record<string, unknown>;
type Operation = { summary: string; parameters?: unknown[]; requestBody?: unknown; responses: Record<string, { description: string; content?: unknown }> };

function query(name: string, schema: Schema) {
  return { name, in: 'query', required: false, schema };
}

function listResponse(schema: string) {
  return {
    description: 'Outlet-scoped paginated results',
    content: { 'application/json': { schema: { $ref: `#/components/schemas/${schema}` } } },
  };
}

export function buildInventoryReplenishmentOpenApiPaths(apiRoot: string): Record<string, Record<string, Operation>> {
  const filters = [
    query('page', { type: 'integer', minimum: 1 }),
    query('pageSize', { type: 'integer', minimum: 1, maximum: 100 }),
    query('inventoryItemId', { type: 'string', format: 'uuid' }),
    query('categoryId', { type: 'string', format: 'uuid' }),
    query('search', { type: 'string' }),
  ];
  return {
    [`${apiRoot}/inventory/reorder-config`]: {
      get: {
        summary: 'List outlet inventory reorder settings and current available stock',
        parameters: filters,
        responses: { 200: listResponse('InventoryReorderConfigurationListResponse'), 401: { description: 'Unauthorized' }, 403: { description: 'Missing inventory-reorder.READ capability' } },
      },
      put: {
        summary: 'Create or update one outlet inventory reorder setting',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/InventoryReorderConfigurationRequest' } } },
        },
        responses: {
          200: { description: 'Reorder setting saved' },
          400: { description: 'Invalid reorder thresholds' },
          403: { description: 'Missing inventory-reorder.MANAGE capability' },
          404: { description: 'Item or outlet not in authenticated scope' },
        },
      },
    },
    [`${apiRoot}/inventory/stock-alerts`]: {
      get: {
        summary: 'List backend-evaluated outlet stock alerts and replenishment recommendations',
        parameters: [
          ...filters,
          query('status', { type: 'string', enum: ['LOW', 'NORMAL', 'ALL'], default: 'LOW' }),
        ],
        responses: { 200: listResponse('InventoryStockAlertListResponse'), 401: { description: 'Unauthorized' }, 403: { description: 'Missing inventory-reorder.READ capability' } },
      },
    },
  };
}

export function buildInventoryReplenishmentOpenApiSchemas() {
  const configuration = {
    type: 'object',
    properties: {
      id: { type: 'string', format: 'uuid', nullable: true },
      inventoryItemId: { type: 'string', format: 'uuid' },
      itemName: { type: 'string' },
      sku: { type: 'string' },
      categoryId: { type: 'string', format: 'uuid' },
      categoryName: { type: 'string' },
      unit: { type: 'string' },
      outletId: { type: 'string', format: 'uuid' },
      outletName: { type: 'string' },
      availableStock: { type: 'string' },
      onHand: { type: 'string' },
      reserved: { type: 'string' },
      reorderPoint: { type: 'string', nullable: true },
      reorderQuantity: { type: 'string', nullable: true },
      maximumStockLevel: { type: 'string', nullable: true },
      enabled: { type: 'boolean' },
      lastUpdatedAt: { type: 'string', format: 'date-time' },
    },
    required: ['inventoryItemId', 'itemName', 'sku', 'categoryId', 'categoryName', 'unit', 'outletId', 'outletName', 'availableStock', 'onHand', 'reserved', 'enabled', 'lastUpdatedAt'],
  };
  return {
    InventoryReorderConfiguration: configuration,
    InventoryReorderConfigurationRequest: {
      type: 'object',
      properties: {
        inventoryItemId: { type: 'string', format: 'uuid' },
        reorderPoint: { type: 'string', pattern: '^(?:0|[1-9]\\\\d{0,11})(?:\\\\.\\\\d{1,6})?$' },
        reorderQuantity: { type: 'string', pattern: '^(?:0|[1-9]\\\\d{0,11})(?:\\\\.\\\\d{1,6})?$' },
        maximumStockLevel: { type: 'string', nullable: true },
        enabled: { type: 'boolean' },
      },
      required: ['inventoryItemId', 'reorderPoint', 'reorderQuantity', 'enabled'],
      additionalProperties: false,
    },
    InventoryStockAlert: {
      type: 'object',
      allOf: [
        { $ref: '#/components/schemas/InventoryReorderConfiguration' },
        {
          type: 'object',
          properties: {
            status: { type: 'string', enum: ['LOW', 'NORMAL'] },
            recommendedReplenishmentQuantity: { type: 'string', nullable: true },
          },
          required: ['status', 'recommendedReplenishmentQuantity'],
        },
      ],
    },
    InventoryReorderConfigurationListResponse: {
      type: 'object',
      properties: {
        data: { type: 'array', items: { $ref: '#/components/schemas/InventoryReorderConfiguration' } },
        pagination: { $ref: '#/components/schemas/Pagination' },
      },
    },
    InventoryStockAlertListResponse: {
      type: 'object',
      properties: {
        data: { type: 'array', items: { $ref: '#/components/schemas/InventoryStockAlert' } },
        pagination: { $ref: '#/components/schemas/Pagination' },
      },
    },
  };
}
