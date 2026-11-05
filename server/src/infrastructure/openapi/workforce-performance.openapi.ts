type OpenApiOperation = { summary: string; parameters?: Array<Record<string, unknown>>; security?: Array<Record<string, string[]>>; responses: Record<string, { description: string }> };
const auth = [{ bearerAuth: [] }];
const idempotency = { name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string', maxLength: 120 } };
const errorResponses = { 400: { description: 'Validation error' }, 401: { description: 'Unauthorized' }, 403: { description: 'Forbidden' }, 404: { description: 'Not found' }, 409: { description: 'Conflict' }, 500: { description: 'Server error' } };
function operation(summary: string, command = false, parameters: Array<Record<string, unknown>> = []): OpenApiOperation { return { summary, security: auth, parameters: command ? [...parameters, idempotency] : parameters, responses: { 200: { description: 'Success' }, ...(command ? { 201: { description: 'Created' } } : {}), ...errorResponses } }; }
export function buildWorkforcePerformanceOpenApiPaths(apiRoot: string): Record<string, Record<string, OpenApiOperation>> {
  const p = `${apiRoot}/workforce/performance`;
  return {
    [`${p}/metrics`]: { get: operation('List supported workforce performance metrics') },
    [`${p}/periods`]: { get: operation('List performance periods'), post: operation('Create performance period', true) },
    [`${p}/periods/{id}`]: { patch: operation('Update draft performance period', true) },
    [`${p}/periods/{id}/activate`]: { post: operation('Activate performance period', true) },
    [`${p}/periods/{id}/close`]: { post: operation('Close performance period', true) },
    [`${p}/targets`]: { get: operation('List performance targets'), post: operation('Create performance target', true) },
    [`${p}/targets/{id}`]: { patch: operation('Update performance target', true), delete: operation('Delete performance target', true) },
    [`${p}/snapshots`]: { get: operation('List performance snapshots') },
    [`${p}/calculate`]: { post: operation('Calculate staff performance', true) },
    [`${p}/recalculate`]: { post: operation('Recalculate staff performance', true) },
    [`${p}/export`]: { get: operation('Export workforce performance') },
    [`${p}/staff/{staffId}`]: { get: operation('Read staff performance') },
    [`${p}/outlet/{outletId}`]: { get: operation('Read outlet performance') },
    [`${p}/restaurant`]: { get: operation('Read restaurant performance') },
  };
}

export function buildWorkforcePerformanceOpenApiSchemas(): Record<string, unknown> { return { PerformancePeriod: { type: 'object' }, PerformanceTarget: { type: 'object' }, PerformanceSnapshot: { type: 'object' }, WorkforcePerformanceMetric: { type: 'object' } }; }
