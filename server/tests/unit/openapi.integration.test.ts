import { buildIntegrationOpenApiPaths, buildIntegrationOpenApiSchemas } from '../../src/infrastructure/openapi/integration.openapi';
import { buildOpenApiSpec } from '../../src/infrastructure/openapi/openapi';

describe('integration OpenAPI contract', () => {
  it('documents protected diagnostics and catalog routes', () => {
    const paths = buildIntegrationOpenApiPaths('/api/v1');
    expect(paths['/api/v1/integration/health'].get.security).toEqual([{ bearerAuth: [] }]);
    expect(paths['/api/v1/integration/events/catalog'].get.responses).toHaveProperty('403');
    const schemas = buildIntegrationOpenApiSchemas() as any;
    expect(schemas).toHaveProperty('DomainEventDefinition');
    expect(schemas.IntegrationHealth.properties.realtime.$ref).toBe('#/components/schemas/RealtimeDiagnostics');
    expect(schemas.RealtimeDiagnostics.properties.activeConnections.type).toBe('integer');
    expect(schemas.IntegrationHealth.properties.redis.$ref).toBe('#/components/schemas/RedisDiagnostics');
    expect(schemas.RedisDiagnostics.properties.status.enum).toEqual(['DISABLED', 'READY', 'UNAVAILABLE', 'DEGRADED']);
    expect(paths['/api/v1/integration/aggregators/webhooks/{provider}/{accountReference}'].post.security).toEqual([]);
    expect(paths['/api/v1/integration/aggregators'].post.summary).toContain('aggregator-integrations.CREATE.RESTAURANT');
    expect(schemas.AggregatorMapping.properties).not.toHaveProperty('credentialReference');
    expect(schemas.AggregatorEvent.properties).not.toHaveProperty('normalizedOrder');
    expect(schemas.AggregatorEvent.properties).toHaveProperty('outletId');
    expect(schemas.AggregatorEvent.properties).toHaveProperty('externalAccountReference');
    expect(schemas.AggregatorEvent.properties).toHaveProperty('updatedAt');
    expect(schemas.AggregatorEventPage.properties.data.items.$ref).toBe('#/components/schemas/AggregatorEvent');
  });

  it('documents safe Redis liveness and degraded readiness semantics', () => {
    const spec = buildOpenApiSpec({ apiPrefix: '/api', apiVersion: 'v1', serviceVersion: '1.0.0' } as never);
    expect(spec.paths['/api/v1/health'].get.responses[200].description).toContain('Redis');
    expect(spec.paths['/api/v1/health/readiness'].get.responses[200].description).toContain('Redis may be disabled or degraded');
  });
});