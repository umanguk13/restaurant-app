import { NextFunction, Request, Response } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { createAuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';
import { SequelizeCustomerRepository } from '../../customers/infrastructure/repositories';
import { SequelizeOrderRepository } from '../../orders/infrastructure/repositories';
import { SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';
import { createLoyaltyUseCases, LoyaltyActor } from '../application/use-cases';
import { SequelizeLoyaltyAccountNumberRepository, SequelizeLoyaltyAccountRepository, SequelizeLoyaltyProgramRepository, SequelizeLoyaltyRewardRepository, SequelizeLoyaltyTransactionRepository } from '../infrastructure/repositories';
import { createListResponse, createMutationResponse, createSingleResponse } from '../../../shared/http/api-response';
import { AppError } from '../../../shared/errors/app-error';
function num(v: unknown, fallback: number) { const n = typeof v === 'string' ? Number(v) : v; return typeof n === 'number' && Number.isFinite(n) ? n : fallback; }
export function createLoyaltyControllers(db: DatabaseManager, _config: AppConfig) {
  const sequelize = db.connect(); if (!sequelize) throw new AppError('DATABASE_ERROR', 'Loyalty module requires a configured database.', 503);
  const useCases = createLoyaltyUseCases({ sequelize, programs: new SequelizeLoyaltyProgramRepository(), accounts: new SequelizeLoyaltyAccountRepository(), transactions: new SequelizeLoyaltyTransactionRepository(), rewards: new SequelizeLoyaltyRewardRepository(), numbers: new SequelizeLoyaltyAccountNumberRepository(), customers: new SequelizeCustomerRepository(), restaurants: new SequelizeRestaurantRepository(), workspaces: new SequelizeWorkspaceRepository(), orders: new SequelizeOrderRepository(), audit: createAuditService(new SequelizeAuditLogRepository()) });
  const actor = (req: Request): LoyaltyActor => { if (!req.context?.restaurantId) throw new AppError('VALIDATION_ERROR', 'Restaurant context is required.', 400); return { organizationId: req.context.organizationId, workspaceId: req.context.workspaceId, restaurantId: req.context.restaurantId, authenticatedUserId: req.context.authenticatedUserId, sessionId: req.context.sessionId, requestId: req.context.requestId ?? req.requestId, ipAddress: req.ip, userAgent: req.header('user-agent') }; };
  return {
    listPrograms: async (req: Request, res: Response, next: NextFunction) => { try { const a = actor(req); const r = await useCases.listPrograms(a.restaurantId, { ...req.query, page: num(req.query['page'], 1), pageSize: num(req.query['pageSize'], 20) } as never); res.json(createListResponse(r.data, r.pagination)); } catch (e) { next(e); } },
    createProgram: async (req: Request, res: Response, next: NextFunction) => { try { res.status(201).json(createMutationResponse(await useCases.createProgram(req.body, actor(req)), 'Loyalty program created')); } catch (e) { next(e); } },
    updateProgram: async (req: Request, res: Response, next: NextFunction) => { try { res.json(createMutationResponse(await useCases.updateProgram(req.params['programId'], req.body, actor(req)), 'Loyalty program updated')); } catch (e) { next(e); } },
    listAccounts: async (req: Request, res: Response, next: NextFunction) => { try { const a = actor(req); const r = await useCases.listAccounts(a.restaurantId, { ...req.query, page: num(req.query['page'], 1), pageSize: num(req.query['pageSize'], 20) } as never); res.json(createListResponse(r.data, r.pagination)); } catch (e) { next(e); } },
    createAccount: async (req: Request, res: Response, next: NextFunction) => { try { res.status(201).json(createMutationResponse(await useCases.createAccount(req.body, actor(req)), 'Loyalty account created')); } catch (e) { next(e); } },
    getAccount: async (req: Request, res: Response, next: NextFunction) => { try { res.json(createSingleResponse(await useCases.getAccount(req.params['accountId'], actor(req)))); } catch (e) { next(e); } },
    updateAccount: async (req: Request, res: Response, next: NextFunction) => { try { res.json(createMutationResponse(await useCases.updateAccount(req.params['accountId'], req.body, actor(req)), 'Loyalty account updated')); } catch (e) { next(e); } },
    closeAccount: async (req: Request, res: Response, next: NextFunction) => { try { res.json(createMutationResponse(await useCases.closeAccount(req.params['accountId'], actor(req)), 'Loyalty account closed')); } catch (e) { next(e); } },
    listTransactions: async (req: Request, res: Response, next: NextFunction) => { try { const r = await useCases.listTransactions(req.params['accountId'], { ...req.query, page: num(req.query['page'], 1), pageSize: num(req.query['pageSize'], 20) } as never, actor(req)); res.json(createListResponse(r.data, r.pagination)); } catch (e) { next(e); } },
    earn: async (req: Request, res: Response, next: NextFunction) => { try { res.status(201).json(createMutationResponse(await useCases.earnPoints(req.params['accountId'], req.body.points, actor(req), 'MANUAL', req.body.referenceId ?? null, req.body.description), 'Points earned')); } catch (e) { next(e); } },
    redeem: async (req: Request, res: Response, next: NextFunction) => { try { res.status(201).json(createMutationResponse(await useCases.redeemPoints(req.params['accountId'], req.body.points, actor(req), req.body.referenceId ?? null), 'Points redeemed')); } catch (e) { next(e); } },
    adjust: async (req: Request, res: Response, next: NextFunction) => { try { res.status(201).json(createMutationResponse(await useCases.adjustPoints(req.params['accountId'], req.body.points, actor(req), req.body.description), 'Points adjusted')); } catch (e) { next(e); } },
    reverseTransaction: async (req: Request, res: Response, next: NextFunction) => { try { res.status(201).json(createMutationResponse(await useCases.reverseTransaction(req.params['transactionId'], actor(req), req.body.reason ?? undefined), 'Transaction reversed')); } catch (e) { next(e); } },
    earnOrder: async (req: Request, res: Response, next: NextFunction) => { try { res.status(201).json(createMutationResponse(await useCases.earnPointsForOrder(req.params['orderId'], actor(req)), 'Order points earned')); } catch (e) { next(e); } },
    listRewards: async (req: Request, res: Response, next: NextFunction) => { try { const a = actor(req); const r = await useCases.listRewards(a.restaurantId, { ...req.query, page: num(req.query['page'], 1), pageSize: num(req.query['pageSize'], 20) } as never); res.json(createListResponse(r.data, r.pagination)); } catch (e) { next(e); } },
    getReward: async (req: Request, res: Response, next: NextFunction) => { try { res.json(createSingleResponse(await useCases.getReward(req.params['rewardId'], actor(req)))); } catch (e) { next(e); } },
    createReward: async (req: Request, res: Response, next: NextFunction) => { try { res.status(201).json(createMutationResponse(await useCases.createReward(req.body, actor(req)), 'Loyalty reward created')); } catch (e) { next(e); } },
    updateReward: async (req: Request, res: Response, next: NextFunction) => { try { res.json(createMutationResponse(await useCases.updateReward(req.params['rewardId'], req.body, actor(req)), 'Loyalty reward updated')); } catch (e) { next(e); } },
    deactivateReward: async (req: Request, res: Response, next: NextFunction) => { try { res.json(createMutationResponse(await useCases.deactivateReward(req.params['rewardId'], actor(req)), 'Loyalty reward deactivated')); } catch (e) { next(e); } },
  };
}
