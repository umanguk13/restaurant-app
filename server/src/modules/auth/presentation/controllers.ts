import { NextFunction, Request, Response } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { createMutationResponse, createSingleResponse } from '../../../shared/http/api-response';
import { createAuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';
import { UserModel } from '../../access/infrastructure/models';
import { SequelizeAuthUserRepository, SequelizeSessionRepository } from '../infrastructure/repositories';
import { createPasswordHasher } from '../infrastructure/password-hasher';
import { createTokenService, parseDurationToSeconds } from '../infrastructure/token-service';
import { createAuthUseCases } from '../application/use-cases';
import { LoginInput, PasswordChangeInput, RefreshInput } from '../domain/entities';
import { AuditAction, AuditDomain, AuditStatus } from '../../audit/domain/entities';

type AuditControllerEvent = {
  action: AuditAction;
  domain: AuditDomain;
  status: AuditStatus;
  organizationId: string;
  workspaceId?: string | null;
  restaurantId?: string | null;
  outletId?: string | null;
  actorType: 'USER' | 'SYSTEM' | 'ANONYMOUS';
  actorUserId?: string | null;
  sessionId?: string | null;
  resourceType?: string | null;
  resourceId?: string | null;
  metadata?: Record<string, unknown> | null;
  beforeState?: unknown;
  afterState?: unknown;
};

function publicUserFromModel(user: UserModel) {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    displayName: user.displayName,
    phone: user.phone,
    status: user.status,
    organizationId: user.organizationId,
  };
}

export function createAuthControllers(databaseManager: DatabaseManager, config: AppConfig) {
  const sequelize = databaseManager.connect();
  if (!sequelize) {
    throw new AppError('DATABASE_ERROR', 'Authentication module requires a configured database.', 503);
  }

  const passwordHasher = createPasswordHasher(config.auth.passwordSaltRounds);
  const tokenService = createTokenService({
    accessSecret: config.auth.accessSecret,
    issuer: config.auth.issuer,
    audience: config.auth.audience,
    accessTokenExpiresIn: config.auth.accessTokenExpiresIn,
  });
  const users = new SequelizeAuthUserRepository();
  const sessions = new SequelizeSessionRepository();
  const auditService = createAuditService(new SequelizeAuditLogRepository());
  const useCases = createAuthUseCases({
    users,
    sessions,
    passwordHasher,
    tokenService,
    accessTokenExpiresInSeconds: parseDurationToSeconds(config.auth.accessTokenExpiresIn),
    refreshTokenExpiresInSeconds: parseDurationToSeconds(config.auth.refreshTokenExpiresIn),
  });

  async function recordAudit(req: Request, event: AuditControllerEvent): Promise<void> {
    try {
      await auditService.record({
        ...event,
        requestId: req.context?.requestId ?? req.requestId ?? null,
        ipAddress: req.ip ?? null,
        userAgent: req.header('user-agent') ?? null,
        scopeType: 'ORGANIZATION',
        scopeId: event.organizationId,
        resourceType: event.resourceType ?? 'SESSION',
        resourceId: event.resourceId ?? event.sessionId ?? null,
      });
    } catch (error) {
      const logger = req.app.get('logger') as { warn?: (...args: unknown[]) => void } | undefined;
      logger?.warn?.({ err: error, requestId: req.requestId }, 'audit record failed');
    }
  }

  return {
    login: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const result = await useCases.login(req.body as LoginInput, { ip: req.ip, userAgent: req.header('user-agent') });
        await recordAudit(req, {
          action: 'LOGIN',
          domain: 'AUTH',
          status: 'SUCCESS',
          organizationId: result.user.organizationId,
          actorType: 'USER',
          actorUserId: result.user.id,
          sessionId: result.sessionId,
          metadata: { loginIdentifier: (req.body as LoginInput).email.trim().toLowerCase() },
        });
        res.status(200).json(createSingleResponse(result));
      } catch (error) {
        try {
          const input = req.body as LoginInput;
          const normalizedEmail = input.email.trim().toLowerCase();
          const matchedUser = await users.findByEmailForAuth(normalizedEmail);
          await recordAudit(req, {
            action: 'LOGIN_FAILED',
            domain: 'AUTH',
            status: 'FAILURE',
            organizationId: matchedUser?.organizationId ?? '00000000-0000-0000-0000-000000000000',
            actorType: 'ANONYMOUS',
            metadata: { loginIdentifier: normalizedEmail },
          });
        } catch {
          // best-effort audit record only
        }
        next(error);
      }
    },
    refresh: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const result = await useCases.refresh(req.body as RefreshInput);
        await recordAudit(req, {
          action: 'TOKEN_REFRESHED',
          domain: 'AUTH',
          status: 'SUCCESS',
          organizationId: result.user.organizationId,
          actorType: 'USER',
          actorUserId: result.user.id,
          sessionId: result.sessionId,
        });
        res.status(200).json(createSingleResponse(result));
      } catch (error) {
        next(error);
      }
    },
    logout: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.context?.authenticatedUserId || !req.context.sessionId || !req.context.organizationId) {
          throw new AppError('UNAUTHORIZED', 'Authentication required.', 401);
        }
        await useCases.logout({
          userId: req.context.authenticatedUserId,
          organizationId: req.context.organizationId,
          sessionId: req.context.sessionId,
          status: 'ACTIVE',
          issuedAt: new Date(),
          expiresAt: new Date(),
        });
        await recordAudit(req, {
          action: 'LOGOUT',
          domain: 'AUTH',
          status: 'SUCCESS',
          organizationId: req.context.organizationId,
          actorType: 'USER',
          actorUserId: req.context.authenticatedUserId,
          sessionId: req.context.sessionId,
          resourceType: 'SESSION',
          resourceId: req.context.sessionId,
        });
        res.status(200).json(createMutationResponse({ revoked: true }, 'Logged out'));
      } catch (error) {
        next(error);
      }
    },
    me: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.context?.authenticatedUserId || !req.context.sessionId || !req.context.organizationId) {
          throw new AppError('UNAUTHORIZED', 'Authentication required.', 401);
        }
        const user = await useCases.me({
          userId: req.context.authenticatedUserId,
          organizationId: req.context.organizationId,
          sessionId: req.context.sessionId,
          status: 'ACTIVE',
          issuedAt: new Date(),
          expiresAt: new Date(),
        });
        res.status(200).json(createSingleResponse(user));
      } catch (error) {
        next(error);
      }
    },
    changePassword: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.context?.authenticatedUserId || !req.context.sessionId || !req.context.organizationId) {
          throw new AppError('UNAUTHORIZED', 'Authentication required.', 401);
        }
        await useCases.changePassword(
          {
            userId: req.context.authenticatedUserId,
            organizationId: req.context.organizationId,
            sessionId: req.context.sessionId,
            status: 'ACTIVE',
            issuedAt: new Date(),
            expiresAt: new Date(),
          },
          req.body as PasswordChangeInput,
        );
        await recordAudit(req, {
          action: 'PASSWORD_CHANGED',
          domain: 'AUTH',
          status: 'SUCCESS',
          organizationId: req.context.organizationId,
          actorType: 'USER',
          actorUserId: req.context.authenticatedUserId,
          sessionId: req.context.sessionId,
          resourceType: 'USER',
          resourceId: req.context.authenticatedUserId,
        });
        res.status(200).json(createMutationResponse({ changed: true }, 'Password updated'));
      } catch (error) {
        next(error);
      }
    },
  };
}
