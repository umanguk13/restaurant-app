import express, { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { createErrorMiddleware } from '../../src/middleware/error.middleware';
import { createAuthorizationMiddleware } from '../../src/modules/authorization';
import { AuditLogModel } from '../../src/modules/audit/infrastructure/models';
import { SequelizeAuditLogRepository } from '../../src/modules/audit/infrastructure/repositories';

describe('authorization audit logging', () => {
  it('logs audit persistence failures while still denying access', async () => {
    const warn = jest.fn();
    const service = {
      can: jest.fn().mockResolvedValue({ allowed: false, denialReason: 'FORBIDDEN' }),
    };
    const createSpy = jest.spyOn(SequelizeAuditLogRepository.prototype, 'create').mockRejectedValue(new Error('audit write failed'));
    (AuditLogModel as any).sequelize = {};

    const app = express();
    app.set('logger', { warn });
    app.use((req: Request, _res: Response, next: NextFunction) => {
      req.context = {
        authenticatedUserId: 'user-1',
        organizationId: 'org-1',
        sessionId: 'session-1',
        requestId: 'request-1',
      } as never;
      next();
    });
    app.get('/denied', createAuthorizationMiddleware(service as never, {
      capability: { domain: 'users', action: 'READ', scope: 'ORGANIZATION' },
      resolveScope: () => ({ scopeType: 'ORGANIZATION', scopeId: 'org-1' }),
    }), (_req: Request, res: Response) => res.status(200).json({ ok: true }));
    app.use(createErrorMiddleware({ error: jest.fn(), warn } as never));

    const response = await request(app).get('/denied');

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(warn).toHaveBeenCalled();
    expect(createSpy).toHaveBeenCalled();

    const auditInput = createSpy.mock.calls[0]?.[0] as any;
    expect(auditInput).toEqual(expect.objectContaining({
      action: 'AUTHORIZATION_DENIED',
      domain: 'AUTHORIZATION',
      status: 'DENIED',
      organizationId: 'org-1',
      actorUserId: 'user-1',
      sessionId: 'session-1',
      requestId: 'request-1',
      resourceType: 'users:READ',
      resourceId: 'org-1',
      scopeType: 'ORGANIZATION',
      scopeId: 'org-1',
      metadata: {
        reason: 'FORBIDDEN',
        capability: { domain: 'users', action: 'READ', scope: 'ORGANIZATION' },
      },
    }));
    expect(JSON.stringify(auditInput)).not.toContain('Bearer');

    createSpy.mockRestore();
  });
});
