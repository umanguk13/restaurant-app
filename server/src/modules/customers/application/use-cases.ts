import { Transaction } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { AuditService } from '../../audit/application/audit-service';
import { OrderRepository } from '../../orders/domain/repositories';
import { OutletRepository, RestaurantRepository, WorkspaceRepository } from '../../tenancy/domain/repositories';
import { Customer, CustomerAddressCreateInput, CustomerAddressUpdateInput, CustomerCreateInput, CustomerListQuery, CustomerUpdateInput } from '../domain/entities';
import { CustomerAddressRepository, CustomerNumberRepository, CustomerRepository } from '../domain/repositories';

export interface CustomerUseCaseDependencies {
  sequelize: { transaction<T>(handler: (transaction: Transaction) => Promise<T>): Promise<T> };
  customers: CustomerRepository;
  addresses: CustomerAddressRepository;
  numbers: CustomerNumberRepository;
  restaurants: RestaurantRepository;
  workspaces: WorkspaceRepository;
  outlets: OutletRepository;
  audit: AuditService;
  orders?: OrderRepository;
}

export interface CustomerActor {
  organizationId?: string | null;
  workspaceId?: string | null;
  restaurantId: string;
  authenticatedUserId?: string | null;
  sessionId?: string | null;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

function validation(message: string, details?: Record<string, string[]>): never { throw new AppError('VALIDATION_ERROR', message, 400, details ?? {}); }
function normalizeEmail(value?: string | null): string | null { return value?.trim().toLowerCase() || null; }
function normalizePhone(value?: string | null): string | null { return value?.trim() || null; }

export function createCustomerUseCases(dependencies: CustomerUseCaseDependencies) {
  async function getCustomerOrThrow(id: string): Promise<Customer> { const customer = await dependencies.customers.findById(id); if (!customer) throw new AppError('NOT_FOUND', 'Customer not found.', 404); return customer; }
  async function assertCustomerScope(id: string, restaurantId: string): Promise<Customer> { const customer = await getCustomerOrThrow(id); if (customer.restaurantId !== restaurantId) throw new AppError('NOT_FOUND', 'Customer not found.', 404); return customer; }
  async function audit(actor: CustomerActor, input: { action: 'CREATE' | 'UPDATE' | 'DELETE'; resourceType: string; resourceId: string; restaurantId: string; beforeState?: unknown; afterState?: unknown; metadata?: Record<string, unknown> }, transaction: Transaction): Promise<void> {
    await dependencies.audit.record({ organizationId: actor.organizationId ?? '', workspaceId: actor.workspaceId ?? null, restaurantId: input.restaurantId, outletId: null, actorType: actor.authenticatedUserId ? 'USER' : 'SYSTEM', actorUserId: actor.authenticatedUserId ?? null, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: input.action, domain: 'CUSTOMER', resourceType: input.resourceType, resourceId: input.resourceId, scopeType: 'RESTAURANT', scopeId: input.restaurantId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, metadata: input.metadata ?? null, beforeState: input.beforeState, afterState: input.afterState }, { transaction });
  }

  return {
    listCustomers: (restaurantId: string, query: CustomerListQuery) => dependencies.customers.list(restaurantId, query),
    getCustomer: (id: string, actor: CustomerActor) => assertCustomerScope(id, actor.restaurantId),
    createCustomer: async (input: CustomerCreateInput, actor: CustomerActor) => dependencies.sequelize.transaction(async (transaction) => {
      const restaurant = await dependencies.restaurants.findById(actor.restaurantId, transaction);
      if (!restaurant) throw new AppError('NOT_FOUND', 'Restaurant not found.', 404);
      const workspace = await dependencies.workspaces.findById(restaurant.workspaceId, transaction);
      if (!workspace || workspace.organizationId !== actor.organizationId) throw new AppError('FORBIDDEN', 'Customer scope is not authorized.', 403);
      const customerNumber = await dependencies.numbers.allocateNextNumber({ restaurantId: restaurant.id, prefix: 'CUS-', startingNumber: 1 }, transaction);
      const created = await dependencies.customers.create({ ...input, phone: normalizePhone(input.phone), email: normalizeEmail(input.email), organizationId: workspace.organizationId, workspaceId: workspace.id, restaurantId: restaurant.id, customerNumber }, transaction);
      if (process.env.NODE_ENV === 'test' && process.env.CUSTOMERS_FORCE_CREATE_FAILURE === '1') throw new AppError('DATABASE_ERROR', 'Forced Customer creation failure.', 503);
      await audit(actor, { action: 'CREATE', resourceType: 'CUSTOMER', resourceId: created.id, restaurantId: created.restaurantId, afterState: created, metadata: { customerNumber: created.customerNumber } }, transaction);
      return created;
    }),
    updateCustomer: async (id: string, input: CustomerUpdateInput, actor: CustomerActor) => dependencies.sequelize.transaction(async (transaction) => {
      const current = await assertCustomerScope(id, actor.restaurantId);
      const updated = await dependencies.customers.update(id, { ...input, phone: input.phone === undefined ? undefined : normalizePhone(input.phone), email: input.email === undefined ? undefined : normalizeEmail(input.email) }, transaction);
      if (!updated) throw new AppError('NOT_FOUND', 'Customer not found.', 404);
      await audit(actor, { action: 'UPDATE', resourceType: 'CUSTOMER', resourceId: id, restaurantId: current.restaurantId, beforeState: current, afterState: updated }, transaction);
      return updated;
    }),
    deactivateCustomer: async (id: string, actor: CustomerActor) => dependencies.sequelize.transaction(async (transaction) => {
      const current = await assertCustomerScope(id, actor.restaurantId);
      const updated = await dependencies.customers.update(id, { status: 'INACTIVE' }, transaction);
      if (!updated) throw new AppError('NOT_FOUND', 'Customer not found.', 404);
      await audit(actor, { action: 'DELETE', resourceType: 'CUSTOMER', resourceId: id, restaurantId: current.restaurantId, beforeState: current, afterState: updated }, transaction);
      return updated;
    }),
    listAddresses: async (customerId: string, actor: CustomerActor) => { await assertCustomerScope(customerId, actor.restaurantId); return dependencies.addresses.listByCustomer(customerId); },
    getAddress: async (customerId: string, addressId: string, actor: CustomerActor) => { await assertCustomerScope(customerId, actor.restaurantId); const address = await dependencies.addresses.findById(addressId); if (!address || address.customerId !== customerId) throw new AppError('NOT_FOUND', 'Address not found.', 404); return address; },
    createAddress: async (customerId: string, input: CustomerAddressCreateInput, actor: CustomerActor) => dependencies.sequelize.transaction(async (transaction) => {
      await assertCustomerScope(customerId, actor.restaurantId);
      if (input.isDefault) await dependencies.addresses.clearDefault(customerId, transaction);
      const created = await dependencies.addresses.create(customerId, input, transaction);
      await audit(actor, { action: 'CREATE', resourceType: 'CUSTOMER_ADDRESS', resourceId: created.id, restaurantId: actor.restaurantId, afterState: created }, transaction);
      return created;
    }),
    updateAddress: async (customerId: string, addressId: string, input: CustomerAddressUpdateInput, actor: CustomerActor) => dependencies.sequelize.transaction(async (transaction) => {
      await assertCustomerScope(customerId, actor.restaurantId);
      const current = await dependencies.addresses.findById(addressId, transaction);
      if (!current || current.customerId !== customerId) throw new AppError('NOT_FOUND', 'Address not found.', 404);
      if (input.isDefault) await dependencies.addresses.clearDefault(customerId, transaction);
      const updated = await dependencies.addresses.update(addressId, input, transaction);
      if (!updated) throw new AppError('NOT_FOUND', 'Address not found.', 404);
      await audit(actor, { action: 'UPDATE', resourceType: 'CUSTOMER_ADDRESS', resourceId: addressId, restaurantId: actor.restaurantId, beforeState: current, afterState: updated }, transaction);
      return updated;
    }),
    deleteAddress: async (customerId: string, addressId: string, actor: CustomerActor) => dependencies.sequelize.transaction(async (transaction) => {
      await assertCustomerScope(customerId, actor.restaurantId);
      const current = await dependencies.addresses.findById(addressId, transaction);
      if (!current || current.customerId !== customerId) throw new AppError('NOT_FOUND', 'Address not found.', 404);
      await dependencies.addresses.delete(addressId, transaction);
      await audit(actor, { action: 'DELETE', resourceType: 'CUSTOMER_ADDRESS', resourceId: addressId, restaurantId: actor.restaurantId, beforeState: current }, transaction);
    }),
    listOrders: async (customerId: string, actor: CustomerActor, query: { page?: number; pageSize?: number; sortBy?: string; sortOrder?: 'asc' | 'desc' }) => {
      await assertCustomerScope(customerId, actor.restaurantId);
      if (!dependencies.orders) return { data: [], pagination: { page: query.page ?? 1, pageSize: query.pageSize ?? 20, total: 0, totalPages: 1 } };
      return dependencies.orders.list({ ...query, restaurantId: actor.restaurantId, customerId, sortBy: query.sortBy ?? 'createdAt', sortOrder: query.sortOrder ?? 'desc' });
    },
  };
}
