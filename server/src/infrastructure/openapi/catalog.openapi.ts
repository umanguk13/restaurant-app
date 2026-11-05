type OpenApiParameter = {
  name: string;
  in: 'path' | 'query';
  required?: boolean;
  schema: Record<string, unknown>;
};

type OpenApiResponse = {
  description: string;
  content?: {
    'application/json'?: {
      schema: Record<string, unknown>;
      example?: Record<string, unknown>;
    };
  };
};

type OpenApiOperation = {
  summary: string;
  description?: string;
  parameters?: OpenApiParameter[];
  requestBody?: {
    required?: boolean;
    content: {
      'application/json': {
        schema: Record<string, unknown>;
        example?: Record<string, unknown>;
      };
    };
  };
  responses: Record<string, OpenApiResponse>;
};

type OpenApiPaths = Record<string, Record<string, OpenApiOperation>>;

const catalogStatusEnum = ['DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED'];
const itemTypeEnum = ['FOOD', 'BEVERAGE', 'COMBO', 'ADDON', 'OTHER'];
const selectionTypeEnum = ['SINGLE', 'MULTIPLE'];

function uuidPathParam(name: string): OpenApiParameter {
  return { name, in: 'path', required: true, schema: { type: 'string', format: 'uuid' } };
}

function queryParam(name: string, schema: Record<string, unknown>): OpenApiParameter {
  return { name, in: 'query', required: false, schema };
}

function errorResponse(description: string): OpenApiResponse {
  return {
    description,
    content: {
      'application/json': {
        schema: { $ref: '#/components/schemas/ApiError' },
      },
    },
  };
}

function singleResponse(schemaName: string, description: string, example?: Record<string, unknown>): OpenApiResponse {
  return {
    description,
    content: {
      'application/json': {
        schema: { $ref: `#/components/schemas/${schemaName}` },
        ...(example ? { example } : {}),
      },
    },
  };
}

function listResponse(schemaName: string, description: string): OpenApiResponse {
  return {
    description,
    content: {
      'application/json': {
        schema: { $ref: `#/components/schemas/${schemaName}` },
      },
    },
  };
}

function mutationResponse(schemaName: string, description: string): OpenApiResponse {
  return {
    description,
    content: {
      'application/json': {
        schema: { $ref: `#/components/schemas/${schemaName}` },
      },
    },
  };
}

function listParams(sortByValues: string[], extra: OpenApiParameter[] = []): OpenApiParameter[] {
  return [
    queryParam('page', { type: 'integer', minimum: 1 }),
    queryParam('pageSize', { type: 'integer', minimum: 1, maximum: 100 }),
    queryParam('sortBy', { type: 'string', enum: sortByValues }),
    queryParam('sortOrder', { type: 'string', enum: ['asc', 'desc'] }),
    ...extra,
  ];
}

function errorMap(includeConflict = false, includeNotFound = true): Record<string, OpenApiResponse> {
  return {
    400: errorResponse('Validation error'),
    401: errorResponse('Unauthorized'),
    403: errorResponse('Forbidden'),
    ...(includeNotFound ? { 404: errorResponse('Not found') } : {}),
    ...(includeConflict ? { 409: errorResponse('Conflict') } : {}),
    500: errorResponse('Server error'),
  };
}

function singleEnvelopeSchema(schemaName: string): Record<string, unknown> {
  return {
    type: 'object',
    properties: {
      data: { $ref: `#/components/schemas/${schemaName}` },
    },
  };
}

function mutationEnvelopeSchema(schemaName: string): Record<string, unknown> {
  return {
    type: 'object',
    properties: {
      data: { $ref: `#/components/schemas/${schemaName}` },
      message: { type: 'string' },
    },
  };
}

function listEnvelopeSchema(schemaName: string): Record<string, unknown> {
  return {
    type: 'object',
    properties: {
      data: {
        type: 'array',
        items: { $ref: `#/components/schemas/${schemaName}` },
      },
      pagination: { $ref: '#/components/schemas/Pagination' },
    },
  };
}

function responseExamples() {
  return {
    menu: { name: 'Main Restaurant Menu', code: 'MAIN', status: 'ACTIVE', isDefault: true },
    item: { name: 'Margherita Pizza', sku: 'PIZZA-MARG-001' },
    category: { name: 'Pizzas', code: 'PIZZAS', displayOrder: 1 },
    price: { price: '12.50', currency: 'USD', isDefault: true },
  };
}

