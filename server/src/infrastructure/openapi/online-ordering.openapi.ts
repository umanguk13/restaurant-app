type OpenApiParameter = {
  name: string;
  in: 'path' | 'query' | 'header';
  required?: boolean;
  schema: Record<string, unknown>;
};

type OpenApiResponse = {
  description: string;
  content?: { 'application/json'?: { schema: Record<string, unknown> } };
};

type OpenApiOperation = {
  summary: string;
  security?: Array<Record<string, string[]>>;
  parameters?: OpenApiParameter[];
  requestBody?: {
    required?: boolean;
    content: { 'application/json': { schema: Record<string, unknown> } };
  };
  responses: Record<string, OpenApiResponse>;
};

type OpenApiPaths = Record<string, Record<string, OpenApiOperation>>;

function uuidPathParam(name: string): OpenApiParameter {
  return { name, in: 'path', required: true, schema: { type: 'string', format: 'uuid' } };
}

function idempotencyHeader(): OpenApiParameter {
  return { name: 'Idempotency-Key', in: 'header', required: false, schema: { type: 'string', maxLength: 120 } };
}

function errorResponse(description: string): OpenApiResponse {
  return { description, content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } };
}

function singleResponse(schemaName: string, description: string): OpenApiResponse {
  return { description, content: { 'application/json': { schema: { $ref: `#/components/schemas/${schemaName}` } } } };
}

function listResponse(schemaName: string, description: string): OpenApiResponse {
  return { description, content: { 'application/json': { schema: { $ref: `#/components/schemas/${schemaName}` } } } };
}

function mutationResponse(schemaName: string, description: string): OpenApiResponse {
  return { description, content: { 'application/json': { schema: { $ref: `#/components/schemas/${schemaName}` } } } };
}

function listEnvelopeSchema(schemaName: string): Record<string, unknown> {
  return { type: 'object', properties: { data: { type: 'array', items: { $ref: `#/components/schemas/${schemaName}` } }, pagination: { $ref: '#/components/schemas/Pagination' } } };
}

function singleEnvelopeSchema(schemaName: string): Record<string, unknown> {
  return { type: 'object', properties: { data: { $ref: `#/components/schemas/${schemaName}` } } };
}

function mutationEnvelopeSchema(schemaName: string): Record<string, unknown> {
  return { type: 'object', properties: { data: { $ref: `#/components/schemas/${schemaName}` }, message: { type: 'string' } } };
}

