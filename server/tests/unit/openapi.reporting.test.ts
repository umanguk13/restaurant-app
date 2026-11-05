import { buildOpenApiSpec } from '../../src/infrastructure/openapi/openapi';

describe('reporting OpenAPI parity', () => {
  it('documents the reporting route surface', () => {
    const spec = buildOpenApiSpec({ apiPrefix: '/api', apiVersion: 'v1', serviceVersion: '1.0.0' } as never) as any;
    const expected: Record<string, string[]> = {
      '/api/v1/reporting/definitions': ['get', 'post'],
      '/api/v1/reporting/definitions/{id}': ['delete', 'get', 'patch'],
      '/api/v1/reporting/definitions/{id}/execute': ['post'],
      '/api/v1/reporting/executions': ['get'],
      '/api/v1/reporting/executions/{id}': ['get'],
      '/api/v1/reporting/metrics': ['get'],
      '/api/v1/reporting/metrics/{code}': ['get'],
      '/api/v1/reporting/kpis': ['get'],
    };
    for (const [path, methods] of Object.entries(expected)) {
      expect(spec.paths[path]).toBeDefined();
      expect(Object.keys(spec.paths[path]).sort()).toEqual(methods.sort());
    }
    const kpis = spec.paths['/api/v1/reporting/kpis'].get;
    expect(kpis.security).toEqual([{ bearerAuth: [] }]);
    expect(kpis.parameters.map((parameter: { name: string }) => parameter.name)).toEqual(['dateFrom', 'dateTo', 'outletId', 'orderType', 'paymentMethod', 'inventoryItemId', 'supplierId']);
    expect(kpis.responses['200'].content['application/json'].schema.$ref).toBe('#/components/schemas/ReportingKpiResponse');
    expect(kpis.responses['400']).toBeDefined();
    const metricCodes = spec.components.schemas.ReportingKpiResponse.properties.metrics.items.properties.code.enum;
    expect(metricCodes).toHaveLength(16);
  });
});
