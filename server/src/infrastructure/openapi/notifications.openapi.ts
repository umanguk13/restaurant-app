const uuid = { type: 'string', format: 'uuid' };
const notificationTypes = ['LOW_STOCK', 'OUT_OF_STOCK', 'ORDER_DELAYED', 'ORDER_CANCELLED', 'KOT_DELAYED', 'PAYMENT_FAILED', 'PAYMENT_REFUND', 'PURCHASE_ORDER_PENDING', 'PURCHASE_ORDER_APPROVED', 'PURCHASE_ORDER_REJECTED', 'GOODS_RECEIPT_POSTED', 'CUSTOMER_FEEDBACK', 'LOYALTY_EVENT', 'SYSTEM_ALERT', 'SECURITY_ALERT'];
const categories = ['ORDER', 'KITCHEN', 'INVENTORY', 'PROCUREMENT', 'PAYMENT', 'CUSTOMER', 'LOYALTY', 'SYSTEM', 'SECURITY'];
const severity = ['INFO', 'WARNING', 'CRITICAL'];
const states = ['UNREAD', 'READ', 'DISMISSED'];
const error = (description: string) => ({ description, content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } } });
const errors = { 400: error('Validation error'), 401: error('Unauthorized'), 403: error('Forbidden'), 404: error('Not found'), 409: error('Conflict'), 500: error('Server error') };
const secured = { security: [{ bearerAuth: [] }] };
const pathId = { name: 'id', in: 'path', required: true, schema: uuid };
const mutationKey = { name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string', maxLength: 120 } };
const response = (name: string, description: string) => ({ description, content: { 'application/json': { schema: { $ref: `#/components/schemas/${name}` } } } });

export function buildNotificationsOpenApiPaths(apiRoot: string) {
  return {
    [`${apiRoot}/notifications`]: {
      get: {
        ...secured,
        summary: 'List visible notifications',
        parameters: [
          { name: 'page', in: 'query', required: false, schema: { type: 'integer', minimum: 1 } },
          { name: 'pageSize', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 100 } },
          { name: 'status', in: 'query', required: false, schema: { type: 'string', enum: states } },
          { name: 'severity', in: 'query', required: false, schema: { type: 'string', enum: severity } },
          { name: 'category', in: 'query', required: false, schema: { type: 'string', enum: categories } },
          { name: 'type', in: 'query', required: false, schema: { type: 'string', enum: notificationTypes } },
          { name: 'unreadOnly', in: 'query', required: false, schema: { type: 'boolean' } },
          { name: 'outletId', in: 'query', required: false, schema: uuid },
          { name: 'from', in: 'query', required: false, schema: { type: 'string', format: 'date-time' } },
          { name: 'to', in: 'query', required: false, schema: { type: 'string', format: 'date-time' } },
        ],
        responses: { 200: response('NotificationListResponse', 'Visible notifications'), ...errors },
      },
      post: {
        ...secured,
        summary: 'Create a notification',
        parameters: [mutationKey],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateNotificationRequest' } } } },
        responses: { 201: response('NotificationMutationResponse', 'Notification created'), ...errors },
      },
    },
    [`${apiRoot}/notifications/bulk`]: {
      post: {
        ...secured,
        summary: 'Create a notification for users',
        parameters: [mutationKey],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateBulkNotificationRequest' } } } },
        responses: { 201: response('NotificationBulkMutationResponse', 'Notifications created'), ...errors },
      },
    },
    [`${apiRoot}/notifications/unread-count`]: {
      get: {
        ...secured,
        summary: 'Count unread visible notifications',
        parameters: [{ name: 'outletId', in: 'query', required: false, schema: uuid }],
        responses: { 200: response('NotificationUnreadCountResponse', 'Unread notification counts'), ...errors },
      },
    },
    [`${apiRoot}/notifications/read-all`]: {
      post: {
        ...secured,
        summary: 'Mark visible notifications read',
        parameters: [{ name: 'outletId', in: 'query', required: false, schema: uuid }],
        responses: { 200: response('NotificationReadAllResponse', 'Notifications marked read'), ...errors },
      },
    },
    [`${apiRoot}/notifications/{id}`]: {
      get: { ...secured, summary: 'Get a visible notification', parameters: [pathId], responses: { 200: response('NotificationResponse', 'Notification'), ...errors } },
    },
    [`${apiRoot}/notifications/{id}/read`]: {
      post: { ...secured, summary: 'Mark notification read', parameters: [pathId], responses: { 200: response('NotificationMutationResponse', 'Notification marked read'), ...errors } },
    },
    [`${apiRoot}/notifications/{id}/dismiss`]: {
      post: { ...secured, summary: 'Dismiss notification', parameters: [pathId], responses: { 200: response('NotificationMutationResponse', 'Notification dismissed'), ...errors } },
    },
  };
}