export function buildOnlineOrderingOpenApiPaths(apiRoot: string): OpenApiPaths {
  return {
    [`${apiRoot}/online-ordering/channels`]: {
      get: { summary: 'List online ordering channels', responses: { 200: listResponse('OnlineOrderingChannelListResponse', 'Channels list'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 500: errorResponse('Server error') } },
      post: { summary: 'Create online ordering channel', requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/OnlineOrderingChannelCreateRequest' } } } }, responses: { 201: mutationResponse('OnlineOrderingChannelMutationResponse', 'Channel created'), 400: errorResponse('Validation error'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 500: errorResponse('Server error') } },
    },
    [`${apiRoot}/online-ordering/channels/{id}`]: {
      get: { summary: 'Get online ordering channel', parameters: [uuidPathParam('id')], responses: { 200: singleResponse('OnlineOrderingChannelResponse', 'Channel'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 404: errorResponse('Not found'), 500: errorResponse('Server error') } },
      patch: { summary: 'Update online ordering channel', parameters: [uuidPathParam('id')], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/OnlineOrderingChannelUpdateRequest' } } } }, responses: { 200: mutationResponse('OnlineOrderingChannelMutationResponse', 'Channel updated'), 400: errorResponse('Validation error'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 404: errorResponse('Not found'), 500: errorResponse('Server error') } },
    },
    [`${apiRoot}/online-ordering/tables`]: {
      get: { summary: 'List ordering tables', responses: { 200: listResponse('OrderingTableListResponse', 'Tables list'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 500: errorResponse('Server error') } },
      post: { summary: 'Create ordering table', requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/OrderingTableCreateRequest' } } } }, responses: { 201: mutationResponse('OrderingTableMutationResponse', 'Table created'), 400: errorResponse('Validation error'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 500: errorResponse('Server error') } },
    },
    [`${apiRoot}/online-ordering/tables/{id}`]: {
      get: { summary: 'Get ordering table', parameters: [uuidPathParam('id')], responses: { 200: singleResponse('OrderingTableResponse', 'Table'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 404: errorResponse('Not found'), 500: errorResponse('Server error') } },
      patch: { summary: 'Update ordering table', parameters: [uuidPathParam('id')], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/OrderingTableUpdateRequest' } } } }, responses: { 200: mutationResponse('OrderingTableMutationResponse', 'Table updated'), 400: errorResponse('Validation error'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 404: errorResponse('Not found'), 500: errorResponse('Server error') } },
    },
    [`${apiRoot}/online-ordering/sessions`]: {
      get: { summary: 'List ordering sessions', responses: { 200: listResponse('OrderingSessionListResponse', 'Sessions list'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 500: errorResponse('Server error') } },
      post: { summary: 'Create ordering session', requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/OrderingSessionCreateRequest' } } } }, responses: { 201: mutationResponse('OrderingSessionMutationResponse', 'Session created'), 400: errorResponse('Validation error'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 500: errorResponse('Server error') } },
    },
    [`${apiRoot}/online-ordering/sessions/{id}`]: {
      get: { summary: 'Get ordering session', parameters: [uuidPathParam('id')], responses: { 200: singleResponse('OrderingSessionResponse', 'Session'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 404: errorResponse('Not found'), 500: errorResponse('Server error') } },
    },
    [`${apiRoot}/online-ordering/sessions/{id}/close`]: {
      post: { summary: 'Close ordering session', parameters: [uuidPathParam('id')], responses: { 200: mutationResponse('OrderingSessionMutationResponse', 'Session closed'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 404: errorResponse('Not found'), 500: errorResponse('Server error') } },
    },
    [`${apiRoot}/public/ordering-sessions`]: {
      post: { security: [], summary: 'Create public ordering session', requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/PublicOrderingSessionCreateRequest' } } } }, responses: { 201: mutationResponse('OrderingSessionMutationResponse', 'Session created'), 400: errorResponse('Validation error'), 404: errorResponse('Not found'), 500: errorResponse('Server error') } },
    },
    [`${apiRoot}/public/ordering-sessions/{sessionToken}`]: {
      get: { security: [], summary: 'Get public ordering session', parameters: [{ name: 'sessionToken', in: 'path', required: true, schema: { type: 'string', maxLength: 120 } }], responses: { 200: singleResponse('OnlineOrderingSessionContextResponse', 'Session context'), 404: errorResponse('Not found'), 500: errorResponse('Server error') } },
    },
    [`${apiRoot}/public/ordering-sessions/{sessionToken}/menu`]: {
      get: { security: [], summary: 'Get the Catalog-backed public menu for an ordering session', parameters: [{ name: 'sessionToken', in: 'path', required: true, schema: { type: 'string', maxLength: 120 } }], responses: { 200: singleResponse('PublicMenuResponse', 'Public menu'), 404: errorResponse('Not found'), 500: errorResponse('Server error') } },
    },
    [`${apiRoot}/public/ordering-sessions/{sessionToken}/orders`]: {
      post: { security: [], summary: 'Create order from ordering session', parameters: [{ name: 'sessionToken', in: 'path', required: true, schema: { type: 'string', maxLength: 120 } }, idempotencyHeader()], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/PublicOrderCreateRequest' } } } }, responses: { 201: mutationResponse('OrderMutationResponse', 'Order created'), 400: errorResponse('Validation error'), 404: errorResponse('Not found'), 409: errorResponse('Idempotency conflict'), 500: errorResponse('Server error') } },
    },
  };
}

export function buildOnlineOrderingOpenApiSchemas() {
  return {
    OnlineOrderingChannel: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, restaurantId: { type: 'string', format: 'uuid' }, outletId: { type: 'string', format: 'uuid', nullable: true }, channelType: { type: 'string', enum: ['ONLINE', 'QR'] }, code: { type: 'string' }, name: { type: 'string' }, description: { type: 'string', nullable: true }, status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] }, publicSlug: { type: 'string' }, configuration: { type: 'object', nullable: true }, createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' } } },
    OrderingTable: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, restaurantId: { type: 'string', format: 'uuid' }, outletId: { type: 'string', format: 'uuid', nullable: true }, tableCode: { type: 'string' }, displayName: { type: 'string' }, seatCapacity: { type: 'integer', nullable: true }, status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] }, qrToken: { type: 'string' }, notes: { type: 'string', nullable: true }, createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' } } },
    OrderingSession: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, restaurantId: { type: 'string', format: 'uuid' }, outletId: { type: 'string', format: 'uuid', nullable: true }, channelId: { type: 'string', format: 'uuid' }, tableId: { type: 'string', format: 'uuid', nullable: true }, sessionToken: { type: 'string' }, status: { type: 'string', enum: ['ACTIVE', 'CLOSED', 'EXPIRED'] }, guestName: { type: 'string', nullable: true }, guestPhone: { type: 'string', nullable: true }, partySize: { type: 'integer', nullable: true }, expiresAt: { type: 'string', format: 'date-time', nullable: true }, closedAt: { type: 'string', format: 'date-time', nullable: true }, metadata: { type: 'object', nullable: true }, createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' } } },
    OnlineOrderingSessionContext: { type: 'object', properties: { session: { $ref: '#/components/schemas/OrderingSession' }, channel: { $ref: '#/components/schemas/OnlineOrderingChannel' }, table: { $ref: '#/components/schemas/OrderingTable' } } },
    PublicMenu: { type: 'object', properties: { menu: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, name: { type: 'string' }, code: { type: 'string' }, description: { type: 'string', nullable: true } } }, categories: { type: 'array', items: { type: 'object' } }, items: { type: 'array', items: { type: 'object' } } } },
    OnlineOrderingChannelCreateRequest: { type: 'object', required: ['restaurantId', 'channelType', 'code', 'name'], properties: { restaurantId: { type: 'string', format: 'uuid' }, outletId: { type: 'string', format: 'uuid', nullable: true }, channelType: { type: 'string', enum: ['ONLINE', 'QR'] }, code: { type: 'string' }, name: { type: 'string' }, description: { type: 'string', nullable: true }, status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] }, publicSlug: { type: 'string' }, configuration: { type: 'object', nullable: true } } },
    OnlineOrderingChannelUpdateRequest: { type: 'object', minProperties: 1, properties: { outletId: { type: 'string', format: 'uuid', nullable: true }, channelType: { type: 'string', enum: ['ONLINE', 'QR'] }, code: { type: 'string' }, name: { type: 'string' }, description: { type: 'string', nullable: true }, status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] }, publicSlug: { type: 'string' }, configuration: { type: 'object', nullable: true } } },
    OrderingTableCreateRequest: { type: 'object', required: ['restaurantId', 'tableCode', 'displayName'], properties: { restaurantId: { type: 'string', format: 'uuid' }, outletId: { type: 'string', format: 'uuid', nullable: true }, tableCode: { type: 'string' }, displayName: { type: 'string' }, seatCapacity: { type: 'integer', nullable: true }, status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] }, qrToken: { type: 'string' }, notes: { type: 'string', nullable: true } } },
    OrderingTableUpdateRequest: { type: 'object', minProperties: 1, properties: { outletId: { type: 'string', format: 'uuid', nullable: true }, tableCode: { type: 'string' }, displayName: { type: 'string' }, seatCapacity: { type: 'integer', nullable: true }, status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] }, qrToken: { type: 'string' }, notes: { type: 'string', nullable: true } } },
    OrderingSessionCreateRequest: { type: 'object', required: ['restaurantId', 'channelId'], properties: { restaurantId: { type: 'string', format: 'uuid' }, outletId: { type: 'string', format: 'uuid', nullable: true }, channelId: { type: 'string', format: 'uuid' }, tableId: { type: 'string', format: 'uuid', nullable: true }, sessionToken: { type: 'string' }, status: { type: 'string', enum: ['ACTIVE', 'CLOSED', 'EXPIRED'] }, guestName: { type: 'string', nullable: true }, guestPhone: { type: 'string', nullable: true }, partySize: { type: 'integer', nullable: true }, expiresAt: { type: 'string', format: 'date-time', nullable: true }, metadata: { type: 'object', nullable: true } } },
    PublicOrderingSessionCreateRequest: { type: 'object', required: ['channelSlug'], properties: { channelSlug: { type: 'string' }, tableQrToken: { type: 'string', nullable: true }, guestName: { type: 'string', nullable: true }, guestPhone: { type: 'string', nullable: true }, partySize: { type: 'integer', nullable: true }, metadata: { type: 'object', nullable: true } } },
    PublicOrderCreateRequest: { type: 'object', required: ['items'], properties: { currency: { type: 'string', minLength: 3, maxLength: 3 }, customerId: { type: 'string', format: 'uuid', nullable: true }, notes: { type: 'string', nullable: true }, items: { type: 'array', items: { type: 'object' } }, discounts: { type: 'array', items: { type: 'object' } }, payments: { type: 'array', items: { type: 'object' } } } },
    OnlineOrderingChannelResponse: singleEnvelopeSchema('OnlineOrderingChannel'),
    OnlineOrderingChannelMutationResponse: mutationEnvelopeSchema('OnlineOrderingChannel'),
    OnlineOrderingChannelListResponse: listEnvelopeSchema('OnlineOrderingChannel'),
    OrderingTableResponse: singleEnvelopeSchema('OrderingTable'),
    OrderingTableMutationResponse: mutationEnvelopeSchema('OrderingTable'),
    OrderingTableListResponse: listEnvelopeSchema('OrderingTable'),
    OrderingSessionResponse: singleEnvelopeSchema('OrderingSession'),
    OrderingSessionMutationResponse: mutationEnvelopeSchema('OrderingSession'),
    OrderingSessionListResponse: listEnvelopeSchema('OrderingSession'),
    OnlineOrderingSessionContextResponse: singleEnvelopeSchema('OnlineOrderingSessionContext'),
    PublicMenuResponse: singleEnvelopeSchema('PublicMenu'),
  };
}
