import { Transaction } from 'sequelize';
import { Outlet, Restaurant } from '../../tenancy/domain/entities';
import { RestaurantSettings, OutletSettings } from '../../restaurant-admin/domain/entities';
import { GoodsReceipt, GoodsReceiptCreateInput, GoodsReceiptItem, GoodsReceiptListQuery, GoodsReceiptStatus, InventoryItemLookup, InventoryUnitLookup, CancelGoodsReceiptInput, PostGoodsReceiptInput, PurchaseOrder, PurchaseOrderCreateInput, PurchaseOrderItem, PurchaseOrderListQuery, PurchaseOrderStatus, PurchaseOrderUpdateInput, RequestActorContext, Supplier, SupplierCreateInput, SupplierListQuery, SupplierUpdateInput, SubmitPurchaseOrderInput, ApprovePurchaseOrderInput, RejectPurchaseOrderInput, CancelPurchaseOrderInput, UUID, ProcurementPagedResult } from './entities';
import { StockBalance, StockMovement } from '../../inventory/domain/entities';
import { StockBalanceRepository, StockMovementRepository } from '../../inventory/domain/repositories';

export interface SupplierRepository {
  findById(id: UUID, transaction?: Transaction | null): Promise<Supplier | null>;
  findByCode(restaurantId: UUID, code: string, transaction?: Transaction | null): Promise<Supplier | null>;
  list(query: SupplierListQuery): Promise<ProcurementPagedResult<Supplier>>;
  create(input: SupplierCreateInput, transaction: Transaction): Promise<Supplier>;
  update(id: UUID, input: SupplierUpdateInput, transaction: Transaction): Promise<Supplier | null>;
}

export interface PurchaseOrderRepository {
  findById(id: UUID, transaction?: Transaction | null): Promise<PurchaseOrder | null>;
  findByNumber(restaurantId: UUID, poNumber: string, transaction?: Transaction | null): Promise<PurchaseOrder | null>;
  list(query: PurchaseOrderListQuery): Promise<ProcurementPagedResult<PurchaseOrder>>;
  create(input: PurchaseOrderCreateInput & { poNumber: string; subtotal: string; discountAmount: string; taxAmount: string; shippingAmount: string; totalAmount: string; status: PurchaseOrderStatus; createdByUserId: UUID; }, transaction: Transaction): Promise<PurchaseOrder>;
  update(id: UUID, input: Partial<PurchaseOrderUpdateInput> & Partial<{ subtotal: string; discountAmount: string; taxAmount: string; shippingAmount: string; totalAmount: string; status: PurchaseOrderStatus; approvedByUserId: UUID | null; approvedAt: Date | null; cancelledByUserId: UUID | null; cancelledAt: Date | null; cancellationReason: string | null; rejectionReason: string | null; }>, transaction: Transaction): Promise<PurchaseOrder | null>;
}

export interface PurchaseOrderItemRepository {
  listByPurchaseOrder(purchaseOrderId: UUID, transaction?: Transaction | null): Promise<PurchaseOrderItem[]>;
  replaceForPurchaseOrder(purchaseOrderId: UUID, items: Array<Omit<PurchaseOrderItem, 'id' | 'createdAt' | 'updatedAt'>>, transaction: Transaction): Promise<PurchaseOrderItem[]>;
  createMany(items: Array<Omit<PurchaseOrderItem, 'id' | 'createdAt' | 'updatedAt'>>, transaction: Transaction): Promise<PurchaseOrderItem[]>;
  updateReceivedQuantity(id: UUID, receivedQuantity: string, transaction: Transaction): Promise<PurchaseOrderItem | null>;
  findById(id: UUID, transaction?: Transaction | null): Promise<PurchaseOrderItem | null>;
}

export interface GoodsReceiptRepository {
  findById(id: UUID, transaction?: Transaction | null): Promise<GoodsReceipt | null>;
  findByNumber(restaurantId: UUID, receiptNumber: string, transaction?: Transaction | null): Promise<GoodsReceipt | null>;
  list(query: GoodsReceiptListQuery): Promise<ProcurementPagedResult<GoodsReceipt>>;
  create(input: GoodsReceiptCreateInput & { receiptNumber: string; status: GoodsReceiptStatus; receivedByUserId: UUID; }, transaction: Transaction): Promise<GoodsReceipt>;
  update(id: UUID, input: Partial<GoodsReceipt> & Partial<{ status: GoodsReceiptStatus; notes: string | null; }>, transaction: Transaction): Promise<GoodsReceipt | null>;
}

export interface GoodsReceiptItemRepository {
  listByGoodsReceipt(goodsReceiptId: UUID, transaction?: Transaction | null): Promise<GoodsReceiptItem[]>;
  createMany(items: Array<Omit<GoodsReceiptItem, 'id' | 'createdAt' | 'updatedAt'>>, transaction: Transaction): Promise<GoodsReceiptItem[]>;
}

export interface ProcurementNumberCounterRepository {
  allocateNextNumber(input: { restaurantId: UUID; resetFrequency: string; periodKey: string; prefix: string; startingNumber: number }, transaction: Transaction): Promise<number>;
}

export interface ProcurementIdempotencyRepository {
  findByKey(input: { restaurantId: UUID; outletId?: UUID | null; idempotencyKey: string }, transaction?: Transaction | null): Promise<{ id: UUID; requestHash: string; responsePayload: unknown | null } | null>;
  create(input: { restaurantId: UUID; outletId?: UUID | null; idempotencyKey: string; requestHash: string }, transaction: Transaction): Promise<{ id: UUID; requestHash: string }>;
  linkResult(input: { restaurantId: UUID; outletId?: UUID | null; idempotencyKey: string; responsePayload: unknown }, transaction: Transaction): Promise<void>;
}

export interface ProcurementScopeLookupRepository {
  findRestaurantById(id: UUID): Promise<Restaurant | null>;
  findOutletById(id: UUID): Promise<Outlet | null>;
}

export interface ProcurementSettingsRepository {
  findRestaurantSettings(restaurantId: UUID): Promise<RestaurantSettings | null>;
  findOutletSettings(outletId: UUID): Promise<OutletSettings | null>;
}

export interface ProcurementInventoryLookupRepository {
  findInventoryItemById(id: UUID, transaction?: Transaction | null): Promise<InventoryItemLookup | null>;
  findInventoryUnitById(id: UUID, transaction?: Transaction | null): Promise<InventoryUnitLookup | null>;
}

export interface ProcurementModuleDependencies {
  sequelize: import('sequelize').Sequelize;
  suppliers: SupplierRepository;
  purchaseOrders: PurchaseOrderRepository;
  purchaseOrderItems: PurchaseOrderItemRepository;
  goodsReceipts: GoodsReceiptRepository;
  goodsReceiptItems: GoodsReceiptItemRepository;
  purchaseOrderCounters: ProcurementNumberCounterRepository;
  goodsReceiptCounters: ProcurementNumberCounterRepository;
  idempotency: ProcurementIdempotencyRepository;
  scopeLookup: ProcurementScopeLookupRepository;
  settings: ProcurementSettingsRepository;
  inventory: ProcurementInventoryLookupRepository;
  stockBalances: StockBalanceRepository;
  stockMovements: StockMovementRepository;
  audit: import('../../audit/application/audit-service').AuditService;
}

export interface ProcurementCommandDependencies extends ProcurementModuleDependencies {}