export function buildCatalogOpenApiPaths(apiRoot: string): OpenApiPaths {
  const examples = responseExamples();

  return {
    [`${apiRoot}/menus`]: {
      get: {
        summary: 'List menus',
        parameters: listParams(['createdAt', 'updatedAt', 'name', 'code', 'status', 'displayOrder'], [
          queryParam('restaurantId', { type: 'string', format: 'uuid' }),
          queryParam('status', { type: 'string', enum: catalogStatusEnum }),
          queryParam('search', { type: 'string' }),
        ]),
        responses: {
          200: listResponse('CatalogMenuListResponse', 'Menu list'),
          ...errorMap(false, false),
        },
      },
      post: {
        summary: 'Create menu',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateMenuRequest' },
              example: { name: examples.menu.name, code: examples.menu.code, status: examples.menu.status, isDefault: examples.menu.isDefault },
            },
          },
        },
        responses: {
          201: mutationResponse('CatalogMenuMutationResponse', 'Menu created'),
          ...errorMap(true),
        },
      },
    },
    [`${apiRoot}/menus/{id}`]: {
      get: {
        summary: 'Get menu',
        parameters: [uuidPathParam('id')],
        responses: {
          200: singleResponse('CatalogMenuResponse', 'Menu'),
          ...errorMap(false),
        },
      },
      patch: {
        summary: 'Update menu',
        parameters: [uuidPathParam('id')],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/UpdateMenuRequest' },
            },
          },
        },
        responses: {
          200: mutationResponse('CatalogMenuMutationResponse', 'Menu updated'),
          ...errorMap(true),
        },
      },
    },
    [`${apiRoot}/menu-categories`]: {
      get: {
        summary: 'List menu categories',
        parameters: listParams(['createdAt', 'updatedAt', 'name', 'code', 'status', 'displayOrder'], [
          queryParam('menuId', { type: 'string', format: 'uuid' }),
          queryParam('restaurantId', { type: 'string', format: 'uuid' }),
          queryParam('status', { type: 'string', enum: catalogStatusEnum }),
        ]),
        responses: {
          200: listResponse('CatalogMenuCategoryListResponse', 'Menu category list'),
          ...errorMap(false, false),
        },
      },
      post: {
        summary: 'Create menu category',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateMenuCategoryRequest' },
              example: { menuId: '550e8400-e29b-41d4-a716-446655440000', name: examples.category.name, code: examples.category.code, displayOrder: 1 },
            },
          },
        },
        responses: {
          201: mutationResponse('CatalogMenuCategoryMutationResponse', 'Menu category created'),
          ...errorMap(true),
        },
      },
    },
    [`${apiRoot}/menu-categories/{id}`]: {
      get: {
        summary: 'Get menu category',
        parameters: [uuidPathParam('id')],
        responses: {
          200: singleResponse('CatalogMenuCategoryResponse', 'Menu category'),
          ...errorMap(false),
        },
      },
      patch: {
        summary: 'Update menu category',
        parameters: [uuidPathParam('id')],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/UpdateMenuCategoryRequest' },
            },
          },
        },
        responses: {
          200: mutationResponse('CatalogMenuCategoryMutationResponse', 'Menu category updated'),
          ...errorMap(true),
        },
      },
    },
    [`${apiRoot}/menu-items`]: {
      get: {
        summary: 'List menu items',
        parameters: listParams(['createdAt', 'updatedAt', 'name', 'sku', 'status', 'displayOrder'], [
          queryParam('restaurantId', { type: 'string', format: 'uuid' }),
          queryParam('menuId', { type: 'string', format: 'uuid' }),
          queryParam('categoryId', { type: 'string', format: 'uuid' }),
          queryParam('status', { type: 'string', enum: catalogStatusEnum }),
          queryParam('itemType', { type: 'string', enum: itemTypeEnum }),
          queryParam('isAvailable', { type: 'boolean' }),
          queryParam('search', { type: 'string' }),
        ]),
        responses: {
          200: listResponse('CatalogMenuItemListResponse', 'Menu item list'),
          ...errorMap(false, false),
        },
      },
      post: {
        summary: 'Create menu item',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateMenuItemRequest' },
              example: { restaurantId: '550e8400-e29b-41d4-a716-446655440000', menuId: '550e8400-e29b-41d4-a716-446655440001', categoryId: '550e8400-e29b-41d4-a716-446655440002', sku: examples.item.sku, name: examples.item.name, itemType: 'FOOD' },
            },
          },
        },
        responses: {
          201: mutationResponse('CatalogMenuItemMutationResponse', 'Menu item created'),
          ...errorMap(true),
        },
      },
    },
    [`${apiRoot}/menu-items/{id}`]: {
      get: {
        summary: 'Get menu item',
        parameters: [uuidPathParam('id')],
        responses: {
          200: singleResponse('CatalogMenuItemResponse', 'Menu item'),
          ...errorMap(false),
        },
      },
      patch: {
        summary: 'Update menu item',
        parameters: [uuidPathParam('id')],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/UpdateMenuItemRequest' },
            },
          },
        },
        responses: {
          200: mutationResponse('CatalogMenuItemMutationResponse', 'Menu item updated'),
          ...errorMap(true),
        },
      },
    },
    [`${apiRoot}/menu-items/{id}/modifier-groups`]: {
      get: {
        summary: 'List attached modifier groups',
        parameters: [uuidPathParam('id')],
        responses: {
          200: listResponse('CatalogMenuItemModifierGroupListResponse', 'Modifier group assignments'),
          ...errorMap(false, false),
        },
      },
      post: {
        summary: 'Attach modifier group',
        parameters: [uuidPathParam('id')],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateMenuItemModifierGroupRequest' },
            },
          },
        },
        responses: {
          201: mutationResponse('CatalogMenuItemModifierGroupMutationResponse', 'Modifier group attached'),
          ...errorMap(true),
        },
      },
    },
    [`${apiRoot}/menu-items/{id}/modifier-groups/{modifierGroupId}`]: {
      delete: {
        summary: 'Detach modifier group',
        parameters: [uuidPathParam('id'), uuidPathParam('modifierGroupId')],
        responses: {
          200: singleResponse('CatalogOperationAckResponse', 'Modifier group detached'),
          ...errorMap(false, false),
        },
      },
    },
    [`${apiRoot}/menu-items/{id}/availability`]: {
      get: {
        summary: 'List menu item availability',
        parameters: [uuidPathParam('id'), queryParam('outletId', { type: 'string', format: 'uuid' }), ...listParams(['createdAt', 'updatedAt', 'availableFrom', 'availableTo'])],
        responses: {
          200: listResponse('CatalogMenuItemAvailabilityListResponse', 'Availability list'),
          ...errorMap(false, false),
        },
      },
      put: {
        summary: 'Upsert menu item availability',
        parameters: [uuidPathParam('id')],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/UpdateMenuItemAvailabilityRequest' },
            },
          },
        },
        responses: {
          200: mutationResponse('CatalogMenuItemAvailabilityMutationResponse', 'Availability updated'),
          ...errorMap(false),
        },
      },
    },
    [`${apiRoot}/menu-item-prices`]: {
      get: {
        summary: 'List menu item prices',
        parameters: listParams(['createdAt', 'updatedAt', 'price', 'effectiveFrom', 'effectiveTo', 'status'], [
          queryParam('menuItemId', { type: 'string', format: 'uuid' }),
          queryParam('menuItemIds', { type: 'string', description: 'Comma-separated menu item UUIDs (maximum 100).' }),
          queryParam('outletId', { type: 'string', format: 'uuid' }),
          queryParam('status', { type: 'string', enum: catalogStatusEnum }),
        ]),
        responses: {
          200: listResponse('CatalogMenuItemPriceListResponse', 'Price list'),
          ...errorMap(false, false),
        },
      },
      post: {
        summary: 'Create menu item price',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateMenuItemPriceRequest' },
              example: { menuItemId: '550e8400-e29b-41d4-a716-446655440000', price: examples.price.price, currency: 'USD', isDefault: true },
            },
          },
        },
        responses: {
          201: mutationResponse('CatalogMenuItemPriceMutationResponse', 'Price created'),
          ...errorMap(true),
        },
      },
    },
    [`${apiRoot}/menu-item-prices/{id}`]: {
      patch: {
        summary: 'Update menu item price',
        parameters: [uuidPathParam('id')],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/UpdateMenuItemPriceRequest' },
            },
          },
        },
        responses: {
          200: mutationResponse('CatalogMenuItemPriceMutationResponse', 'Price updated'),
          ...errorMap(true),
        },
      },
    },
    [`${apiRoot}/tax-categories`]: {
      get: {
        summary: 'List tax categories',
        parameters: listParams(['createdAt', 'updatedAt', 'name', 'code', 'rate', 'status'], [
          queryParam('restaurantId', { type: 'string', format: 'uuid' }),
          queryParam('status', { type: 'string', enum: catalogStatusEnum }),
        ]),
        responses: {
          200: listResponse('CatalogTaxCategoryListResponse', 'Tax category list'),
          ...errorMap(false, false),
        },
      },
      post: {
        summary: 'Create tax category',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateTaxCategoryRequest' },
            },
          },
        },
        responses: {
          201: mutationResponse('CatalogTaxCategoryMutationResponse', 'Tax category created'),
          ...errorMap(true),
        },
      },
    },
    [`${apiRoot}/tax-categories/{id}`]: {
      patch: {
        summary: 'Update tax category',
        parameters: [uuidPathParam('id')],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/UpdateTaxCategoryRequest' },
            },
          },
        },
        responses: {
          200: mutationResponse('CatalogTaxCategoryMutationResponse', 'Tax category updated'),
          ...errorMap(true),
        },
      },
      get: {
        summary: 'Get tax category',
        parameters: [uuidPathParam('id')],
        responses: {
          200: singleResponse('CatalogTaxCategoryResponse', 'Tax category'),
          ...errorMap(false),
        },
      },
    },
    [`${apiRoot}/modifier-groups`]: {
      get: {
        summary: 'List modifier groups',
        parameters: listParams(['createdAt', 'updatedAt', 'name', 'code', 'displayOrder', 'status'], [
          queryParam('restaurantId', { type: 'string', format: 'uuid' }),
          queryParam('status', { type: 'string', enum: catalogStatusEnum }),
        ]),
        responses: {
          200: listResponse('CatalogModifierGroupListResponse', 'Modifier group list'),
          ...errorMap(false, false),
        },
      },
      post: {
        summary: 'Create modifier group',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateModifierGroupRequest' },
            },
          },
        },
        responses: {
          201: mutationResponse('CatalogModifierGroupMutationResponse', 'Modifier group created'),
          ...errorMap(true),
        },
      },
    },
    [`${apiRoot}/modifier-groups/{id}`]: {
      patch: {
        summary: 'Update modifier group',
        parameters: [uuidPathParam('id')],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/UpdateModifierGroupRequest' },
            },
          },
        },
        responses: {
          200: mutationResponse('CatalogModifierGroupMutationResponse', 'Modifier group updated'),
          ...errorMap(true),
        },
      },
      get: {
        summary: 'Get modifier group',
        parameters: [uuidPathParam('id')],
        responses: {
          200: singleResponse('CatalogModifierGroupResponse', 'Modifier group'),
          ...errorMap(false),
        },
      },
    },
    [`${apiRoot}/modifiers`]: {
      get: {
        summary: 'List modifiers',
        parameters: listParams(['createdAt', 'updatedAt', 'name', 'code', 'displayOrder', 'status'], [
          queryParam('modifierGroupId', { type: 'string', format: 'uuid' }),
          queryParam('status', { type: 'string', enum: catalogStatusEnum }),
        ]),
        responses: {
          200: listResponse('CatalogModifierListResponse', 'Modifier list'),
          ...errorMap(false, false),
        },
      },
      post: {
        summary: 'Create modifier',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateModifierRequest' },
            },
          },
        },
        responses: {
          201: mutationResponse('CatalogModifierMutationResponse', 'Modifier created'),
          ...errorMap(true),
        },
      },
    },
    [`${apiRoot}/modifiers/{id}`]: {
      patch: {
        summary: 'Update modifier',
        parameters: [uuidPathParam('id')],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/UpdateModifierRequest' },
            },
          },
        },
        responses: {
          200: mutationResponse('CatalogModifierMutationResponse', 'Modifier updated'),
          ...errorMap(true),
        },
      },
      get: {
        summary: 'Get modifier',
        parameters: [uuidPathParam('id')],
        responses: {
          200: singleResponse('CatalogModifierResponse', 'Modifier'),
          ...errorMap(false),
        },
      },
    },
  };
}

