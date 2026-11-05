import { NextFunction, Request, Response } from 'express';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { createAuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';
import { SequelizeOrderRepository } from '../../orders/infrastructure/repositories';
import { SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';
import { createCustomerUseCases, CustomerActor } from '../application/use-cases';
import { SequelizeCustomerAddressRepository, SequelizeCustomerNumberRepository, SequelizeCustomerRepository } from '../infrastructure/repositories';
import { createListResponse, createMutationResponse, createSingleResponse } from '../../../shared/http/api-response';
import { AppError } from '../../../shared/errors/app-error';

function number(value: unknown, fallback: number): number { const parsed = typeof value === 'string' ? Number(value) : value; return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : fallback; }

export function createCustomerControllers(databaseManager: DatabaseManager, _config: AppConfig) {
  const sequelize = databaseManager.connect();
  if (!sequelize) throw new AppError('DATABASE_ERROR', 'Customers module requires a configured database.', 503);
  const useCases = createCustomerUseCases({ sequelize, customers: new SequelizeCustomerRepository(), addresses: new SequelizeCustomerAddressRepository(), numbers: new SequelizeCustomerNumberRepository(), restaurants: new SequelizeRestaurantRepository(), workspaces: new SequelizeWorkspaceRepository(), outlets: new SequelizeOutletRepository(), audit: createAuditService(new SequelizeAuditLogRepository()), orders: new SequelizeOrderRepository() });
  function actor(req: Request): CustomerActor {
    if (!req.context?.restaurantId) throw new AppError('VALIDATION_ERROR', 'Restaurant context is required.', 400, { headers: ['x-restaurant-id'] });
    return { organizationId: req.context.organizationId ?? null, workspaceId: req.context.workspaceId ?? null, restaurantId: req.context.restaurantId, authenticatedUserId: req.context.authenticatedUserId ?? null, sessionId: req.context.sessionId ?? null, requestId: req.context.requestId ?? req.requestId ?? null, ipAddress: req.ip ?? null, userAgent: req.header('user-agent') ?? null };
  }
  return {
    list: async (req: Request, res: Response, next: NextFunction) => { try { const current = actor(req); const result = await useCases.listCustomers(current.restaurantId, { ...req.query, page: number(req.query['page'], 1), pageSize: number(req.query['pageSize'], 20) } as never); res.status(200).json(createListResponse(result.data, result.pagination)); } catch (error) { next(error); } },
    get: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createSingleResponse(await useCases.getCustomer(req.params['customerId'], actor(req)))); } catch (error) { next(error); } },
    create: async (req: Request, res: Response, next: NextFunction) => { try { res.status(201).json(createMutationResponse(await useCases.createCustomer(req.body, actor(req)), 'Customer created')); } catch (error) { next(error); } },
    update: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createMutationResponse(await useCases.updateCustomer(req.params['customerId'], req.body, actor(req)), 'Customer updated')); } catch (error) { next(error); } },
    deactivate: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createMutationResponse(await useCases.deactivateCustomer(req.params['customerId'], actor(req)), 'Customer deactivated')); } catch (error) { next(error); } },
    listAddresses: async (req: Request, res: Response, next: NextFunction) => { try { const data = await useCases.listAddresses(req.params['customerId'], actor(req)); res.status(200).json(createListResponse(data, { page: 1, pageSize: data.length || 1, total: data.length, totalPages: 1 })); } catch (error) { next(error); } },
    getAddress: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createSingleResponse(await useCases.getAddress(req.params['customerId'], req.params['addressId'], actor(req)))); } catch (error) { next(error); } },
    createAddress: async (req: Request, res: Response, next: NextFunction) => { try { res.status(201).json(createMutationResponse(await useCases.createAddress(req.params['customerId'], req.body, actor(req)), 'Address created')); } catch (error) { next(error); } },
    updateAddress: async (req: Request, res: Response, next: NextFunction) => { try { res.status(200).json(createMutationResponse(await useCases.updateAddress(req.params['customerId'], req.params['addressId'], req.body, actor(req)), 'Address updated')); } catch (error) { next(error); } },
    deleteAddress: async (req: Request, res: Response, next: NextFunction) => { try { await useCases.deleteAddress(req.params['customerId'], req.params['addressId'], actor(req)); res.status(200).json(createMutationResponse({ ok: true }, 'Address deleted')); } catch (error) { next(error); } },
    listOrders: async (req: Request, res: Response, next: NextFunction) => { try { const result = await useCases.listOrders(req.params['customerId'], actor(req), { ...req.query, page: number(req.query['page'], 1), pageSize: number(req.query['pageSize'], 20) } as never); res.status(200).json(createListResponse(result.data, result.pagination)); } catch (error) { next(error); } },
  };
}
