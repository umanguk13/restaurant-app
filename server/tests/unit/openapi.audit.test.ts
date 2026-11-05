import { buildOpenApiSpec } from '../../src/infrastructure/openapi/openapi';
import { AppConfig } from '../../src/config/app.config';

function createConfig(): AppConfig {
  return {
    serviceName: 'restaurant-api',
    serviceVersion: '1.0.0',
    environment: 'test',
    host: '127.0.0.1',
    port: 3000,
    apiPrefix: '/api',
    apiVersion: 'v1',
    corsOrigin: ['http://localhost:4200'],
    corsCredentials: true,
    jsonBodyLimit: '1mb',
    swaggerEnabled: false,
    logLevel: 'silent',
    auth: {
      passwordSaltRounds: 12,
      accessSecret: 'replace-with-a-long-random-string-at-least-32-chars',
      refreshSecret: 'replace-with-a-long-random-string-at-least-32-chars',
      issuer: 'restaurant-api',
      audience: 'restaurant-web',
      accessTokenExpiresIn: '15m',
      refreshTokenExpiresIn: '30d',
    },
    database: {
      enabled: false,
      poolMax: 5,
      idleTimeoutMillis: 1000,
      connectionTimeoutMillis: 1000,
    },
  };
}

describe('openapi audit contract', () => {
  it('documents the audit list and detail endpoints with canonical schemas', () => {
    const spec = buildOpenApiSpec(createConfig());
    const auditList = spec.paths['/api/v1/audit-logs'];
    const auditDetail = spec.paths['/api/v1/audit-logs/{id}'];

    expect(auditList).toBeDefined();
    expect(auditDetail).toBeDefined();
    expect(auditList?.security).toEqual([{ bearerAuth: [] }]);
    expect(auditDetail?.security).toEqual([{ bearerAuth: [] }]);

    const listParams = (auditList as any).get.parameters.map((parameter: { $ref: string }) => spec.components.parameters[parameter.$ref.split('/').pop() as keyof typeof spec.components.parameters].name);
    expect(listParams).toEqual([
      'organizationId',
      'workspaceId',
      'restaurantId',
      'outletId',
      'actorUserId',
      'domain',
      'action',
      'status',
      'resourceType',
      'resourceId',
      'requestId',
      'fromDate',
      'toDate',
      'page',
      'pageSize',
      'sortBy',
      'sortOrder',
    ]);

    expect((auditDetail as any).get.parameters.map((parameter: { $ref: string }) => spec.components.parameters[parameter.$ref.split('/').pop() as keyof typeof spec.components.parameters].name)).toEqual(['id']);

    expect(spec.components.parameters.AuditOrganizationId.name).toBe('organizationId');
    expect(spec.components.parameters.AuditSortBy.schema.enum).toEqual(['createdAt']);

    expect((auditList as any).get.responses[200].content['application/json'].schema.$ref).toBe('#/components/schemas/AuditLogListResponse');
    expect((auditDetail as any).get.responses[200].content['application/json'].schema.$ref).toBe('#/components/schemas/AuditLogResponse');
    expect((auditList as any).get.responses[400].content['application/json'].schema.$ref).toBe('#/components/schemas/ApiError');
    expect((auditDetail as any).get.responses[404].content['application/json'].schema.$ref).toBe('#/components/schemas/ApiError');

    const auditLogSchema = spec.components.schemas.AuditLog;
    expect(auditLogSchema.properties).toEqual(expect.objectContaining({
      id: expect.anything(),
      organizationId: expect.anything(),
      workspaceId: expect.anything(),
      restaurantId: expect.anything(),
      outletId: expect.anything(),
      actorUserId: expect.anything(),
      sessionId: expect.anything(),
      requestId: expect.anything(),
      action: expect.anything(),
      domain: expect.anything(),
      resourceType: expect.anything(),
      resourceId: expect.anything(),
      scope: expect.anything(),
      status: expect.anything(),
      ipAddress: expect.anything(),
      userAgent: expect.anything(),
      metadata: expect.anything(),
      beforeState: expect.anything(),
      afterState: expect.anything(),
      createdAt: expect.anything(),
    }));

    expect(auditLogSchema.properties.action.enum).toEqual([
      'CREATE',
      'UPDATE',
      'DELETE',
      'READ',
      'LOGIN',
      'LOGOUT',
      'LOGIN_FAILED',
      'PASSWORD_CHANGED',
      'TOKEN_REFRESHED',
      'ROLE_ASSIGNED',
      'ROLE_REMOVED',
      'PERMISSION_GRANTED',
      'PERMISSION_REVOKED',
      'AUTHORIZATION_DENIED',
      'EXPORT',
      'IMPORT',
      'CONFIG_CHANGED',
    ]);
    expect(auditLogSchema.properties.domain.enum).toContain('AUTH');
    expect(auditLogSchema.properties.status.enum).toEqual(['SUCCESS', 'FAILURE', 'DENIED']);
    expect(spec.components.schemas.AuditLogListResponse.properties.pagination.$ref).toBe('#/components/schemas/Pagination');
    expect(spec.components.securitySchemes.bearerAuth).toEqual({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' });
  });
});
