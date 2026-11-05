import { buildOpenApiSpec } from '../../src/infrastructure/openapi/openapi';
import { buildWorkforceLeaveOpenApiPaths } from '../../src/infrastructure/openapi/workforce-leave.openapi';

describe('Workforce Leave OpenAPI parity', () => {
  it('documents the protected Leave, Holiday, Workday, Calendar and override operations', () => {
    const spec = buildOpenApiSpec({ apiPrefix: '/api', apiVersion: 'v1', serviceVersion: '1' } as never);
    const paths = buildWorkforceLeaveOpenApiPaths('/api/v1');
    const expected: Record<string, string[]> = {
      '/leave-types': ['get', 'post'], '/leave-types/{id}': ['get', 'patch'], '/leave-types/{id}/deactivate': ['post'],
      '/leave-policies': ['get', 'post'], '/leave-policies/{id}': ['get', 'patch'], '/leave-policies/{id}/deactivate': ['post'],
      '/leave-balances': ['get', 'post'], '/leave-balances/{id}': ['get', 'patch'],
      '/leave-requests': ['get', 'post'], '/leave-requests/{id}': ['get', 'patch'], '/leave-requests/{id}/submit': ['post'], '/leave-requests/{id}/approve': ['post'], '/leave-requests/{id}/reject': ['post'], '/leave-requests/{id}/cancel': ['post'],
      '/holidays': ['get', 'post'], '/holidays/{id}': ['get', 'patch', 'delete'],
      '/workday-rules': ['get', 'post'], '/workday-rules/{id}': ['get', 'patch', 'delete'],
      '/shift-assignments/override': ['post'], '/calendar': ['get'],
    };
    expect(Object.keys(paths).sort()).toEqual(Object.keys(expected).map((suffix) => `/api/v1/workforce${suffix}`).sort());
    for (const [suffix, methods] of Object.entries(expected)) {
      const route = spec.paths[`/api/v1/workforce${suffix}`];
      expect(Object.keys(route).sort()).toEqual(methods.sort());
      for (const method of methods) {
        const operation = route[method];
        expect(operation.security).toEqual([{ bearerAuth: [] }]);
        for (const status of ['400', '401', '403', '404', '409', '500']) expect(operation.responses[status].content['application/json'].schema.$ref).toBe('#/components/schemas/ApiError');
        for (const match of suffix.matchAll(/\{([^}]+)\}/g)) expect(operation.parameters).toEqual(expect.arrayContaining([expect.objectContaining({ name: match[1], required: true, in: 'path' })]));
        if (operation.requestBody) expect(operation.requestBody.content['application/json'].schema.$ref).toMatch(/^#\/components\/schemas\/Workforce/);
      }
    }
    for (const suffix of ['/leave-balances', '/leave-balances/{id}', '/leave-requests', '/leave-requests/{id}/submit', '/leave-requests/{id}/approve', '/leave-requests/{id}/reject', '/leave-requests/{id}/cancel', '/holidays', '/shift-assignments/override']) {
      const method = suffix === '/leave-balances/{id}' ? 'patch' : 'post';
      expect(spec.paths[`/api/v1/workforce${suffix}`][method].parameters).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'Idempotency-Key', in: 'header', required: true })]));
    }
    expect(spec.paths['/api/v1/workforce/calendar'].get.parameters.map((param: { name: string }) => param.name)).toEqual(['page', 'pageSize', 'dateFrom', 'dateTo', 'outletId', 'staffId']);
    expect(spec.components.schemas.WorkforceLeaveRequest.properties.status.enum).toEqual(['DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']);
    expect(spec.components.schemas.WorkforceCalendarEvent.properties.type.enum).toHaveLength(5);
  });
});