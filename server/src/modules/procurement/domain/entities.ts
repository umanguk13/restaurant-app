import { Outlet, Restaurant } from '../../tenancy/domain/entities';

export type UUID = string;
export type ProcurementStatus = 'ACTIVE' | 'INACTIVE';
export type PurchaseOrderStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CANCELLED' | 'REJECTED';
export type GoodsReceiptStatus = 'DRAFT' | 'POSTED' | 'CANCELLED';

export interface BaseProcurementEntity {
  id: UUID;
  createdAt: Date;
  updatedAt: Date;
}

export interface Supplier extends BaseProcurementEntity {
  restaurantId: UUID;
  code: string;
  name: string;
  legalName?: string | null;
  contactPerson?: string | null;
  email?: string | null;
  phone?: string | null;
  alternatePhone?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  taxIdentifier?: string | null;
  paymentTerms?: string | null;
  creditLimit?: string | null;
  currencyCode: string;
  notes?: string | null;
  status: ProcurementStatus;
}

export interface PurchaseOrder extends BaseProcurementEntity {
  restaurantId: UUID;
  outletId: UUID;
  supplierId: UUID;
  poNumber: string;
  status: PurchaseOrderStatus;
  orderDate: string;
  expectedDeliveryDate?: string | null;
  currencyCode: string;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  shippingAmount: string;
  totalAmount: string;
  notes?: string | null;
  termsAndConditions?: string | null;
  createdByUserId: UUID;
  approvedByUserId?: UUID | null;
  approvedAt?: Date | null;
  cancelledByUserId?: UUID | null;
  cancelledAt?: Date | null;
  cancellationReason?: string | null;
  rejectionReason?: string | null;
}

export interface PurchaseOrderItem extends BaseProcurementEntity {
  purchaseOrderId: UUID;
  inventoryItemId: UUID;
  descriptionSnapshot: string;
  skuSnapshot?: string | null;
  unitId: UUID;
  orderedQuantity: string;
  receivedQuantity: string;
  unitCost: string;
  discountAmount: string;
  taxAmount: string;
  totalAmount: string;
  notes?: string | null;
}

export interface GoodsReceipt extends BaseProcurementEntity {
  restaurantId: UUID;
  outletId: UUID;
  purchaseOrderId: UUID;
  receiptNumber: string;
  status: GoodsReceiptStatus;
  receivedAt: Date;
  receivedByUserId: UUID;
  notes?: string | null;
}

export interface GoodsReceiptItem extends BaseProcurementEntity {
  goodsReceiptId: UUID;
  purchaseOrderItemId: UUID;
  inventoryItemId: UUID;
  orderedQuantitySnapshot: string;
  receivedQuantity: string;
  acceptedQuantity: string;
  rejectedQuantity: string;
  unitCost: string;
  batchNumber?: string | null;
  lotNumber?: string | null;
  expiryDate?: string | null;
  rejectionReason?: string | null;
  notes?: string | null;
}

