import { buildOpenApiSpec } from '../../src/infrastructure/openapi/openapi';

describe('Workforce OpenAPI parity', () => {
  it('documents every operational route with protected response and request contracts', () => {
    const spec = buildOpenApiSpec({ apiPrefix: '/api', apiVersion: 'v1', serviceVersion: '1' } as never);
    const expected: Record<string, string[]> = {
      '/staff': ['get', 'post'], '/staff/{id}': ['get', 'patch'], '/staff/{id}/deactivate': ['post'], '/staff/{id}/reactivate': ['post'],
      '/staff/{id}/outlets': ['get', 'post'], '/staff/{id}/outlets/{assignmentId}': ['patch', 'delete'],
      '/departments': ['get', 'post'], '/departments/{id}': ['patch', 'delete'], '/job-titles': ['get', 'post'], '/job-titles/{id}': ['patch', 'delete'],
      '/shifts': ['get', 'post'], '/shifts/{id}': ['get', 'patch'], '/shifts/{id}/deactivate': ['post'],
      '/shift-assignments': ['get', 'post'], '/shift-assignments/{id}': ['get', 'patch'], '/shift-assignments/{id}/confirm': ['post'], '/shift-assignments/{id}/cancel': ['post'], '/shift-assignments/{id}/no-show': ['post'],
      '/attendance': ['get'], '/attendance/check-in': ['post'], '/attendance/check-out': ['post'], '/attendance/status': ['post'], '/attendance/{id}': ['get'],
      '/attendance/{id}/breaks': ['get'], '/attendance/{id}/breaks/start': ['post'], '/attendance/{id}/breaks/{breakId}/end': ['post'], '/attendance/{id}/correction': ['patch'],
      '/staff/{id}/availability': ['get', 'post'], '/staff/{id}/availability/{availabilityId}': ['patch', 'delete'],
    };
    const keys = Object.keys(spec.paths).filter((path) => path.startsWith('/api/v1/workforce'));
    expect(keys).toEqual(expect.arrayContaining(Object.keys(expected).map((suffix) => `/api/v1/workforce${suffix}`)));
    for (const [suffix, methods] of Object.entries(expected)) {
      const route = spec.paths[`/api/v1/workforce${suffix}`];
      expect(Object.keys(route).sort()).toEqual(methods.sort());
      for (const method of methods) {
        const operation = route[method];
        expect(operation.security).toEqual([{ bearerAuth: [] }]);
        for (const status of ['400', '401', '403', '404', '409', '503']) expect(operation.responses[status].content['application/json'].schema.$ref).toBe('#/components/schemas/ApiError');
        for (const match of suffix.matchAll(/\{([^}]+)\}/g)) expect(operation.parameters).toEqual(expect.arrayContaining([expect.objectContaining({ name: match[1], in: 'path', required: true })]));
        if (operation.requestBody) expect(operation.requestBody.content['application/json'].schema.$ref).toMatch(/^#\/components\/schemas\/Workforce/);
      }
    }
    for (const suffix of ['/shift-assignments', '/attendance/check-in', '/attendance/check-out', '/attendance/status', '/attendance/{id}/breaks/start', '/attendance/{id}/breaks/{breakId}/end']) {
      expect(spec.paths[`/api/v1/workforce${suffix}`].post.parameters).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'Idempotency-Key', in: 'header', required: true })]));
    }
    for (const suffix of ['/staff', '/shifts', '/shift-assignments', '/attendance']) expect(spec.paths[`/api/v1/workforce${suffix}`].get.responses['200'].content['application/json'].schema.$ref).toBe('#/components/schemas/WorkforcePagedResponse');
    expect(spec.components.schemas.WorkforceStaff.properties.employmentStatus.enum).toEqual(['ACTIVE', 'INACTIVE', 'SUSPENDED', 'TERMINATED']);
    expect(spec.components.schemas.WorkforceAttendance.properties.status.enum).toContain('CORRECTED');
  });
});