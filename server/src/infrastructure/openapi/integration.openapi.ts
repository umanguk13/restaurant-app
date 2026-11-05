type Op = { summary: string; security?: Array<Record<string, string[]>>; parameters?: Array<Record<string, unknown>>; requestBody?: Record<string, unknown>; responses: Record<string, { description: string; content?: { 'application/json': { schema: Record<string, unknown> } } }> };
const dataResponse = (description: string, schema: string) => ({
  description,
  content: { 'application/json': { schema: { type: 'object', properties: { data: { $ref: `#/components/schemas/${schema}` } } } } },
});
const pageResponse = (description: string, itemSchema: string) => ({
  description,
  content: { 'application/json': { schema: { type: 'object', required: ['data', 'pagination'], properties: { data: { type: 'array', items: { $ref: `#/components/schemas/${itemSchema}` } }, pagination: { type: 'object', required: ['page', 'pageSize', 'total', 'totalPages'], properties: { page: { type: 'integer' }, pageSize: { type: 'integer' }, total: { type: 'integer' }, totalPages: { type: 'integer' } } } } } } },
});
export function buildIntegrationOpenApiPaths(root: string): Record<string, Record<string, Op>> {
  return {
    [`${root}/integration/health`]: { get: { summary: 'Read protected in-process integration diagnostics', security: [{ bearerAuth: [] }], responses: { 200: dataResponse('Integration dispatcher diagnostics', 'IntegrationHealth'), 401: { description: 'Unauthorized' }, 403: { description: 'Forbidden' }, 500: { description: 'Server error' } } } },
    [`${root}/integration/events/catalog`]: { get: { summary: 'Read protected domain event catalog and API contract registry', security: [{ bearerAuth: [] }], responses: { 200: dataResponse('Versioned event and API contract catalog', 'IntegrationCatalog'), 401: { description: 'Unauthorized' }, 403: { description: 'Forbidden' }, 500: { description: 'Server error' } } } },
    [`${root}/integration/config`]: { get: { summary: 'Read safe protected application configuration diagnostics', security: [{ bearerAuth: [] }], responses: { 200: dataResponse('Safe application/build metadata and enabled feature flags', 'ApplicationDiagnostics'), 401: { description: 'Unauthorized' }, 403: { description: 'Forbidden' } } } },
    [`${root}/integration/aggregators/providers`]: { get: { summary: 'List planned providers and verified adapter capabilities', security: [{ bearerAuth: [] }], responses: { 200: dataResponse('Provider-neutral adapter capability discovery', 'AggregatorProviderCatalog'), 401: { description: 'Unauthorized' }, 403: { description: 'Forbidden' } } } },
    [`${root}/integration/aggregators`]: {
      get: { summary: 'List restaurant-scoped mappings (aggregator-integrations.READ.RESTAURANT)', security: [{ bearerAuth: [] }], responses: { 200: pageResponse('Paginated mappings with credential values omitted', 'AggregatorMapping'), 401: { description: 'Unauthorized' }, 403: { description: 'Forbidden' } } },
      post: { summary: 'Create a disabled mapping (aggregator-integrations.CREATE.RESTAURANT)', security: [{ bearerAuth: [] }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/AggregatorMappingCreate' } } } }, responses: { 201: dataResponse('Created safe mapping metadata', 'AggregatorMapping'), 400: { description: 'Invalid mapping or outlet ownership' }, 401: { description: 'Unauthorized' }, 403: { description: 'Forbidden' }, 409: { description: 'Provider account already mapped' } } },
    },
    [`${root}/integration/aggregators/{id}`]: { patch: { summary: 'Update a mapping (aggregator-integrations.UPDATE.RESTAURANT)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string', format: 'uuid' } }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/AggregatorMappingUpdate' } } } }, responses: { 200: dataResponse('Updated safe mapping metadata', 'AggregatorMapping'), 401: { description: 'Unauthorized' }, 403: { description: 'Forbidden' }, 404: { description: 'Mapping not found in selected restaurant' }, 409: { description: 'Cannot enable without a verified adapter and credential resolver' } } } },
    [`${root}/integration/aggregators/events`]: { get: { summary: 'List sanitized event outcomes (aggregator-events.READ.RESTAURANT)', security: [{ bearerAuth: [] }], responses: { 200: pageResponse('Event outcomes without payload or normalized order data', 'AggregatorEvent'), 401: { description: 'Unauthorized' }, 403: { description: 'Forbidden' } } } },
    [`${root}/integration/aggregators/events/{id}/retry`]: { post: { summary: 'Retry an eligible verified event (aggregator-events.UPDATE.RESTAURANT)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { 200: dataResponse('Event retry result', 'AggregatorRetryResult'), 401: { description: 'Unauthorized' }, 403: { description: 'Forbidden' }, 404: { description: 'Event not found in selected restaurant' }, 409: { description: 'Event is not eligible for retry' }, 503: { description: 'No verified adapter or Orders ingress is registered' } } } },
    [`${root}/integration/aggregators/webhooks/{provider}/{accountReference}`]: { post: { summary: 'Receive a webhook only when a verified adapter and Orders ingress are registered', security: [], parameters: [{ in: 'path', name: 'provider', required: true, schema: { type: 'string', enum: ['ZOMATO', 'SWIGGY'] } }, { in: 'path', name: 'accountReference', required: true, schema: { type: 'string', maxLength: 200 } }], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', description: 'Provider payload validated by its registered adapter.' } } } }, responses: { 202: { description: 'Verified event accepted and processed or marked retryable' }, 200: { description: 'Verified duplicate delivery' }, 400: { description: 'Invalid body or missing raw body' }, 401: { description: 'Webhook verification failed' }, 404: { description: 'Provider adapter or account mapping unavailable' }, 409: { description: 'Event identity reused with different content' }, 413: { description: 'Payload exceeds 256 KiB' }, 503: { description: 'Production adapter/order ingress is not configured' } } } },
  };
}
export function buildIntegrationOpenApiSchemas(): Record<string, unknown> {
  return {
    IntegrationHealth: { type: 'object', required: ['status', 'registeredEventCount', 'registeredHandlerCount', 'catalogVersion', 'publisherMode', 'publishedCount', 'handledCount', 'failureCount', 'handlers', 'realtime', 'redis'], properties: { status: { type: 'string', enum: ['HEALTHY'] }, registeredEventCount: { type: 'integer' }, registeredHandlerCount: { type: 'integer' }, catalogVersion: { type: 'integer' }, publisherMode: { type: 'string', enum: ['IN_PROCESS_SEQUENTIAL'] }, publishedCount: { type: 'integer' }, handledCount: { type: 'integer' }, failureCount: { type: 'integer' }, handlers: { type: 'array', items: { type: 'object', required: ['eventType', 'name'], properties: { eventType: { type: 'string' }, name: { type: 'string' } } } }, realtime: { $ref: '#/components/schemas/RealtimeDiagnostics' }, redis: { $ref: '#/components/schemas/RedisDiagnostics' } } },
    RedisDiagnostics: { type: 'object', required: ['enabled', 'status', 'latencyMs', 'cacheHits', 'cacheMisses', 'idempotencyReplays', 'lockFailures', 'rateLimitedRequests'], properties: { enabled: { type: 'boolean' }, status: { type: 'string', enum: ['DISABLED', 'READY', 'UNAVAILABLE', 'DEGRADED'] }, latencyMs: { type: 'integer', nullable: true }, cacheHits: { type: 'integer' }, cacheMisses: { type: 'integer' }, cacheErrors: { type: 'integer' }, idempotencyStarts: { type: 'integer' }, idempotencyReplays: { type: 'integer' }, idempotencyConflicts: { type: 'integer' }, lockAcquisitions: { type: 'integer' }, lockFailures: { type: 'integer' }, rateLimitedRequests: { type: 'integer' }, commandErrors: { type: 'integer' }, activeConnections: { type: 'integer' } } },
    ApplicationDiagnostics: { type: 'object', required: ['environment', 'appName', 'appVersion', 'buildVersion', 'apiPrefix', 'apiVersion', 'features', 'logging', 'database', 'metrics'], properties: { environment: { type: 'string', enum: ['development', 'test', 'staging', 'production'] }, appName: { type: 'string' }, appVersion: { type: 'string' }, buildVersion: { type: 'string' }, commitSha: { type: 'string', nullable: true }, apiPrefix: { type: 'string' }, apiVersion: { type: 'string' }, features: { type: 'object' }, logging: { type: 'object' }, database: { type: 'object' }, metrics: { type: 'object' } } },
    RealtimeDiagnostics: { type: 'object', required: ['enabled', 'activeConnections', 'totalConnections', 'rejectedConnections', 'activeSubscriptions', 'deliveredEvents', 'failedDeliveries', 'heartbeatTimeouts', 'unauthorizedSubscriptionAttempts'], properties: { enabled: { type: 'boolean' }, activeConnections: { type: 'integer' }, totalConnections: { type: 'integer' }, rejectedConnections: { type: 'integer' }, activeSubscriptions: { type: 'integer' }, deliveredEvents: { type: 'integer' }, failedDeliveries: { type: 'integer' }, heartbeatTimeouts: { type: 'integer' }, unauthorizedSubscriptionAttempts: { type: 'integer' } } },
    DomainEventDefinition: { type: 'object', required: ['eventType', 'version', 'aggregateType', 'producer', 'description'], properties: { eventType: { type: 'string' }, version: { type: 'integer' }, aggregateType: { type: 'string' }, producer: { type: 'string' }, description: { type: 'string' } } },
    ApiContractReference: { type: 'object', required: ['domain', 'version', 'endpointFamily', 'openApiModule', 'requestContextRequired', 'notes'], properties: { domain: { type: 'string' }, version: { type: 'string' }, endpointFamily: { type: 'string' }, openApiModule: { type: 'string' }, requestContextRequired: { type: 'boolean' }, notes: { type: 'string' } } },
    IntegrationCatalog: { type: 'object', required: ['catalogVersion', 'events', 'apiContracts'], properties: { catalogVersion: { type: 'integer' }, events: { type: 'array', items: { $ref: '#/components/schemas/DomainEventDefinition' } }, apiContracts: { type: 'array', items: { $ref: '#/components/schemas/ApiContractReference' } } } },
    AggregatorProviderCatalog: { type: 'object', required: ['providers'], properties: { providers: { type: 'array', items: { type: 'object', required: ['provider', 'status', 'capabilities'], properties: { provider: { type: 'string', enum: ['ZOMATO', 'SWIGGY'] }, status: { type: 'string', enum: ['CONTRACT_PENDING'] }, capabilities: { type: 'object', properties: { inboundOrders: { type: 'boolean' }, orderStatusUpdates: { type: 'boolean' }, menuSynchronization: { type: 'boolean' }, availabilitySynchronization: { type: 'boolean' } } } } } } } },
    AggregatorMapping: { type: 'object', required: ['id', 'provider', 'externalAccountReference', 'credentialConfigured', 'connectionMode', 'enabled', 'createdAt', 'updatedAt'], properties: { id: { type: 'string', format: 'uuid' }, provider: { type: 'string', enum: ['ZOMATO', 'SWIGGY'] }, outletId: { type: 'string', format: 'uuid', nullable: true }, externalAccountReference: { type: 'string' }, credentialConfigured: { type: 'boolean' }, connectionMode: { type: 'string', enum: ['SANDBOX', 'PRODUCTION'] }, enabled: { type: 'boolean' }, createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' } } },
    AggregatorMappingPage: { type: 'object', required: ['data', 'pagination'], properties: { data: { type: 'array', items: { $ref: '#/components/schemas/AggregatorMapping' } }, pagination: { type: 'object' } } },
    AggregatorMappingCreate: { type: 'object', required: ['provider', 'externalAccountReference'], properties: { provider: { type: 'string', enum: ['ZOMATO', 'SWIGGY'] }, externalAccountReference: { type: 'string', maxLength: 200 }, outletId: { type: 'string', format: 'uuid', nullable: true }, connectionMode: { type: 'string', enum: ['SANDBOX', 'PRODUCTION'] } }, additionalProperties: false },
    AggregatorMappingUpdate: { type: 'object', minProperties: 1, properties: { enabled: { type: 'boolean' }, connectionMode: { type: 'string', enum: ['SANDBOX', 'PRODUCTION'] } }, additionalProperties: false },
    AggregatorEventPage: {
      type: 'object',
      required: ['data', 'pagination'],
      properties: {
        data: { type: 'array', items: { $ref: '#/components/schemas/AggregatorEvent' } },
        pagination: { type: 'object' },
      },
    },
    AggregatorEvent: {
      type: 'object',
      required: ['id', 'provider', 'externalEventId', 'eventType', 'status', 'attemptCount', 'maxAttempts', 'receivedAt'],
      properties: {
        id: { type: 'string', format: 'uuid' },
        provider: { type: 'string' },
        externalEventId: { type: 'string' },
        externalAccountReference: { type: 'string', nullable: true },
        outletId: { type: 'string', format: 'uuid', nullable: true },
        eventType: { type: 'string' },
        status: { type: 'string', enum: ['RECEIVED', 'PROCESSING', 'SUCCEEDED', 'RETRYABLE_FAILURE', 'TERMINAL_FAILURE'] },
        orderId: { type: 'string', format: 'uuid', nullable: true },
        attemptCount: { type: 'integer' },
        maxAttempts: { type: 'integer' },
        lastErrorClass: { type: 'string', nullable: true },
        lastErrorCode: { type: 'string', nullable: true },
        receivedAt: { type: 'string', format: 'date-time' },
        updatedAt: { type: 'string', format: 'date-time', nullable: true },
        lastAttemptAt: { type: 'string', format: 'date-time', nullable: true },
        nextAttemptAt: { type: 'string', format: 'date-time', nullable: true },
        completedAt: { type: 'string', format: 'date-time', nullable: true },
      },
    },
    AggregatorRetryResult: { type: 'object', required: ['status', 'orderId'], properties: { status: { type: 'string' }, orderId: { type: 'string', format: 'uuid', nullable: true } } },
  };
}
