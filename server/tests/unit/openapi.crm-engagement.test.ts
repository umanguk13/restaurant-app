import { buildCrmEngagementOpenApiPaths } from '../../src/infrastructure/openapi/crm-engagement.openapi';

describe('CRM engagement OpenAPI paths', () => {
  it('documents protected CRM routes and idempotency for commands', () => {
    const paths = buildCrmEngagementOpenApiPaths('/api/v1');
    expect(paths['/api/v1/crm/segments']?.post?.security).toEqual([{ bearerAuth: [] }]);
    expect(paths['/api/v1/crm/segments']?.post?.parameters?.[0]).toMatchObject({ name: 'Idempotency-Key', required: true });
    expect(paths['/api/v1/crm/campaigns/{id}/prepare']?.post).toBeDefined();
    expect(paths['/api/v1/crm/customers/{customerId}/preferences']?.put).toBeDefined();
    expect(paths['/api/v1/crm/analytics/engagement']?.get).toBeDefined();
  });
});
