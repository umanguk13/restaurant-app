import { OrderItem, OrderSource, OrderStatus, OrderType } from '../../orders/domain/entities';

export type UUID = string;

export type KitchenStatus = 'ACTIVE' | 'INACTIVE';
export type KitchenStationStatus = 'ACTIVE' | 'INACTIVE';
export type KitchenStationType = 'HOT' | 'COLD' | 'GRILL' | 'FRY' | 'BAR' | 'BAKERY' | 'DESSERT' | 'PACKING' | 'GENERAL';
export type KotStatus = 'DRAFT' | 'QUEUED' | 'IN_PROGRESS' | 'READY' | 'COMPLETED' | 'CANCELLED' | 'VOIDED';
export type KotItemStatus = 'QUEUED' | 'IN_PROGRESS' | 'READY' | 'COMPLETED' | 'CANCELLED' | 'VOIDED';
export type KotPriority = 'NORMAL' | 'HIGH' | 'URGENT';

export interface BaseKitchenEntity {
  id: UUID;
  createdAt: Date;
  updatedAt: Date;
}

export interface Kitchen extends BaseKitchenEntity {
  organizationId: UUID;
  workspaceId: UUID;
  restaurantId: UUID;
  outletId: UUID;
  code: string;
  name: string;
  description?: string | null;
  status: KitchenStatus;
  isDefault: boolean;
}

export interface KitchenStation extends BaseKitchenEntity {
  organizationId: UUID;
  workspaceId: UUID;
  restaurantId: UUID;
  outletId: UUID;
  kitchenId: UUID;
  code: string;
  name: string;
  description?: string | null;
  stationType: KitchenStationType;
  status: KitchenStationStatus;
  displayOrder: number;
}

export interface KotItemModifierSnapshot {
  modifierId: UUID | null;
  name: string;
  priceAdjustment: string;
  quantity: number;
  totalAdjustment: string;
}

export interface KotItem extends BaseKitchenEntity {
  kotId: UUID;
  orderItemId: UUID;
  menuItemId: UUID | null;
  stationId: UUID;
  itemNameSnapshot: string;
  quantity: number;
  modifierSnapshot: KotItemModifierSnapshot[];
  specialInstructions?: string | null;
  status: KotItemStatus;
  priority: KotPriority;
  startedAt?: Date | null;
  readyAt?: Date | null;
  completedAt?: Date | null;
  cancelledAt?: Date | null;
}

export interface KotStatusHistory extends BaseKitchenEntity {
  kotId: UUID;
  fromStatus?: KotStatus | null;
  toStatus: KotStatus;
  changedByUserId?: UUID | null;
  changedAt: Date;
  reason?: string | null;
  requestId?: string | null;
}

export interface KotItemStatusHistory extends BaseKitchenEntity {
  kotItemId: UUID;
  fromStatus?: KotItemStatus | null;
  toStatus: KotItemStatus;
  changedByUserId?: UUID | null;
  changedAt: Date;
  reason?: string | null;
  requestId?: string | null;
}

export interface Kot extends BaseKitchenEntity {
  organizationId: UUID;
  workspaceId: UUID;
  restaurantId: UUID;
  outletId: UUID;
  orderId: UUID;
  kitchenId: UUID;
  kotNumber: string;
  status: KotStatus;
  priority: KotPriority;
  orderType: OrderType;
  source: OrderSource;
  tableReference?: string | null;
  customerName?: string | null;
  notes?: string | null;
  firedAt?: Date | null;
  startedAt?: Date | null;
  readyAt?: Date | null;
  completedAt?: Date | null;
  cancelledAt?: Date | null;
  voidReason?: string | null;
  reprintCount?: number;
  items?: KotItem[];
  statusHistory?: KotStatusHistory[];
}

export interface KitchenCreateInput {
  outletId: UUID;
  code: string;
  name: string;
  description?: string | null;
  status?: KitchenStatus;
  isDefault?: boolean;
}

export interface KitchenUpdateInput {
  code?: string;
  name?: string;
  description?: string | null;
  status?: KitchenStatus;
  isDefault?: boolean;
}

export interface KitchenStationCreateInput {
  kitchenId: UUID;
  code: string;
  name: string;
  description?: string | null;
  stationType: KitchenStationType;
  status?: KitchenStationStatus;
  displayOrder?: number;
}

export interface KitchenStationUpdateInput {
  code?: string;
  name?: string;
  description?: string | null;
  stationType?: KitchenStationType;
  status?: KitchenStationStatus;
  displayOrder?: number;
}

export interface CreateKotItemInput {
  orderItemId: UUID;
  stationId: UUID;
  specialInstructions?: string | null;
  priority?: KotPriority;
}

export interface CreateKotInput {
  orderId: UUID;
  kitchenId: UUID;
  items: CreateKotItemInput[];
  priority?: KotPriority;
  tableReference?: string | null;
  customerName?: string | null;
  notes?: string | null;
  idempotencyKey?: string | null;
}

export interface UpdateKotInput {
  priority?: KotPriority;
  tableReference?: string | null;
  customerName?: string | null;
  notes?: string | null;
}

export interface TransitionKotInput {
  kotId: UUID;
  toStatus: KotStatus;
  reason?: string | null;
  idempotencyKey?: string | null;
}

export interface TransitionKotItemInput {
  kotItemId: UUID;
  toStatus: KotItemStatus;
  reason?: string | null;
}

export interface KotListQuery {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  restaurantId?: UUID;
  outletId?: UUID;
  kitchenId?: UUID;
  stationId?: UUID;
  orderId?: UUID;
  status?: KotStatus | string;
  priority?: KotPriority | string;
  orderType?: OrderType | string;
  source?: OrderSource | string;
  fromDate?: string;
  toDate?: string;
  kotNumber?: string;
}

export interface KitchenListQuery {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  restaurantId?: UUID;
  outletId?: UUID;
  status?: KitchenStatus | string;
  search?: string;
}

export interface KitchenStationListQuery {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  restaurantId?: UUID;
  outletId?: UUID;
  kitchenId?: UUID;
  status?: KitchenStationStatus | string;
  stationType?: KitchenStationType | string;
  search?: string;
}

export interface RequestActorContext {
  organizationId?: UUID | null;
  workspaceId?: UUID | null;
  restaurantId?: UUID | null;
  outletId?: UUID | null;
  authenticatedUserId?: UUID | null;
  sessionId?: UUID | null;
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface KotQueueItem {
  kot: Kot;
  items: KotItem[];
}
