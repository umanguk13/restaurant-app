export function buildInventoryConsumptionsOpenApiPaths(apiRoot: string) {
  return {
    [`${apiRoot}/inventory/consumptions`]: {
      get: {
        summary: 'List completed-order inventory consumption history',
        description: 'Requires inventory-movements.READ at the selected outlet. Results are restricted to that outlet and are immutable snapshots.',
        parameters: [
          { name: 'page', in: 'query', required: false, schema: { type: 'integer', minimum: 1 } },
          { name: 'pageSize', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 100 } },
        ],
        responses: {
          200: { description: 'Order-linked inventory consumption history', content: { 'application/json': { schema: { $ref: '#/components/schemas/InventoryConsumptionListResponse' } } } },
          401: { description: 'Unauthorized' },
          403: { description: 'Forbidden' },
        },
      },
    },
  };
}

export function buildInventoryConsumptionsOpenApiSchemas() {
  return {
    InventoryConsumptionLine: {
      type: 'object',
      properties: {
        id: { type: 'string', format: 'uuid' },
        orderItemId: { type: 'string', format: 'uuid' },
        menuItemName: { type: 'string' },
        recipeName: { type: 'string' },
        recipeVersion: { type: 'integer' },
        inventoryItemName: { type: 'string' },
        sku: { type: 'string' },
        consumedQuantity: { type: 'string' },
        consumedUnitCode: { type: 'string' },
      },
    },
    InventoryConsumptionReversalLine: {
      type: 'object',
      properties: {
        id: { type: 'string', format: 'uuid' },
        consumptionLineId: { type: 'string', format: 'uuid' },
        inventoryItemId: { type: 'string', format: 'uuid' },
        reversedQuantity: { type: 'string' },
        unitCode: { type: 'string' },
      },
    },
    InventoryConsumptionReversal: {
      type: 'object',
      properties: {
        id: { type: 'string', format: 'uuid' },
        status: { type: 'string', enum: ['REVERSED'] },
        createdAt: { type: 'string', format: 'date-time' },
        createdBy: { type: 'string', format: 'uuid', nullable: true },
        lines: { type: 'array', items: { $ref: '#/components/schemas/InventoryConsumptionReversalLine' } },
      },
    },
    InventoryConsumption: {
      type: 'object',
      properties: {
        id: { type: 'string', format: 'uuid' },
        orderId: { type: 'string', format: 'uuid' },
        status: { type: 'string', enum: ['COMPLETED'] },
        createdAt: { type: 'string', format: 'date-time' },
        lines: { type: 'array', items: { $ref: '#/components/schemas/InventoryConsumptionLine' } },
        reversal: { allOf: [{ $ref: '#/components/schemas/InventoryConsumptionReversal' }], nullable: true },
      },
    },
    InventoryConsumptionListResponse: {
      type: 'object',
      properties: {
        data: { type: 'array', items: { $ref: '#/components/schemas/InventoryConsumption' } },
        pagination: { $ref: '#/components/schemas/Pagination' },
      },
    },
  };
}
