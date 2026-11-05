type OpenApiParameter = {
  name: string;
  in: 'path' | 'query' | 'header';
  required?: boolean;
  schema: Record<string, unknown>;
};

type OpenApiResponse = {
  description: string;
  content?: { 'application/json'?: { schema: Record<string, unknown>; example?: Record<string, unknown> } };
};

type OpenApiOperation = {
  summary: string;
  description?: string;
  parameters?: OpenApiParameter[];
  requestBody?: {
    required?: boolean;
    content: { 'application/json': { schema: Record<string, unknown>; example?: Record<string, unknown> } };
  };
  responses: Record<string, OpenApiResponse>;
};

type OpenApiPaths = Record<string, Record<string, OpenApiOperation>>;

function uuidPathParam(name: string): OpenApiParameter {
  return { name, in: 'path', required: true, schema: { type: 'string', format: 'uuid' } };
}

function queryParam(name: string, schema: Record<string, unknown>): OpenApiParameter {
  return { name, in: 'query', required: false, schema };
}

function headerParam(name: string, required: boolean): OpenApiParameter {
  return { name, in: 'header', required, schema: { type: 'string' } };
}

function orderContextParameters(): OpenApiParameter[] {
  return [
    headerParam('X-Organization-Id', true),
    headerParam('X-Workspace-Id', true),
    headerParam('X-Restaurant-Id', true),
    headerParam('X-Outlet-Id', false),
  ];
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

export function buildOrdersOpenApiPaths(apiRoot: string): OpenApiPaths {
  return {
    [`${apiRoot}/orders`]: {
      get: {
        summary: 'List orders',
        description: 'Requires orders.READ at the selected restaurant or outlet. The selected context headers constrain the list; server authorization remains authoritative.',
        parameters: [
          ...orderContextParameters(),
          queryParam('page', { type: 'integer', minimum: 1 }),
          queryParam('pageSize', { type: 'integer', minimum: 1, maximum: 100 }),
          queryParam('sortBy', { type: 'string', enum: ['createdAt', 'updatedAt', 'orderNumber', 'status', 'orderType', 'source'] }),
          queryParam('sortOrder', { type: 'string', enum: ['asc', 'desc'] }),
          queryParam('restaurantId', { type: 'string', format: 'uuid' }),
          queryParam('outletId', { type: 'string', format: 'uuid' }),
          queryParam('status', { type: 'string', enum: ['DRAFT', 'PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED', 'VOIDED'] }),
          queryParam('orderType', { type: 'string', enum: ['DINE_IN', 'TAKEAWAY', 'DELIVERY', 'PICKUP', 'ONLINE', 'QR_ORDER'] }),
          queryParam('source', { type: 'string', enum: ['POS', 'ONLINE', 'QR', 'API', 'IMPORT', 'ADMIN'] }),
          queryParam('customerId', { type: 'string', format: 'uuid' }),
          queryParam('fromDate', { type: 'string', format: 'date-time' }),
          queryParam('toDate', { type: 'string', format: 'date-time' }),
          queryParam('orderNumber', { type: 'string' }),
          queryParam('search', { type: 'string' }),
        ],
        responses: { 200: listResponse('OrderListResponse', 'Orders list'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 500: errorResponse('Server error') },
      },
      post: {
        summary: 'Create order',
        description: 'Requires orders.CREATE at the selected restaurant or outlet. Organization, workspace, restaurant, and outlet values in the body must match the selected context headers. The server resolves prices, taxes, and totals. Optional Idempotency-Key replays an identical successful request and conflicts on a different payload.',
        parameters: [...orderContextParameters(), headerParam('Idempotency-Key', false)],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateOrderRequest' } } } },
        responses: { 201: mutationResponse('OrderMutationResponse', 'Order created'), 400: errorResponse('Validation error'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 409: errorResponse('Conflict'), 500: errorResponse('Server error') },
      },
    },
    [`${apiRoot}/orders/{id}`]: {
      get: { summary: 'Get order', description: 'Requires orders.READ at the order scope. Orders outside the selected organization, workspace, restaurant, or outlet context are returned as not found.', parameters: [...orderContextParameters(), uuidPathParam('id')], responses: { 200: singleResponse('OrderResponse', 'Order'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 404: errorResponse('Not found'), 500: errorResponse('Server error') } },
      patch: { summary: 'Update order', description: 'Requires orders.UPDATE at the order scope. Only editable draft orders can be changed.', parameters: [...orderContextParameters(), uuidPathParam('id')], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/UpdateOrderRequest' } } } }, responses: { 200: mutationResponse('OrderMutationResponse', 'Order updated'), 400: errorResponse('Validation error'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 404: errorResponse('Not found'), 500: errorResponse('Server error') } },
    },
    [`${apiRoot}/orders/{id}/place`]: { post: { summary: 'Place order', description: 'Requires orders.PLACE at the order scope. Only DRAFT orders can be placed.', parameters: [...orderContextParameters(), uuidPathParam('id')], responses: { 200: mutationResponse('OrderMutationResponse', 'Order placed'), 400: errorResponse('Validation error'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 404: errorResponse('Not found'), 500: errorResponse('Server error') } } },
    [`${apiRoot}/orders/{id}/confirm`]: { post: { summary: 'Confirm order', description: 'Requires orders.CONFIRM at the order scope. Confirmation follows the backend lifecycle rules.', parameters: [...orderContextParameters(), uuidPathParam('id')], responses: { 200: mutationResponse('OrderMutationResponse', 'Order confirmed'), 400: errorResponse('Validation error'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 404: errorResponse('Not found'), 500: errorResponse('Server error') } } },
    [`${apiRoot}/orders/{id}/cancel`]: { post: { summary: 'Cancel or void order', description: 'Requires orders.CANCEL at the order scope. Existing cancellable states transition to CANCELLED. A COMPLETED order transitions to VOIDED; when inventory consumption exists, the full reversal is committed atomically with the status and history update. No payment refund or Kitchen reversal is performed.', parameters: [...orderContextParameters(), uuidPathParam('id')], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/OrderTransitionRequest' } } } }, responses: { 200: mutationResponse('OrderMutationResponse', 'Order cancelled or voided'), 400: errorResponse('Validation error'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 404: errorResponse('Not found'), 409: errorResponse('Inventory reversal conflict'), 500: errorResponse('Server error') } } },
    [`${apiRoot}/orders/{id}/status`]: { post: { summary: 'Transition order status', description: 'Requires orders.STATUS at the order scope. Only transitions defined by the backend lifecycle are accepted. The READY to COMPLETED transition atomically consumes inventory from effective outlet recipes and fails if recipe coverage or available stock is insufficient.', parameters: [...orderContextParameters(), uuidPathParam('id')], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/OrderTransitionRequest' } } } }, responses: { 200: mutationResponse('OrderMutationResponse', 'Order status changed'), 400: errorResponse('Validation error'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 404: errorResponse('Not found'), 409: errorResponse('Inventory consumption conflict'), 500: errorResponse('Server error') } } },
    [`${apiRoot}/orders/{id}/status-history`]: { get: { summary: 'Get order status history', description: 'Requires orders.READ at the order scope and the selected context headers.', parameters: [...orderContextParameters(), uuidPathParam('id')], responses: { 200: listResponse('OrderStatusHistoryListResponse', 'Status history'), 401: errorResponse('Unauthorized'), 403: errorResponse('Forbidden'), 404: errorResponse('Not found'), 500: errorResponse('Server error') } } },
  };
}

export function buildOrdersOpenApiSchemas() {
  return {
    OrderItemModifier: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, orderItemId: { type: 'string', format: 'uuid' }, modifierId: { type: 'string', format: 'uuid', nullable: true }, name: { type: 'string' }, priceAdjustment: { type: 'string' }, quantity: { type: 'integer' }, totalAdjustment: { type: 'string' }, createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' } } },
    OrderItem: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, orderId: { type: 'string', format: 'uuid' }, menuItemId: { type: 'string', format: 'uuid', nullable: true }, sku: { type: 'string' }, name: { type: 'string' }, description: { type: 'string', nullable: true }, quantity: { type: 'integer' }, unitPrice: { type: 'string' }, lineSubtotal: { type: 'string' }, discountAmount: { type: 'string' }, taxAmount: { type: 'string' }, lineTotal: { type: 'string' }, notes: { type: 'string', nullable: true }, displayOrder: { type: 'integer' }, modifiers: { type: 'array', items: { $ref: '#/components/schemas/OrderItemModifier' } }, createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' } } },
    OrderDiscount: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, orderId: { type: 'string', format: 'uuid' }, name: { type: 'string' }, code: { type: 'string', nullable: true }, type: { type: 'string', enum: ['PERCENTAGE', 'FIXED'] }, value: { type: 'string' }, amount: { type: 'string' }, reason: { type: 'string', nullable: true }, createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' } } },
    OrderTax: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, orderId: { type: 'string', format: 'uuid' }, taxCategoryId: { type: 'string', format: 'uuid', nullable: true }, name: { type: 'string' }, rate: { type: 'string' }, taxableAmount: { type: 'string' }, amount: { type: 'string' }, createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' } } },
    OrderPayment: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, orderId: { type: 'string', format: 'uuid' }, paymentMethod: { type: 'string', enum: ['CASH', 'CARD', 'UPI', 'ONLINE', 'OTHER'] }, amount: { type: 'string' }, status: { type: 'string', enum: ['PENDING', 'PAID', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED'] }, reference: { type: 'string', nullable: true }, paidAt: { type: 'string', format: 'date-time', nullable: true }, createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' } } },
    OrderStatusHistory: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, orderId: { type: 'string', format: 'uuid' }, fromStatus: { type: 'string', enum: ['DRAFT', 'PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED', 'VOIDED'], nullable: true }, toStatus: { type: 'string', enum: ['DRAFT', 'PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED', 'VOIDED'] }, changedBy: { type: 'string', format: 'uuid', nullable: true }, reason: { type: 'string', nullable: true }, metadata: { type: 'object', nullable: true }, createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' } } },
    Order: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, organizationId: { type: 'string', format: 'uuid' }, workspaceId: { type: 'string', format: 'uuid' }, restaurantId: { type: 'string', format: 'uuid' }, outletId: { type: 'string', format: 'uuid', nullable: true }, orderNumber: { type: 'string' }, orderType: { type: 'string', enum: ['DINE_IN', 'TAKEAWAY', 'DELIVERY', 'PICKUP', 'ONLINE', 'QR_ORDER'] }, status: { type: 'string', enum: ['DRAFT', 'PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED', 'VOIDED'] }, customerId: { type: 'string', format: 'uuid', nullable: true }, tableId: { type: 'string', format: 'uuid', nullable: true }, orderingSessionId: { type: 'string', format: 'uuid', nullable: true }, source: { type: 'string', enum: ['POS', 'ONLINE', 'QR', 'API', 'IMPORT', 'ADMIN'] }, currency: { type: 'string' }, subtotal: { type: 'string' }, discountTotal: { type: 'string' }, taxTotal: { type: 'string' }, serviceChargeTotal: { type: 'string' }, roundingAdjustment: { type: 'string' }, grandTotal: { type: 'string' }, notes: { type: 'string', nullable: true }, placedAt: { type: 'string', format: 'date-time', nullable: true }, confirmedAt: { type: 'string', format: 'date-time', nullable: true }, completedAt: { type: 'string', format: 'date-time', nullable: true }, cancelledAt: { type: 'string', format: 'date-time', nullable: true }, cancelReason: { type: 'string', nullable: true }, voidedAt: { type: 'string', format: 'date-time', nullable: true }, voidReason: { type: 'string', nullable: true }, createdBy: { type: 'string', format: 'uuid' }, updatedBy: { type: 'string', format: 'uuid' }, items: { type: 'array', items: { $ref: '#/components/schemas/OrderItem' } }, discounts: { type: 'array', items: { $ref: '#/components/schemas/OrderDiscount' } }, taxes: { type: 'array', items: { $ref: '#/components/schemas/OrderTax' } }, payments: { type: 'array', items: { $ref: '#/components/schemas/OrderPayment' } }, statusHistory: { type: 'array', items: { $ref: '#/components/schemas/OrderStatusHistory' } }, createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' } } },
    CreateOrderRequest: { type: 'object', required: ['organizationId', 'workspaceId', 'restaurantId', 'orderType', 'source', 'items'], properties: { organizationId: { type: 'string', format: 'uuid' }, workspaceId: { type: 'string', format: 'uuid' }, restaurantId: { type: 'string', format: 'uuid' }, outletId: { type: 'string', format: 'uuid', nullable: true }, orderType: { type: 'string', enum: ['DINE_IN', 'TAKEAWAY', 'DELIVERY', 'PICKUP', 'ONLINE', 'QR_ORDER'] }, source: { type: 'string', enum: ['POS', 'ONLINE', 'QR', 'API', 'IMPORT', 'ADMIN'] }, currency: { type: 'string', minLength: 3, maxLength: 3 }, customerId: { type: 'string', format: 'uuid', nullable: true }, tableId: { type: 'string', format: 'uuid', nullable: true }, orderingSessionId: { type: 'string', format: 'uuid', nullable: true }, notes: { type: 'string', nullable: true }, items: { type: 'array', items: { type: 'object' } }, discounts: { type: 'array', items: { type: 'object' } }, payments: { type: 'array', items: { type: 'object' } } } },
    UpdateOrderRequest: { type: 'object', minProperties: 1, properties: { orderType: { type: 'string', enum: ['DINE_IN', 'TAKEAWAY', 'DELIVERY', 'PICKUP', 'ONLINE', 'QR_ORDER'] }, source: { type: 'string', enum: ['POS', 'ONLINE', 'QR', 'API', 'IMPORT', 'ADMIN'] }, currency: { type: 'string', minLength: 3, maxLength: 3 }, customerId: { type: 'string', format: 'uuid', nullable: true }, tableId: { type: 'string', format: 'uuid', nullable: true }, orderingSessionId: { type: 'string', format: 'uuid', nullable: true }, notes: { type: 'string', nullable: true }, items: { type: 'array', items: { type: 'object' } }, discounts: { type: 'array', items: { type: 'object' } }, payments: { type: 'array', items: { type: 'object' } } } },
    OrderTransitionRequest: { type: 'object', required: ['toStatus'], properties: { toStatus: { type: 'string', enum: ['PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED'] }, reason: { type: 'string', nullable: true }, metadata: { type: 'object', nullable: true } } },
    OrderResponse: singleEnvelopeSchema('Order'),
    OrderMutationResponse: mutationEnvelopeSchema('Order'),
    OrderListResponse: listEnvelopeSchema('Order'),
    OrderStatusHistoryListResponse: listEnvelopeSchema('OrderStatusHistory'),
  };
}