export function buildNotificationsOpenApiSchemas() {
  const notification = {
    type: 'object',
    required: ['id', 'organizationId', 'workspaceId', 'restaurantId', 'type', 'category', 'severity', 'title', 'message', 'status', 'recipientStatus', 'createdAt'],
    properties: {
      id: uuid, organizationId: uuid, workspaceId: uuid, restaurantId: uuid,
      outletId: { ...uuid, nullable: true }, recipientUserId: { ...uuid, nullable: true },
      type: { type: 'string', enum: notificationTypes }, category: { type: 'string', enum: categories }, severity: { type: 'string', enum: severity },
      title: { type: 'string', maxLength: 200 }, message: { type: 'string', maxLength: 2000 },
      status: { type: 'string', enum: ['ACTIVE', 'REVOKED'] }, recipientStatus: { type: 'string', enum: states },
      readAt: { type: 'string', format: 'date-time', nullable: true }, dismissedAt: { type: 'string', format: 'date-time', nullable: true },
      expiresAt: { type: 'string', format: 'date-time', nullable: true }, actionUrl: { type: 'string', maxLength: 500, nullable: true }, metadata: { type: 'object', nullable: true },
      createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' },
    },
  };
  const single = { type: 'object', required: ['data'], properties: { data: { $ref: '#/components/schemas/Notification' }, message: { type: 'string' } } };
  return {
    Notification: notification,
    NotificationResponse: { type: 'object', required: ['data'], properties: { data: { $ref: '#/components/schemas/Notification' } } },
    NotificationMutationResponse: single,
    NotificationBulkMutationResponse: { type: 'object', required: ['data'], properties: { data: { type: 'array', items: { $ref: '#/components/schemas/Notification' } }, message: { type: 'string' } } },
    NotificationListResponse: { type: 'object', required: ['items', 'pagination'], properties: { items: { type: 'array', items: { $ref: '#/components/schemas/Notification' } }, pagination: { $ref: '#/components/schemas/Pagination' } } },
    NotificationUnreadCountResponse: { type: 'object', required: ['data'], properties: { data: { type: 'object', required: ['total', 'critical', 'warning', 'info'], properties: { total: { type: 'integer' }, critical: { type: 'integer' }, warning: { type: 'integer' }, info: { type: 'integer' } } } } },
    NotificationReadAllResponse: { type: 'object', required: ['data'], properties: { data: { type: 'object', required: ['updatedCount'], properties: { updatedCount: { type: 'integer' } } }, message: { type: 'string' } } },
    CreateNotificationRequest: { type: 'object', required: ['type', 'category', 'title', 'message'], additionalProperties: false, properties: { outletId: { ...uuid, nullable: true }, recipientUserId: { ...uuid, nullable: true }, type: { type: 'string', enum: notificationTypes }, category: { type: 'string', enum: categories }, severity: { type: 'string', enum: severity }, title: { type: 'string', minLength: 1, maxLength: 200 }, message: { type: 'string', minLength: 1, maxLength: 2000 }, expiresAt: { type: 'string', format: 'date-time', nullable: true }, actionUrl: { type: 'string', maxLength: 500, nullable: true }, metadata: { type: 'object', nullable: true } } },
    CreateBulkNotificationRequest: { type: 'object', required: ['userIds', 'type', 'category', 'title', 'message'], additionalProperties: false, properties: { userIds: { type: 'array', minItems: 1, maxItems: 500, uniqueItems: true, items: uuid }, outletId: { ...uuid, nullable: true }, type: { type: 'string', enum: notificationTypes }, category: { type: 'string', enum: categories }, severity: { type: 'string', enum: severity }, title: { type: 'string', minLength: 1, maxLength: 200 }, message: { type: 'string', minLength: 1, maxLength: 2000 }, expiresAt: { type: 'string', format: 'date-time', nullable: true }, actionUrl: { type: 'string', maxLength: 500, nullable: true }, metadata: { type: 'object', nullable: true } } },
  };
}