function baseEntityProperties(includeRestaurantId = false) {
  return {
    id: { type: 'string', format: 'uuid' },
    ...(includeRestaurantId ? { restaurantId: { type: 'string', format: 'uuid' } } : {}),
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
    deletedAt: { type: 'string', format: 'date-time', nullable: true },
  };
}

export function buildCatalogOpenApiSchemas() {
  return {
    CatalogMenu: {
      type: 'object',
      properties: {
        ...baseEntityProperties(true),
        name: { type: 'string' },
        code: { type: 'string' },
        description: { type: 'string', nullable: true },
        status: { type: 'string', enum: catalogStatusEnum },
        isDefault: { type: 'boolean' },
        displayOrder: { type: 'integer' },
        validFrom: { type: 'string', format: 'date-time', nullable: true },
        validTo: { type: 'string', format: 'date-time', nullable: true },
      },
    },
    CatalogMenuCategory: {
      type: 'object',
      properties: {
        ...baseEntityProperties(true),
        menuId: { type: 'string', format: 'uuid' },
        parentCategoryId: { type: 'string', format: 'uuid', nullable: true },
        name: { type: 'string' },
        code: { type: 'string' },
        description: { type: 'string', nullable: true },
        imageUrl: { type: 'string', nullable: true },
        displayOrder: { type: 'integer' },
        status: { type: 'string', enum: catalogStatusEnum },
      },
    },
    CatalogMenuItem: {
      type: 'object',
      properties: {
        ...baseEntityProperties(true),
        menuId: { type: 'string', format: 'uuid' },
        categoryId: { type: 'string', format: 'uuid' },
        sku: { type: 'string' },
        name: { type: 'string' },
        shortName: { type: 'string', nullable: true },
        description: { type: 'string', nullable: true },
        imageUrl: { type: 'string', nullable: true },
        status: { type: 'string', enum: catalogStatusEnum },
        itemType: { type: 'string', enum: itemTypeEnum },
        isVegetarian: { type: 'boolean' },
        isVegan: { type: 'boolean' },
        isAvailable: { type: 'boolean' },
        displayOrder: { type: 'integer' },
        preparationTimeMinutes: { type: 'integer', nullable: true },
        calorieInfo: { type: 'string', nullable: true },
        taxCategoryId: { type: 'string', format: 'uuid', nullable: true },
      },
    },
    CatalogMenuItemPrice: {
      type: 'object',
      properties: {
        ...baseEntityProperties(false),
        menuItemId: { type: 'string', format: 'uuid' },
        outletId: { type: 'string', format: 'uuid', nullable: true },
        price: { type: 'string', pattern: '^\\d+(?:\\.\\d{1,2})?$' },
        compareAtPrice: { type: 'string', pattern: '^\\d+(?:\\.\\d{1,2})?$', nullable: true },
        currency: { type: 'string', minLength: 3, maxLength: 3 },
        effectiveFrom: { type: 'string', format: 'date-time', nullable: true },
        effectiveTo: { type: 'string', format: 'date-time', nullable: true },
        isDefault: { type: 'boolean' },
        status: { type: 'string', enum: catalogStatusEnum },
      },
    },
    CatalogTaxCategory: {
      type: 'object',
      properties: {
        ...baseEntityProperties(true),
        name: { type: 'string' },
        code: { type: 'string' },
        description: { type: 'string', nullable: true },
        rate: { type: 'string', pattern: '^\\d+(?:\\.\\d{1,4})?$' },
        isInclusive: { type: 'boolean' },
        status: { type: 'string', enum: catalogStatusEnum },
      },
    },
    CatalogModifierGroup: {
      type: 'object',
      properties: {
        ...baseEntityProperties(true),
        name: { type: 'string' },
        code: { type: 'string' },
        description: { type: 'string', nullable: true },
        selectionType: { type: 'string', enum: selectionTypeEnum },
        minSelections: { type: 'integer' },
        maxSelections: { type: 'integer' },
        isRequired: { type: 'boolean' },
        displayOrder: { type: 'integer' },
        status: { type: 'string', enum: catalogStatusEnum },
      },
    },
    CatalogModifier: {
      type: 'object',
      properties: {
        ...baseEntityProperties(false),
        modifierGroupId: { type: 'string', format: 'uuid' },
        name: { type: 'string' },
        code: { type: 'string' },
        description: { type: 'string', nullable: true },
        priceAdjustment: { type: 'string', pattern: '^[-+]?\\d+(?:\\.\\d{1,2})?$' },
        displayOrder: { type: 'integer' },
        status: { type: 'string', enum: catalogStatusEnum },
      },
    },
    CatalogMenuItemModifierGroup: {
      type: 'object',
      properties: {
        menuItemId: { type: 'string', format: 'uuid' },
        modifierGroupId: { type: 'string', format: 'uuid' },
        displayOrder: { type: 'integer' },
      },
    },
    CatalogMenuItemAvailability: {
      type: 'object',
      properties: {
        ...baseEntityProperties(false),
        menuItemId: { type: 'string', format: 'uuid' },
        outletId: { type: 'string', format: 'uuid', nullable: true },
        isAvailable: { type: 'boolean' },
        reason: { type: 'string', nullable: true },
        availableFrom: { type: 'string', format: 'date-time', nullable: true },
        availableTo: { type: 'string', format: 'date-time', nullable: true },
      },
    },
    CreateMenuRequest: {
      type: 'object',
      required: ['restaurantId', 'name', 'code'],
      properties: {
        restaurantId: { type: 'string', format: 'uuid' },
        name: { type: 'string' },
        code: { type: 'string' },
        description: { type: 'string', nullable: true },
        status: { type: 'string', enum: catalogStatusEnum },
        isDefault: { type: 'boolean' },
        displayOrder: { type: 'integer' },
        validFrom: { type: 'string', format: 'date-time', nullable: true },
        validTo: { type: 'string', format: 'date-time', nullable: true },
      },
    },
    UpdateMenuRequest: {
      type: 'object',
      minProperties: 1,
      properties: {
        name: { type: 'string' },
        code: { type: 'string' },
        description: { type: 'string', nullable: true },
        status: { type: 'string', enum: catalogStatusEnum },
        isDefault: { type: 'boolean' },
        displayOrder: { type: 'integer' },
        validFrom: { type: 'string', format: 'date-time', nullable: true },
        validTo: { type: 'string', format: 'date-time', nullable: true },
      },
    },
    CreateMenuCategoryRequest: {
      type: 'object',
      required: ['menuId', 'name', 'code'],
      properties: {
        menuId: { type: 'string', format: 'uuid' },
        parentCategoryId: { type: 'string', format: 'uuid', nullable: true },
        name: { type: 'string' },
        code: { type: 'string' },
        description: { type: 'string', nullable: true },
        imageUrl: { type: 'string', nullable: true },
        displayOrder: { type: 'integer' },
        status: { type: 'string', enum: catalogStatusEnum },
      },
    },
    UpdateMenuCategoryRequest: {
      type: 'object',
      minProperties: 1,
      properties: {
        parentCategoryId: { type: 'string', format: 'uuid', nullable: true },
        name: { type: 'string' },
        code: { type: 'string' },
        description: { type: 'string', nullable: true },
        imageUrl: { type: 'string', nullable: true },
        displayOrder: { type: 'integer' },
        status: { type: 'string', enum: catalogStatusEnum },
      },
    },
    CreateMenuItemRequest: {
      type: 'object',
      required: ['restaurantId', 'menuId', 'categoryId', 'sku', 'name', 'itemType'],
      properties: {
        restaurantId: { type: 'string', format: 'uuid' },
        menuId: { type: 'string', format: 'uuid' },
        categoryId: { type: 'string', format: 'uuid' },
        sku: { type: 'string' },
        name: { type: 'string' },
        shortName: { type: 'string', nullable: true },
        description: { type: 'string', nullable: true },
        imageUrl: { type: 'string', nullable: true },
        status: { type: 'string', enum: catalogStatusEnum },
        itemType: { type: 'string', enum: itemTypeEnum },
        isVegetarian: { type: 'boolean' },
        isVegan: { type: 'boolean' },
        isAvailable: { type: 'boolean' },
        displayOrder: { type: 'integer' },
        preparationTimeMinutes: { type: 'integer', nullable: true },
        calorieInfo: { type: 'string', nullable: true },
        taxCategoryId: { type: 'string', format: 'uuid', nullable: true },
      },
    },
    UpdateMenuItemRequest: {
      type: 'object',
      minProperties: 1,
      properties: {
        menuId: { type: 'string', format: 'uuid' },
        categoryId: { type: 'string', format: 'uuid' },
        sku: { type: 'string' },
        name: { type: 'string' },
        shortName: { type: 'string', nullable: true },
        description: { type: 'string', nullable: true },
        imageUrl: { type: 'string', nullable: true },
        status: { type: 'string', enum: catalogStatusEnum },
        itemType: { type: 'string', enum: itemTypeEnum },
        isVegetarian: { type: 'boolean' },
        isVegan: { type: 'boolean' },
        isAvailable: { type: 'boolean' },
        displayOrder: { type: 'integer' },
        preparationTimeMinutes: { type: 'integer', nullable: true },
        calorieInfo: { type: 'string', nullable: true },
        taxCategoryId: { type: 'string', format: 'uuid', nullable: true },
      },
    },
    CreateMenuItemPriceRequest: {
      type: 'object',
      required: ['menuItemId', 'price', 'currency'],
      properties: {
        menuItemId: { type: 'string', format: 'uuid' },
        outletId: { type: 'string', format: 'uuid', nullable: true },
        price: { type: 'string', pattern: '^\\d+(?:\\.\\d{1,2})?$' },
        compareAtPrice: { type: 'string', pattern: '^\\d+(?:\\.\\d{1,2})?$', nullable: true },
        currency: { type: 'string', minLength: 3, maxLength: 3 },
        effectiveFrom: { type: 'string', format: 'date-time', nullable: true },
        effectiveTo: { type: 'string', format: 'date-time', nullable: true },
        isDefault: { type: 'boolean' },
        status: { type: 'string', enum: catalogStatusEnum },
      },
    },
    UpdateMenuItemPriceRequest: {
      type: 'object',
      minProperties: 1,
      properties: {
        outletId: { type: 'string', format: 'uuid', nullable: true },
        price: { type: 'string', pattern: '^\\d+(?:\\.\\d{1,2})?$' },
        compareAtPrice: { type: 'string', pattern: '^\\d+(?:\\.\\d{1,2})?$', nullable: true },
        currency: { type: 'string', minLength: 3, maxLength: 3 },
        effectiveFrom: { type: 'string', format: 'date-time', nullable: true },
        effectiveTo: { type: 'string', format: 'date-time', nullable: true },
        isDefault: { type: 'boolean' },
        status: { type: 'string', enum: catalogStatusEnum },
      },
    },
    CreateTaxCategoryRequest: {
      type: 'object',
      required: ['restaurantId', 'name', 'code', 'rate'],
      properties: {
        restaurantId: { type: 'string', format: 'uuid' },
        name: { type: 'string' },
        code: { type: 'string' },
        description: { type: 'string', nullable: true },
        rate: { type: 'string', pattern: '^\\d+(?:\\.\\d{1,4})?$' },
        isInclusive: { type: 'boolean' },
        status: { type: 'string', enum: catalogStatusEnum },
      },
    },
    UpdateTaxCategoryRequest: {
      type: 'object',
      minProperties: 1,
      properties: {
        name: { type: 'string' },
        code: { type: 'string' },
        description: { type: 'string', nullable: true },
        rate: { type: 'string', pattern: '^\\d+(?:\\.\\d{1,4})?$' },
        isInclusive: { type: 'boolean' },
        status: { type: 'string', enum: catalogStatusEnum },
      },
    },
    CreateModifierGroupRequest: {
      type: 'object',
      required: ['restaurantId', 'name', 'code', 'selectionType'],
      properties: {
        restaurantId: { type: 'string', format: 'uuid' },
        name: { type: 'string' },
        code: { type: 'string' },
        description: { type: 'string', nullable: true },
        selectionType: { type: 'string', enum: selectionTypeEnum },
        minSelections: { type: 'integer' },
        maxSelections: { type: 'integer' },
        isRequired: { type: 'boolean' },
        displayOrder: { type: 'integer' },
        status: { type: 'string', enum: catalogStatusEnum },
      },
    },
    UpdateModifierGroupRequest: {
      type: 'object',
      minProperties: 1,
      properties: {
        name: { type: 'string' },
        code: { type: 'string' },
        description: { type: 'string', nullable: true },
        selectionType: { type: 'string', enum: selectionTypeEnum },
        minSelections: { type: 'integer' },
        maxSelections: { type: 'integer' },
        isRequired: { type: 'boolean' },
        displayOrder: { type: 'integer' },
        status: { type: 'string', enum: catalogStatusEnum },
      },
    },
    CreateModifierRequest: {
      type: 'object',
      required: ['modifierGroupId', 'name', 'code', 'priceAdjustment'],
      properties: {
        modifierGroupId: { type: 'string', format: 'uuid' },
        name: { type: 'string' },
        code: { type: 'string' },
        description: { type: 'string', nullable: true },
        priceAdjustment: { type: 'string', pattern: '^[-+]?\\d+(?:\\.\\d{1,2})?$' },
        displayOrder: { type: 'integer' },
        status: { type: 'string', enum: catalogStatusEnum },
      },
    },
    UpdateModifierRequest: {
      type: 'object',
      minProperties: 1,
      properties: {
        name: { type: 'string' },
        code: { type: 'string' },
        description: { type: 'string', nullable: true },
        priceAdjustment: { type: 'string', pattern: '^[-+]?\\d+(?:\\.\\d{1,2})?$' },
        displayOrder: { type: 'integer' },
        status: { type: 'string', enum: catalogStatusEnum },
      },
    },
    CreateMenuItemModifierGroupRequest: {
      type: 'object',
      required: ['modifierGroupId'],
      properties: {
        modifierGroupId: { type: 'string', format: 'uuid' },
        displayOrder: { type: 'integer' },
      },
    },
    UpdateMenuItemAvailabilityRequest: {
      type: 'object',
      required: ['isAvailable'],
      properties: {
        menuItemId: { type: 'string', format: 'uuid' },
        outletId: { type: 'string', format: 'uuid', nullable: true },
        isAvailable: { type: 'boolean' },
        reason: { type: 'string', nullable: true },
        availableFrom: { type: 'string', format: 'date-time', nullable: true },
        availableTo: { type: 'string', format: 'date-time', nullable: true },
      },
    },
    CatalogMenuListResponse: listEnvelopeSchema('CatalogMenu'),
    CatalogMenuResponse: singleEnvelopeSchema('CatalogMenu'),
    CatalogMenuMutationResponse: mutationEnvelopeSchema('CatalogMenu'),
    CatalogMenuCategoryListResponse: listEnvelopeSchema('CatalogMenuCategory'),
    CatalogMenuCategoryResponse: singleEnvelopeSchema('CatalogMenuCategory'),
    CatalogMenuCategoryMutationResponse: mutationEnvelopeSchema('CatalogMenuCategory'),
    CatalogMenuItemListResponse: listEnvelopeSchema('CatalogMenuItem'),
    CatalogMenuItemResponse: singleEnvelopeSchema('CatalogMenuItem'),
    CatalogMenuItemMutationResponse: mutationEnvelopeSchema('CatalogMenuItem'),
    CatalogMenuItemPriceListResponse: listEnvelopeSchema('CatalogMenuItemPrice'),
    CatalogMenuItemPriceResponse: singleEnvelopeSchema('CatalogMenuItemPrice'),
    CatalogMenuItemPriceMutationResponse: mutationEnvelopeSchema('CatalogMenuItemPrice'),
    CatalogTaxCategoryListResponse: listEnvelopeSchema('CatalogTaxCategory'),
    CatalogTaxCategoryResponse: singleEnvelopeSchema('CatalogTaxCategory'),
    CatalogTaxCategoryMutationResponse: mutationEnvelopeSchema('CatalogTaxCategory'),
    CatalogModifierGroupListResponse: listEnvelopeSchema('CatalogModifierGroup'),
    CatalogModifierGroupResponse: singleEnvelopeSchema('CatalogModifierGroup'),
    CatalogModifierGroupMutationResponse: mutationEnvelopeSchema('CatalogModifierGroup'),
    CatalogModifierListResponse: listEnvelopeSchema('CatalogModifier'),
    CatalogModifierResponse: singleEnvelopeSchema('CatalogModifier'),
    CatalogModifierMutationResponse: mutationEnvelopeSchema('CatalogModifier'),
    CatalogMenuItemModifierGroupListResponse: listEnvelopeSchema('CatalogMenuItemModifierGroup'),
    CatalogMenuItemModifierGroupResponse: singleEnvelopeSchema('CatalogMenuItemModifierGroup'),
    CatalogMenuItemModifierGroupMutationResponse: mutationEnvelopeSchema('CatalogMenuItemModifierGroup'),
    CatalogMenuItemAvailabilityListResponse: listEnvelopeSchema('CatalogMenuItemAvailability'),
    CatalogMenuItemAvailabilityResponse: singleEnvelopeSchema('CatalogMenuItemAvailability'),
    CatalogMenuItemAvailabilityMutationResponse: mutationEnvelopeSchema('CatalogMenuItemAvailability'),
    CatalogOperationAckResponse: {
      type: 'object',
      properties: {
        data: {
          type: 'object',
          properties: {
            ok: { type: 'boolean' },
          },
        },
        message: { type: 'string' },
      },
    },
  };
}