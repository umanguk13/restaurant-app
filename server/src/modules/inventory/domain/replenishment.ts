import { RequestActorContext, UUID } from './entities';

export interface ReorderConfigurationInput {
  inventoryItemId: UUID;
  reorderPoint: string;
  reorderQuantity: string;
  maximumStockLevel?: string | null;
  enabled: boolean;
}

export interface ReorderConfigurationView {
  id: UUID | null;
  inventoryItemId: UUID;
  itemName: string;
  sku: string;
  categoryId: UUID;
  categoryName: string;
  unit: string;
  outletId: UUID;
  outletName: string;
  availableStock: string;
  onHand: string;
  reserved: string;
  reorderPoint: string | null;
  reorderQuantity: string | null;
  maximumStockLevel: string | null;
  enabled: boolean;
  lastUpdatedAt: Date;
}

export interface StockAlert extends ReorderConfigurationView {
  id: UUID;
  reorderPoint: string;
  reorderQuantity: string;
  status: 'LOW' | 'NORMAL';
  recommendedReplenishmentQuantity: string | null;
}

export interface ReplenishmentListQuery {
  restaurantId: UUID;
  outletId: UUID;
  page: number;
  pageSize: number;
  inventoryItemId?: UUID;
  categoryId?: UUID;
  search?: string;
  status?: 'LOW' | 'NORMAL' | 'ALL';
}

export interface ReplenishmentListResult<T> {
  data: T[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface ReplenishmentDependencies {
  sequelize: import('sequelize').Sequelize;
  audit: import('../../audit/application/audit-service').AuditService;
}

export type ReplenishmentActor = RequestActorContext;
