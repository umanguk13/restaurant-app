const KPI_CODES = [
  'TOTAL_SALES', 'NET_SALES', 'TOTAL_ORDERS', 'COMPLETED_ORDERS', 'CANCELLED_ORDERS',
  'AVERAGE_ORDER_VALUE', 'TOTAL_DISCOUNTS', 'TOTAL_TAX', 'CAPTURED_PAYMENTS', 'REFUNDED_PAYMENTS',
  'ACTIVE_CUSTOMERS', 'NEW_CUSTOMERS', 'LOW_STOCK_ITEMS', 'OPEN_PURCHASE_ORDERS', 'POINTS_EARNED', 'POINTS_REDEEMED',
];

const uuid = { type: 'string', format: 'uuid' };
const date = { type: 'string', format: 'date' };
const errorResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } },
});
const errors = {
  400: errorResponse('Validation error'),
  401: errorResponse('Unauthorized'),
  403: errorResponse('Forbidden'),
  404: errorResponse('Not found'),
  409: errorResponse('Conflict'),
  500: errorResponse('Server error'),
};
const protectedRoute = {
  security: [{ bearerAuth: [] }],
};
const pathId = { name: 'id', in: 'path', required: true, schema: uuid };
const pageParameters = [
  { name: 'page', in: 'query', required: false, schema: { type: 'integer', minimum: 1 } },
  { name: 'pageSize', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 100 } },
];
const definitionsListParameters = [
  ...pageParameters,
  { name: 'category', in: 'query', required: false, schema: { type: 'string', maxLength: 30 } },
  { name: 'status', in: 'query', required: false, schema: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] } },
  { name: 'reportType', in: 'query', required: false, schema: { type: 'string', enum: ['TABULAR', 'SUMMARY', 'KPI'] } },
  { name: 'code', in: 'query', required: false, schema: { type: 'string', maxLength: 80 } },
];
const executeParameters = {
  type: 'object',
  required: ['dateFrom', 'dateTo'],
  additionalProperties: false,
  properties: {
    dateFrom: date,
    dateTo: date,
    outletId: uuid,
    orderType: { type: 'string', enum: ['DINE_IN', 'TAKEAWAY', 'DELIVERY', 'PICKUP', 'ONLINE', 'QR_ORDER'] },
    paymentMethod: { type: 'string', maxLength: 30 },
    inventoryItemId: uuid,
    supplierId: uuid,
  },
};
const executeQueryParameters = [
  { name: 'dateFrom', in: 'query', required: true, schema: date },
  { name: 'dateTo', in: 'query', required: true, schema: date },
  { name: 'outletId', in: 'query', required: false, schema: uuid },
  { name: 'orderType', in: 'query', required: false, schema: { type: 'string', enum: ['DINE_IN', 'TAKEAWAY', 'DELIVERY', 'PICKUP', 'ONLINE', 'QR_ORDER'] } },
  { name: 'paymentMethod', in: 'query', required: false, schema: { type: 'string', maxLength: 30 } },
  { name: 'inventoryItemId', in: 'query', required: false, schema: uuid },
  { name: 'supplierId', in: 'query', required: false, schema: uuid },
];
const listResponse = (schema: string, description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: `#/components/schemas/${schema}` } } },
});
const singleResponse = (schema: string, description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: `#/components/schemas/${schema}` } } },
});
const mutationResponse = (schema: string, description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: `#/components/schemas/${schema}` } } },
});

