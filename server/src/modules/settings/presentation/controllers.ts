import { NextFunction, Request, Response } from 'express';
import { createMutationResponse, createSingleResponse } from '../../../shared/http/api-response';
import { createAuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';
import { SettingsScope } from '../domain/entities';
import { createSettingsUseCases } from '../application/use-cases';
import { SettingsRepository } from '../domain/repositories';
import { Sequelize } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';

type SettingsScopeResolver = (req: Request) => Promise<SettingsScope | null>;

export function createSettingsControllers(repository: SettingsRepository, resolveScope: SettingsScopeResolver, sequelize: Sequelize) {
  const useCases = createSettingsUseCases(repository);
  const audit = createAuditService(new SequelizeAuditLogRepository());

  async function auditMutation(req: Request, scope: SettingsScope, key: string, resourceId: string | null, action: 'CREATE' | 'UPDATE' | 'DELETE', before: boolean | null, after: boolean | null, transaction: import('sequelize').Transaction): Promise<void> {
    await audit.record({
      domain: 'SETTINGS',
      action,
      status: 'SUCCESS',
      organizationId: scope.organizationId,
      workspaceId: scope.workspaceId ?? null,
      restaurantId: scope.restaurantId ?? null,
      outletId: scope.outletId ?? null,
      actorType: req.context?.authenticatedUserId ? 'USER' : 'ANONYMOUS',
      actorUserId: req.context?.authenticatedUserId ?? null,
      sessionId: req.context?.sessionId ?? null,
      resourceType: 'SCOPED_SETTING',
      resourceId,
      scopeType: scope.scopeType,
      scopeId: scope.scopeId,
      requestId: req.context?.requestId ?? req.requestId ?? null,
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
      metadata: { key, scopeType: scope.scopeType },
      beforeState: before === null ? null : { value: before },
      afterState: after === null ? null : { value: after },
    }, { transaction });
  }

  async function getScope(req: Request): Promise<SettingsScope> {
    const scope = await resolveScope(req);
    if (!scope) {
      throw new AppError('NOT_FOUND', 'Settings scope not found.', 404);
    }
    return scope;
  }

  return {
    list: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const scope = await getScope(req);
        res.status(200).json(createSingleResponse(await useCases.get(scope)));
      } catch (error) {
        next(error);
      }
    },
    update: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const scope = await getScope(req);
        const key = req.params['key'];
        const settings = await sequelize.transaction(async (transaction) => {
          const before = await repository.find(scope.scopeType, scope.scopeId, key, transaction);
          const updated = await useCases.save(scope, key, req.body.value as boolean, transaction);
          const saved = await repository.find(scope.scopeType, scope.scopeId, key, transaction);
          await auditMutation(req, scope, key, saved?.id ?? before?.id ?? null, before ? 'UPDATE' : 'CREATE', before?.value ?? null, req.body.value as boolean, transaction);
          return updated;
        });
        res.status(200).json(createMutationResponse(settings, 'Setting saved'));
      } catch (error) {
        next(error);
      }
    },
    reset: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const scope = await getScope(req);
        const key = req.params['key'];
        const settings = await sequelize.transaction(async (transaction) => {
          const before = await repository.find(scope.scopeType, scope.scopeId, key, transaction);
          const reset = await useCases.reset(scope, key, transaction);
          if (before) await auditMutation(req, scope, key, before.id, 'DELETE', before.value, null, transaction);
          return reset;
        });
        res.status(200).json(createMutationResponse(settings, 'Setting reset to its inherited value'));
      } catch (error) {
        next(error);
      }
    },
  };
}