export interface RequestActorContext {
  organizationId: UUID | null;
  workspaceId: UUID | null;
  restaurantId: UUID | null;
  outletId: UUID | null;
  authenticatedUserId: UUID | null;
  sessionId: string | null;
  requestId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface SupplierCreateInput {
  restaurantId: UUID;
  code: string;
  name: string;
  legalName?: string | null;
  contactPerson?: string | null;
  email?: string | null;
  phone?: string | null;
  alternatePhone?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  taxIdentifier?: string | null;
  paymentTerms?: string | null;
  creditLimit?: string | null;
  currencyCode: string;
  notes?: string | null;
  status?: ProcurementStatus;
}

export interface SupplierUpdateInput extends Partial<Omit<SupplierCreateInput, 'restaurantId'>> {}

export interface PurchaseOrderItemInput {
  inventoryItemId: UUID;
  unitId: UUID;
  orderedQuantity: string;
  unitCost: string;
  discountAmount?: string | null;
  taxAmount?: string | null;
  notes?: string | null;
}

export interface PurchaseOrderCreateInput {
  restaurantId: UUID;
  outletId: UUID;
  supplierId: UUID;
  orderDate: string;
  expectedDeliveryDate?: string | null;
  currencyCode: string;
  shippingAmount?: string | null;
  notes?: string | null;
  termsAndConditions?: string | null;
  items: PurchaseOrderItemInput[];
  idempotencyKey?: string | null;
}

export interface PurchaseOrderUpdateInput {
  outletId?: UUID;
  supplierId?: UUID;
  orderDate?: string;
  expectedDeliveryDate?: string | null;
  currencyCode?: string;
  shippingAmount?: string | null;
  notes?: string | null;
  termsAndConditions?: string | null;
  items?: PurchaseOrderItemInput[];
}

export interface SubmitPurchaseOrderInput { idempotencyKey?: string | null; }
export interface ApprovePurchaseOrderInput { idempotencyKey?: string | null; }
export interface RejectPurchaseOrderInput { reason: string; idempotencyKey?: string | null; }
export interface CancelPurchaseOrderInput { reason: string; idempotencyKey?: string | null; }

export interface GoodsReceiptItemInput {
  purchaseOrderItemId: UUID;
  inventoryItemId: UUID;
  receivedQuantity: string;
  acceptedQuantity: string;
  rejectedQuantity: string;
  unitCost: string;
  batchNumber?: string | null;
  lotNumber?: string | null;
  expiryDate?: string | null;
  rejectionReason?: string | null;
  notes?: string | null;
}

export interface GoodsReceiptCreateInput {
  restaurantId: UUID;
  outletId: UUID;
  purchaseOrderId: UUID;
  receivedAt: string;
  notes?: string | null;
  items: GoodsReceiptItemInput[];
  idempotencyKey?: string | null;
}

export interface PostGoodsReceiptInput { idempotencyKey?: string | null; }
export interface CancelGoodsReceiptInput { reason?: string | null; idempotencyKey?: string | null; }

export interface SupplierListQuery {
  restaurantId?: UUID;
  search?: string;
  status?: ProcurementStatus | string;
  city?: string;
  state?: string;
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PurchaseOrderListQuery {
  restaurantId?: UUID;
  outletId?: UUID;
  supplierId?: UUID;
  status?: PurchaseOrderStatus | string;
  fromDate?: string;
  toDate?: string;
  poNumber?: string;
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  search?: string;
}

export interface GoodsReceiptListQuery {
  restaurantId?: UUID;
  outletId?: UUID;
  supplierId?: UUID;
  purchaseOrderId?: UUID;
  status?: GoodsReceiptStatus | string;
  fromDate?: string;
  toDate?: string;
  receiptNumber?: string;
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  search?: string;
}

export interface SupplierPurchaseHistoryQuery {
  restaurantId?: UUID;
  outletId?: UUID;
  fromDate?: string;
  toDate?: string;
  status?: PurchaseOrderStatus | string;
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface ProcurementSummary {
  supplierCount?: number;
  purchaseOrderCount?: number;
  goodsReceiptCount?: number;
  totalAmount?: string;
}

export interface ProcurementStockBoundaryReference {
  purchaseOrderId: UUID;
  purchaseOrderItemId: UUID;
  goodsReceiptId?: UUID | null;
  goodsReceiptItemId?: UUID | null;
}

export interface ProcurementCounterConfig {
  resetFrequency: string;
  prefix: string;
  startingNumber: number;
  periodKey: string;
}

export interface ProcurementNumberingSettings {
  resetFrequency: string;
  prefix: string;
  startingNumber: number;
}

export interface ProcurementPagedResult<T> {
  data: T[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface InventoryItemLookup {
  id: UUID;
  restaurantId: UUID;
  outletId?: UUID | null;
  unitId: UUID;
  sku: string;
  name: string;
  description?: string | null;
  status: string;
}

export interface InventoryUnitLookup {
  id: UUID;
  restaurantId: UUID;
  code: string;
  name: string;
  status: string;
}

export interface SupplierPurchaseOrderView extends PurchaseOrder {
  supplier?: Supplier | null;
  outlet?: Outlet | null;
}

export interface GoodsReceiptView extends GoodsReceipt {
  purchaseOrder?: PurchaseOrder | null;
}

export interface PurchaseOrderItemView extends PurchaseOrderItem {
  inventoryItem?: InventoryItemLookup | null;
  unit?: InventoryUnitLookup | null;
}

export interface GoodsReceiptItemView extends GoodsReceiptItem {
  purchaseOrderItem?: PurchaseOrderItem | null;
  inventoryItem?: InventoryItemLookup | null;
}