export function buildReportingOpenApiPaths(apiRoot: string) {
  return {
    [`${apiRoot}/reporting/definitions`]: {
      get: {
        ...protectedRoute,
        summary: 'List report definitions',
        parameters: definitionsListParameters,
        responses: { 200: listResponse('ReportDefinitionListResponse', 'Report definitions'), ...errors },
      },
      post: {
        ...protectedRoute,
        summary: 'Create report definition',
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateReportDefinitionRequest' } } } },
        responses: { 201: mutationResponse('ReportDefinitionMutationResponse', 'Report definition created'), ...errors },
      },
    },
    [`${apiRoot}/reporting/definitions/{id}`]: {
      get: {
        ...protectedRoute,
        summary: 'Get report definition',
        parameters: [pathId],
        responses: { 200: singleResponse('ReportDefinitionResponse', 'Report definition'), ...errors },
      },
      patch: {
        ...protectedRoute,
        summary: 'Update report definition',
        parameters: [pathId],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/UpdateReportDefinitionRequest' } } } },
        responses: { 200: mutationResponse('ReportDefinitionMutationResponse', 'Report definition updated'), ...errors },
      },
      delete: {
        ...protectedRoute,
        summary: 'Deactivate report definition',
        parameters: [pathId],
        responses: { 200: mutationResponse('ReportDefinitionMutationResponse', 'Report definition deactivated'), ...errors },
      },
    },
    [`${apiRoot}/reporting/definitions/{id}/execute`]: {
      post: {
        ...protectedRoute,
        summary: 'Execute report definition',
        parameters: [pathId],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/ExecuteReportRequest' } } } },
        responses: { 201: singleResponse('ReportingExecutionResponse', 'Report execution result'), ...errors },
      },
    },
    [`${apiRoot}/reporting/executions`]: {
      get: {
        ...protectedRoute,
        summary: 'List report executions',
        parameters: [...pageParameters, { name: 'status', in: 'query', required: false, schema: { type: 'string', enum: ['PENDING', 'RUNNING', 'COMPLETED', 'FAILED'] } }],
        responses: { 200: listResponse('ReportExecutionListResponse', 'Report execution history'), ...errors },
      },
    },
    [`${apiRoot}/reporting/executions/{id}`]: {
      get: {
        ...protectedRoute,
        summary: 'Get report execution',
        parameters: [pathId],
        responses: { 200: singleResponse('ReportExecutionResponse', 'Report execution'), ...errors },
      },
    },
    [`${apiRoot}/reporting/metrics`]: {
      get: {
        ...protectedRoute,
        summary: 'List analytics metrics',
        responses: { 200: listResponse('AnalyticsMetricListResponse', 'Analytics metrics'), ...errors },
      },
    },
    [`${apiRoot}/reporting/metrics/{code}`]: {
      get: {
        ...protectedRoute,
        summary: 'Get analytics metric',
        parameters: [{ name: 'code', in: 'path', required: true, schema: { type: 'string', maxLength: 80 } }],
        responses: { 200: singleResponse('AnalyticsMetricResponse', 'Analytics metric'), ...errors },
      },
    },
    [`${apiRoot}/reporting/kpis`]: {
      get: {
        ...protectedRoute,
        summary: 'Get operational KPIs',
        parameters: executeQueryParameters,
        responses: { 200: singleResponse('ReportingKpiResponse', 'Controlled operational KPIs'), ...errors },
      },
    },
  };
}

