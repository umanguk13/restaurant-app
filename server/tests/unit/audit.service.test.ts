import { createAuditService } from '../../src/modules/audit/application/audit-service';

describe('audit service', () => {
  it('sanitizes nested sensitive values before persistence', async () => {
    const create = jest.fn().mockResolvedValue({ id: 'audit-1' });
    const service = createAuditService({ create } as any);

    await service.record({
      organizationId: 'org-1',
      scopeType: 'ORGANIZATION',
      scopeId: 'org-1',
      actorType: 'USER',
      actorUserId: 'user-1',
      sessionId: 'session-1',
      requestId: 'request-1',
      action: 'UPDATE',
      domain: 'ACCESS',
      resourceType: 'USER',
      resourceId: 'user-1',
      status: 'SUCCESS',
      ipAddress: '127.0.0.1',
      userAgent: 'jest',
      metadata: {
        keep: true,
        password: 'secret',
        sessionToken: 'session-secret',
        qrToken: 'qr-secret',
        authorization: 'Bearer token',
        cookie: 'session=abc',
        nested: {
          token: 'abc',
          headers: {
            authorization: 'Bearer nested',
            'set-cookie': 'sid=abc',
            keep: 'ok',
          },
          items: [
            {
              clientSecret: 'hidden',
              keep: 'value',
            },
          ],
        },
      },
      beforeState: {
        passwordHash: 'hash',
        child: [{ jwt: 'eyJhbGciOi' }],
      },
      afterState: {
        refreshToken: 'refresh-secret',
        nested: [{ apiKey: 'api-secret', keep: 'visible' }],
      },
    } as any);

    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      metadata: {
        keep: true,
        nested: {
          headers: {
            keep: 'ok',
          },
          items: [
            {
              keep: 'value',
            },
          ],
        },
      },
      beforeState: {
        child: [
          {},
        ],
      },
      afterState: {
        nested: [
          {
            keep: 'visible',
          },
        ],
      },
    }), undefined);
  });

  it('rejects oversized metadata payloads', async () => {
    const create = jest.fn();
    const service = createAuditService({ create } as any);

    await expect(service.record({
      organizationId: 'org-1',
      scopeType: 'ORGANIZATION',
      scopeId: 'org-1',
      actorType: 'SYSTEM',
      action: 'CREATE',
      domain: 'SYSTEM',
      status: 'SUCCESS',
      metadata: { payload: 'x'.repeat(9000) },
    } as any)).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });

    expect(create).not.toHaveBeenCalled();
  });
});
