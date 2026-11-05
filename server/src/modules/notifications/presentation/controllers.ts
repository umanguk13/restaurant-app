import { NextFunction, Request, Response } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { createMutationResponse, createSingleResponse } from '../../../shared/http/api-response';
import { createAuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';
import { NotificationActor } from '../domain/entities';
import { createNotificationUseCases } from '../application/use-cases';

function actor(req: Request): NotificationActor {
  if (!req.context?.organizationId || !req.context.workspaceId || !req.context.restaurantId || !req.context.authenticatedUserId) {
    throw new AppError('UNAUTHORIZED', 'Authentication and restaurant context are required.', 401);
  }
  return { organizationId: req.context.organizationId, workspaceId: req.context.workspaceId, restaurantId: req.context.restaurantId, authenticatedUserId: req.context.authenticatedUserId, canReadRestaurantNotifications: req.canReadRestaurantNotifications, sessionId: req.context.sessionId, requestId: req.context.requestId ?? req.requestId, ipAddress: req.ip, userAgent: req.header('user-agent') };
}

export function createNotificationsControllers(dependencies: { databaseManager: DatabaseManager; config: AppConfig }) {
  const sequelize = dependencies.databaseManager.connect();
  if (!sequelize) throw new AppError('DATABASE_ERROR', 'Notifications requires a configured database.', 503);
  const useCases = createNotificationUseCases({ sequelize, audit: createAuditService(new SequelizeAuditLogRepository()) });
  const idempotencyKey = (req: Request): string => {
    const value = req.header('Idempotency-Key')?.trim();
    if (!value) throw new AppError('VALIDATION_ERROR', 'Idempotency-Key header is required.', 400);
    return value;
  };
  const outlets = (req: Request): string[] => req.visibleNotificationOutletIds ?? [];
  return {
    list: async (req: Request, res: Response, next: NextFunction) => { try { const result = await useCases.listNotifications(actor(req), req.query as never, outlets(req)); res.json({ items: result.data, pagination: result.pagination }); } catch (error) { next(error); } },
    get: async (req: Request, res: Response, next: NextFunction) => { try { res.json(createSingleResponse(await useCases.getNotification(actor(req), req.params['id']!, outlets(req)))); } catch (error) { next(error); } },
    create: async (req: Request, res: Response, next: NextFunction) => { try { res.status(201).json(createMutationResponse(await useCases.createNotification(actor(req), { ...req.body, idempotencyKey: idempotencyKey(req) }), 'Notification created')); } catch (error) { next(error); } },
    createForUsers: async (req: Request, res: Response, next: NextFunction) => { try { res.status(201).json(createMutationResponse(await useCases.createNotificationForUsers(actor(req), { ...req.body, idempotencyKey: idempotencyKey(req) }), 'Notifications created')); } catch (error) { next(error); } },
    read: async (req: Request, res: Response, next: NextFunction) => { try { res.json(createMutationResponse(await useCases.markRead(actor(req), req.params['id']!, outlets(req)), 'Notification marked read')); } catch (error) { next(error); } },
    dismiss: async (req: Request, res: Response, next: NextFunction) => { try { res.json(createMutationResponse(await useCases.dismiss(actor(req), req.params['id']!, outlets(req)), 'Notification dismissed')); } catch (error) { next(error); } },
    readAll: async (req: Request, res: Response, next: NextFunction) => { try { res.json(createMutationResponse(await useCases.markAllRead(actor(req), typeof req.query['outletId'] === 'string' ? req.query['outletId'] : null, outlets(req)), 'Notifications marked read')); } catch (error) { next(error); } },
    unreadCount: async (req: Request, res: Response, next: NextFunction) => { try { res.json(createSingleResponse(await useCases.unreadCount(actor(req), outlets(req), typeof req.query['outletId'] === 'string' ? req.query['outletId'] : null))); } catch (error) { next(error); } },
  };
}
