export function buildInventoryRecipesOpenApiPaths(apiRoot: string): Record<string, Record<string, unknown>> {
  return {
    [`${apiRoot}/inventory/recipes`]: {
      get: {
        tags: ['Inventory Recipes'],
        summary: 'List outlet-scoped recipe versions',
        parameters: [
          { in: 'query', name: 'page', schema: { type: 'integer', minimum: 1 } },
          { in: 'query', name: 'pageSize', schema: { type: 'integer', minimum: 1, maximum: 100 } },
          { in: 'query', name: 'menuItemId', schema: { type: 'string', format: 'uuid' } },
          { in: 'query', name: 'status', schema: { type: 'string', enum: ['DRAFT', 'ACTIVE', 'ARCHIVED'] } },
          { in: 'query', name: 'search', schema: { type: 'string', maxLength: 120 } },
          { in: 'query', name: 'sortBy', schema: { type: 'string', enum: ['name', 'version', 'status', 'updatedAt'] } },
          { in: 'query', name: 'sortOrder', schema: { type: 'string', enum: ['asc', 'desc'] } },
        ],
        responses: { '200': { description: 'Recipe versions for the authenticated outlet.' } },
      },
      post: {
        tags: ['Inventory Recipes'],
        summary: 'Create a recipe draft',
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/RecipeInput' } } } },
        responses: { '201': { description: 'Recipe draft created.' } },
      },
    },
    [`${apiRoot}/inventory/recipes/{id}`]: {
      get: {
        tags: ['Inventory Recipes'],
        summary: 'Get a recipe version',
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Recipe details.' } },
      },
      put: {
        tags: ['Inventory Recipes'],
        summary: 'Update a draft recipe',
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/RecipeInput' } } } },
        responses: { '200': { description: 'Recipe draft updated.' } },
      },
    },
    [`${apiRoot}/inventory/recipes/{id}/activate`]: {
      post: {
        tags: ['Inventory Recipes'],
        summary: 'Activate a recipe version',
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Recipe activated.' } },
      },
    },
    [`${apiRoot}/inventory/recipes/{id}/archive`]: {
      post: {
        tags: ['Inventory Recipes'],
        summary: 'Archive a recipe version',
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Recipe archived.' } },
      },
    },
    [`${apiRoot}/inventory/recipes/{id}/preview`]: {
      post: {
        tags: ['Inventory Recipes'],
        summary: 'Preview theoretical ingredient consumption without mutating stock',
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', required: ['quantity'], properties: { quantity: { type: 'string', pattern: '^(?:0|[1-9][0-9]{0,11})(?:\\.[0-9]{1,6})?$' } } } } },
        },
        responses: { '200': { description: 'Theoretical consumption only; no stock movement, reservation, or purchase order is created.' } },
      },
    },
  };
}

export function buildInventoryRecipesOpenApiSchemas(): Record<string, unknown> {
  return {
    RecipeInput: {
      type: 'object',
      required: ['menuItemId', 'name', 'yieldQuantity', 'yieldUnitId', 'components'],
      properties: {
        menuItemId: { type: 'string', format: 'uuid' },
        name: { type: 'string', minLength: 1, maxLength: 200 },
        description: { type: 'string', nullable: true, maxLength: 1000 },
        yieldQuantity: { type: 'string', pattern: '^(?:0|[1-9][0-9]{0,11})(?:\\.[0-9]{1,6})?$' },
        yieldUnitId: { type: 'string', format: 'uuid' },
        effectiveFrom: { type: 'string', format: 'date-time', nullable: true },
        effectiveTo: { type: 'string', format: 'date-time', nullable: true },
        components: {
          type: 'array',
          minItems: 1,
          maxItems: 100,
          items: {
            type: 'object',
            required: ['inventoryItemId', 'quantity', 'unitId'],
            properties: {
              inventoryItemId: { type: 'string', format: 'uuid' },
              quantity: { type: 'string', pattern: '^(?:0|[1-9][0-9]{0,11})(?:\\.[0-9]{1,6})?$' },
              unitId: { type: 'string', format: 'uuid' },
              wastePercent: { type: 'string', pattern: '^(?:0|[1-9][0-9]{0,2})(?:\\.[0-9]{1,6})?$' },
              notes: { type: 'string', nullable: true, maxLength: 500 },
            },
          },
        },
      },
    },
  };
}
