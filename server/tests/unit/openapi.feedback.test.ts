import { buildFeedbackOpenApiPaths } from '../../src/infrastructure/openapi/feedback.openapi';

describe('feedback OpenAPI paths', () => {
  it('documents the implemented feedback route families with bearer security', () => {
    const paths = buildFeedbackOpenApiPaths('/api/v1');
    expect(paths['/api/v1/feedback']?.['get']?.security).toEqual([{ bearerAuth: [] }]);
    expect(paths['/api/v1/feedback']?.['post']?.parameters).toEqual([{ name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string', maxLength: 120 } }]);
    expect(paths['/api/v1/feedback/{id}/submit']?.['post']).toBeDefined();
    expect(paths['/api/v1/feedback/{id}/respond']?.['post']).toBeDefined();
    expect(paths['/api/v1/feedback/analytics/summary']?.['get']).toBeDefined();
  });
});
