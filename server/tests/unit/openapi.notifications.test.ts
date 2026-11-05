import { buildOpenApiSpec } from '../../src/infrastructure/openapi/openapi';

describe('notifications OpenAPI parity', () => {
  it('documents all authenticated notification routes, filters, idempotency, and response schemas', () => {
    const spec = buildOpenApiSpec({ apiPrefix: '/api', apiVersion: 'v1', serviceVersion: '1.0.0' } as never) as any;
    const expected: Record<string, string[]> = {
      '/api/v1/notifications': ['get', 'post'],
      '/api/v1/notifications/bulk': ['post'],
      '/api/v1/notifications/unread-count': ['get'],
      '/api/v1/notifications/read-all': ['post'],
      '/api/v1/notifications/{id}': ['get'],
      '/api/v1/notifications/{id}/read': ['post'],
      '/api/v1/notifications/{id}/dismiss': ['post'],
    };
    for (const [path, methods] of Object.entries(expected)) {
      expect(spec.paths[path]).toBeDefined();
      expect(Object.keys(spec.paths[path]).sort()).toEqual(methods.sort());
      for (const method of methods) {
        const operation = spec.paths[path][method];
        expect(operation.security).toEqual([{ bearerAuth: [] }]);
        for (const status of ['400', '401', '403', '404', '409', '500']) {
          expect(operation.responses[status].content['application/json'].schema.$ref).toBe('#/components/schemas/ApiError');
        }
        if (path.includes('{id}')) expect(operation.parameters[0]).toMatchObject({ name: 'id', in: 'path', required: true });
      }
    }
    const list = spec.paths['/api/v1/notifications'].get;
    expect(list.parameters.map((parameter: { name: string }) => parameter.name)).toEqual(['page', 'pageSize', 'status', 'severity', 'category', 'type', 'unreadOnly', 'outletId', 'from', 'to']);
    expect(spec.paths['/api/v1/notifications'].post.parameters[0].name).toBe('Idempotency-Key');
    expect(spec.paths['/api/v1/notifications/bulk'].post.parameters[0].name).toBe('Idempotency-Key');
    for (const [path, schema] of [['/api/v1/notifications', 'CreateNotificationRequest'], ['/api/v1/notifications/bulk', 'CreateBulkNotificationRequest']]) {
      const operation = spec.paths[path].post;
      expect(operation.parameters[0]).toMatchObject({ in: 'header', required: true });
      expect(operation.requestBody.content['application/json'].schema.$ref).toBe(`#/components/schemas/${schema}`);
      expect(operation.responses['201']).toBeDefined();
    }
    expect(list.parameters.find((parameter: { name: string }) => parameter.name === 'pageSize').schema.maximum).toBe(100);
    expect(list.responses['400']).toBeDefined();
    expect(spec.components.schemas.Notification.properties.recipientStatus.enum).toEqual(['UNREAD', 'READ', 'DISMISSED']);
    expect(spec.components.schemas.Notification.properties.type.enum).toHaveLength(15);
    expect(spec.components.schemas.Notification.properties.severity.enum).toEqual(['INFO', 'WARNING', 'CRITICAL']);
    expect(spec.components.schemas.NotificationListResponse.required).toEqual(['items', 'pagination']);
  });
});