export function buildReportingOpenApiSchemas() {
  const reportDefinition = {
    type: 'object',
    required: ['id', 'organizationId', 'workspaceId', 'restaurantId', 'name', 'code', 'status', 'version'],
    properties: {
      id: uuid,
      organizationId: uuid,
      workspaceId: uuid,
      restaurantId: uuid,
      name: { type: 'string' },
      code: { type: 'string' },
      description: { type: 'string', nullable: true },
      category: { type: 'string' },
      reportType: { type: 'string' },
      status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] },
      version: { type: 'integer' },
    },
  };
  const reportExecution = {
    type: 'object',
    required: ['id', 'reportDefinitionId', 'organizationId', 'workspaceId', 'restaurantId', 'status', 'rowCount'],
    properties: {
      id: uuid,
      reportDefinitionId: uuid,
      organizationId: uuid,
      workspaceId: uuid,
      restaurantId: uuid,
      outletId: { ...uuid, nullable: true },
      requestedBy: uuid,
      status: { type: 'string', enum: ['PENDING', 'RUNNING', 'COMPLETED', 'FAILED'] },
      rowCount: { type: 'integer' },
      errorCode: { type: 'string', nullable: true },
      executionMetadata: { type: 'object', nullable: true },
      createdAt: { type: 'string', format: 'date-time' },
      completedAt: { type: 'string', format: 'date-time', nullable: true },
    },
  };
  const analyticsMetric = {
    type: 'object',
    required: ['id', 'code', 'name', 'category', 'dataType', 'aggregation', 'active'],
    properties: {
      id: uuid,
      code: { type: 'string' },
      name: { type: 'string' },
      category: { type: 'string' },
      dataType: { type: 'string' },
      aggregation: { type: 'string' },
      unit: { type: 'string', nullable: true },
      active: { type: 'boolean' },
    },
  };
  const paginated = (itemSchema: string) => ({
    type: 'object',
    required: ['data', 'pagination'],
    properties: {
      data: { type: 'array', items: { $ref: `#/components/schemas/${itemSchema}` } },
      pagination: { $ref: '#/components/schemas/Pagination' },
    },
  });
  const single = (itemSchema: string) => ({
    type: 'object',
    required: ['data'],
    properties: { data: { $ref: `#/components/schemas/${itemSchema}` } },
  });

  return {
    ReportDefinition: reportDefinition,
    ReportDefinitionResponse: single('ReportDefinition'),
    ReportDefinitionListResponse: paginated('ReportDefinition'),
    ReportDefinitionMutationResponse: { ...single('ReportDefinition'), properties: { data: { $ref: '#/components/schemas/ReportDefinition' }, message: { type: 'string' } } },
    ReportExecution: reportExecution,
    ReportExecutionResponse: single('ReportExecution'),
    ReportExecutionListResponse: paginated('ReportExecution'),
    AnalyticsMetric: analyticsMetric,
    AnalyticsMetricResponse: single('AnalyticsMetric'),
    AnalyticsMetricListResponse: paginated('AnalyticsMetric'),
    ReportingExecutionResponse: {
      type: 'object',
      required: ['execution', 'columns', 'rows', 'pagination'],
      properties: {
        execution: { $ref: '#/components/schemas/ReportExecution' },
        columns: { type: 'array', items: { type: 'object' } },
        rows: { type: 'array', items: { type: 'object', additionalProperties: true } },
        summary: { type: 'object', additionalProperties: true },
        pagination: { $ref: '#/components/schemas/Pagination' },
      },
    },
    CreateReportDefinitionRequest: {
      type: 'object',
      required: ['code'],
      additionalProperties: false,
      properties: { code: { type: 'string', maxLength: 80 }, name: { type: 'string', maxLength: 200 }, description: { type: 'string', maxLength: 1000, nullable: true } },
    },
    UpdateReportDefinitionRequest: {
      type: 'object',
      minProperties: 1,
      additionalProperties: false,
      properties: { name: { type: 'string', minLength: 1, maxLength: 200 }, description: { type: 'string', maxLength: 1000, nullable: true }, status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] } },
    },
    ExecuteReportRequest: {
      type: 'object',
      required: ['parameters'],
      additionalProperties: false,
      properties: { parameters: executeParameters },
    },
    ReportingKpiResponse: {
      type: 'object',
      required: ['period', 'metrics'],
      properties: {
        period: {
          type: 'object',
          required: ['from', 'to'],
          properties: { from: date, to: date },
        },
        metrics: {
          type: 'array',
          items: {
            type: 'object',
            required: ['code', 'value', 'unit'],
            properties: {
              code: { type: 'string', enum: KPI_CODES },
              value: { type: 'number' },
              unit: { type: 'string' },
            },
          },
        },
      },
    },
  };
}
