import { Transaction } from 'sequelize';
import { Order, OrderItem } from '../../orders/domain/entities';
import { OrderRepository } from '../../orders/domain/repositories';
import { Outlet, Restaurant, Workspace } from '../../tenancy/domain/entities';
import { OutletSettings, RestaurantSettings } from '../../restaurant-admin/domain/entities';
import { Kitchen, KitchenCreateInput, KitchenListQuery, KitchenStation, KitchenStationCreateInput, KitchenStationListQuery, KitchenStationUpdateInput, KitchenStatus, KitchenUpdateInput, Kot, KotItem, KotItemStatusHistory, KotListQuery, KotPriority, KotStatusHistory, CreateKotInput, TransitionKotInput, TransitionKotItemInput, UpdateKotInput, UUID } from './entities';

export interface KitchenRepository {
  findById(id: UUID, transaction?: Transaction | null): Promise<Kitchen | null>;
  findByCode(outletId: UUID, code: string, transaction?: Transaction | null): Promise<Kitchen | null>;
  list(query: KitchenListQuery): Promise<{ data: Kitchen[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }>;
  create(input: KitchenCreateInput & { organizationId: UUID; workspaceId: UUID; restaurantId: UUID }, transaction: Transaction): Promise<Kitchen>;
  update(id: UUID, input: KitchenUpdateInput, transaction: Transaction): Promise<Kitchen | null>;
}

export interface KitchenStationRepository {
  findById(id: UUID, transaction?: Transaction | null): Promise<KitchenStation | null>;
  findByCode(kitchenId: UUID, code: string, transaction?: Transaction | null): Promise<KitchenStation | null>;
  list(query: KitchenStationListQuery): Promise<{ data: KitchenStation[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }>;
  listByKitchen(kitchenId: UUID, transaction?: Transaction | null): Promise<KitchenStation[]>;
  create(input: KitchenStationCreateInput & { organizationId: UUID; workspaceId: UUID; restaurantId: UUID; outletId: UUID }, transaction: Transaction): Promise<KitchenStation>;
  update(id: UUID, input: KitchenStationUpdateInput, transaction: Transaction): Promise<KitchenStation | null>;
}

export interface KotRepository {
  findById(id: UUID, transaction?: Transaction | null): Promise<Kot | null>;
  findByIdForUpdate(id: UUID, transaction: Transaction): Promise<Kot | null>;
  findByKotNumber(outletId: UUID, kotNumber: string, transaction?: Transaction | null): Promise<Kot | null>;
  findByOrderKitchen(orderId: UUID, kitchenId: UUID, transaction?: Transaction | null): Promise<Kot | null>;
  list(query: KotListQuery): Promise<{ data: Kot[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }>;
  create(input: CreateKotInput & Pick<Kot, 'orderType' | 'source'> & { organizationId: UUID; workspaceId: UUID; restaurantId: UUID; outletId: UUID; kotNumber: string; status: Kot['status']; reprintCount: number }, transaction: Transaction): Promise<Kot>;
  update(id: UUID, input: Partial<Pick<Kot, 'status' | 'priority' | 'tableReference' | 'customerName' | 'notes' | 'firedAt' | 'startedAt' | 'readyAt' | 'completedAt' | 'cancelledAt' | 'voidReason' | 'reprintCount'>> , transaction: Transaction): Promise<Kot | null>;
}

export interface KotItemRepository {
  findById(id: UUID, transaction?: Transaction | null): Promise<KotItem | null>;
  findByIdForUpdate(id: UUID, transaction: Transaction): Promise<KotItem | null>;
  listByKot(kotId: UUID, transaction?: Transaction | null): Promise<KotItem[]>;
  listByKotIds(kotIds: UUID[], transaction?: Transaction | null): Promise<KotItem[]>;
  createMany(items: Array<{
    kotId: UUID;
    orderItemId: UUID;
    menuItemId: UUID | null;
    stationId: UUID;
    itemNameSnapshot: string;
    quantity: number;
    modifierSnapshot: Record<string, unknown>[];
    specialInstructions?: string | null;
    status: KotItem['status'];
    priority: KotPriority;
    startedAt?: Date | null;
    readyAt?: Date | null;
    completedAt?: Date | null;
    cancelledAt?: Date | null;
  }>, transaction: Transaction): Promise<KotItem[]>;
  update(id: UUID, input: Partial<Pick<KotItem, 'status' | 'priority' | 'startedAt' | 'readyAt' | 'completedAt' | 'cancelledAt' | 'specialInstructions'>>, transaction: Transaction): Promise<KotItem | null>;
}

export interface KotStatusHistoryRepository {
  create(input: Omit<KotStatusHistory, 'id' | 'createdAt' | 'updatedAt'>, transaction: Transaction): Promise<KotStatusHistory>;
  listByKot(kotId: UUID, transaction?: Transaction | null): Promise<KotStatusHistory[]>;
}

export interface KotItemStatusHistoryRepository {
  create(input: Omit<KotItemStatusHistory, 'id' | 'createdAt' | 'updatedAt'>, transaction: Transaction): Promise<KotItemStatusHistory>;
  listByKotItem(kotItemId: UUID, transaction?: Transaction | null): Promise<KotItemStatusHistory[]>;
}

export interface KotNumberCounterRepository {
  allocateNextNumber(input: { outletId: UUID; resetFrequency: string; periodKey: string; prefix: string; startingNumber: number }, transaction: Transaction): Promise<number>;
}

export interface KotIdempotencyRepository {
  findByKey(input: { outletId: UUID; idempotencyKey: string }, transaction?: Transaction | null): Promise<{ id: UUID; kotId: UUID | null; requestHash: string } | null>;
  create(input: { outletId: UUID; idempotencyKey: string; requestHash: string }, transaction: Transaction): Promise<{ id: UUID; kotId: UUID | null; requestHash: string }>;
  linkKot(input: { outletId: UUID; idempotencyKey: string; kotId: UUID }, transaction: Transaction): Promise<void>;
}

export interface KitchenScopeLookupRepository {
  findWorkspaceById(id: UUID): Promise<Workspace | null>;
  findRestaurantById(id: UUID): Promise<Restaurant | null>;
  findOutletById(id: UUID): Promise<Outlet | null>;
}

export interface KitchenSettingsRepository {
  findRestaurantSettings(restaurantId: UUID): Promise<RestaurantSettings | null>;
  findOutletSettings(outletId: UUID): Promise<OutletSettings | null>;
}

export interface KitchenOrderRepository extends OrderRepository {
  findById(id: UUID, transaction?: Transaction | null): Promise<Order | null>;
}

export interface KitchenModuleDependencies {
  sequelize: import('sequelize').Sequelize;
  kitchens: KitchenRepository;
  stations: KitchenStationRepository;
  kots: KotRepository;
  kotItems: KotItemRepository;
  kotStatusHistory: KotStatusHistoryRepository;
  kotItemStatusHistory: KotItemStatusHistoryRepository;
  counters: KotNumberCounterRepository;
  idempotency: KotIdempotencyRepository;
  scopeLookup: KitchenScopeLookupRepository;
  settings: KitchenSettingsRepository;
  orders: KitchenOrderRepository;
  audit: import('../../audit/application/audit-service').AuditService;
}
