import { HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import { ApiResponse, PagedResponse } from '../../core/api/api.types';

export type PurchaseOrderStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CANCELLED' | 'REJECTED';
export type GoodsReceiptStatus = 'DRAFT' | 'POSTED' | 'CANCELLED';

export interface ProcurementSupplier {
  id: string;
  restaurantId: string;
  code: string;
  name: string;
  legalName: string | null;
  contactPerson: string | null;
  email: string | null;
  phone: string | null;
  alternatePhone?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city: string | null;
  state: string | null;
  postalCode?: string | null;
  country?: string | null;
  taxIdentifier?: string | null;
  paymentTerms?: string | null;
  creditLimit?: string | null;
  currencyCode: string;
  notes?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface ProcurementPurchaseOrderItem {
  id: string;
  purchaseOrderId: string;
  inventoryItemId: string;
  descriptionSnapshot: string;
  skuSnapshot: string | null;
  unitId: string;
  orderedQuantity: string;
  receivedQuantity: string;
  unitCost: string;
  discountAmount: string;
  taxAmount: string;
  totalAmount: string;
  notes?: string | null;
}

export interface ProcurementPurchaseOrder {
  id: string;
  restaurantId: string;
  outletId: string;
  supplierId: string;
  poNumber: string;
  status: PurchaseOrderStatus;
  orderDate: string;
  expectedDeliveryDate: string | null;
  currencyCode: string;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  shippingAmount: string;
  totalAmount: string;
  notes?: string | null;
  termsAndConditions?: string | null;
  items?: ProcurementPurchaseOrderItem[];
}

export interface ProcurementGoodsReceiptItem {
  id: string;
  goodsReceiptId: string;
  purchaseOrderItemId: string;
  inventoryItemId: string;
  orderedQuantitySnapshot: string;
  receivedQuantity: string;
  acceptedQuantity: string;
  rejectedQuantity: string;
  unitCost: string;
  batchNumber: string | null;
  lotNumber: string | null;
  expiryDate: string | null;
  notes: string | null;
}

export interface ProcurementGoodsReceipt {
  id: string;
  restaurantId: string;
  outletId: string;
  purchaseOrderId: string;
  receiptNumber: string;
  status: GoodsReceiptStatus;
  receivedAt: string;
  notes: string | null;
  items?: ProcurementGoodsReceiptItem[];
}

export interface ProcurementInventoryItem {
  id: string;
  restaurantId: string;
  outletId: string | null;
  unitId: string;
  sku: string;
  name: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface ProcurementInventoryUnit {
  id: string;
  code: string;
  name: string;
  symbol: string | null;
  status: 'ACTIVE' | 'INACTIVE';
}

@Injectable({ providedIn: 'root' })
export class ProcurementApiService {
  private readonly api = inject(ApiClientService);

  listSuppliers(
    restaurantId: string,
    query: { page: number; pageSize: number; search?: string; status?: 'ACTIVE' | 'INACTIVE' },
  ): Observable<PagedResponse<ProcurementSupplier>> {
    return this.api.getPage<ProcurementSupplier>('procurement/suppliers', { restaurantId, ...query });
  }

  listSupplierPurchaseOrders(
    supplierId: string,
    query: {
      page: number;
      pageSize: number;
      fromDate?: string;
      toDate?: string;
      status?: PurchaseOrderStatus;
      sortBy?: string;
      sortOrder?: 'asc' | 'desc';
    },
  ): Observable<PagedResponse<ProcurementPurchaseOrder>> {
    return this.api.getPage<ProcurementPurchaseOrder>(
      `procurement/suppliers/${encodeURIComponent(supplierId)}/purchase-orders`,
      query,
    );
  }

  getSupplier(id: string): Observable<ApiResponse<ProcurementSupplier>> {
    return this.api.get<ProcurementSupplier>(`procurement/suppliers/${id}`);
  }

  createSupplier(input: {
    restaurantId: string;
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
    status?: 'ACTIVE' | 'INACTIVE';
  }): Observable<ApiResponse<ProcurementSupplier>> {
    return this.api.post<ProcurementSupplier>('procurement/suppliers', input);
  }

  updateSupplier(id: string, input: Partial<Omit<ProcurementSupplier, 'id' | 'restaurantId'>>): Observable<ApiResponse<ProcurementSupplier>> {
    return this.api.patch<ProcurementSupplier>(`procurement/suppliers/${id}`, input);
  }

  listPurchaseOrders(
    restaurantId: string,
    outletId: string,
    query: { page: number; pageSize: number; search?: string; status?: PurchaseOrderStatus },
  ): Observable<PagedResponse<ProcurementPurchaseOrder>> {
    return this.api.getPage<ProcurementPurchaseOrder>('procurement/purchase-orders', { restaurantId, outletId, ...query });
  }

  getPurchaseOrder(id: string): Observable<ApiResponse<ProcurementPurchaseOrder>> {
    return this.api.get<ProcurementPurchaseOrder>(`procurement/purchase-orders/${id}`);
  }

  createPurchaseOrder(input: {
    restaurantId: string;
    outletId: string;
    supplierId: string;
    orderDate: string;
    expectedDeliveryDate: string;
    currencyCode: string;
    items: Array<{ inventoryItemId: string; unitId: string; orderedQuantity: string; unitCost: string }>;
  }): Observable<ApiResponse<ProcurementPurchaseOrder>> {
    return this.api.post<ProcurementPurchaseOrder>('procurement/purchase-orders', input, this.idempotencyHeaders());
  }

  updatePurchaseOrder(id: string, input: {
    supplierId?: string;
    orderDate?: string;
    expectedDeliveryDate?: string | null;
    currencyCode?: string;
    shippingAmount?: string | null;
    notes?: string | null;
    termsAndConditions?: string | null;
    items?: Array<{
      inventoryItemId: string;
      unitId: string;
      orderedQuantity: string;
      unitCost: string;
      discountAmount?: string | null;
      taxAmount?: string | null;
      notes?: string | null;
    }>;
  }): Observable<ApiResponse<ProcurementPurchaseOrder>> {
    return this.api.patch<ProcurementPurchaseOrder>(`procurement/purchase-orders/${id}`, input);
  }

  submitPurchaseOrder(id: string): Observable<ApiResponse<ProcurementPurchaseOrder>> {
    return this.api.post<ProcurementPurchaseOrder>(`procurement/purchase-orders/${id}/submit`, {}, this.idempotencyHeaders());
  }

  approvePurchaseOrder(id: string): Observable<ApiResponse<ProcurementPurchaseOrder>> {
    return this.api.post<ProcurementPurchaseOrder>(`procurement/purchase-orders/${id}/approve`, {}, this.idempotencyHeaders());
  }

  rejectPurchaseOrder(id: string, reason: string): Observable<ApiResponse<ProcurementPurchaseOrder>> {
    return this.api.post<ProcurementPurchaseOrder>(`procurement/purchase-orders/${id}/reject`, { reason }, this.idempotencyHeaders());
  }

  cancelPurchaseOrder(id: string, reason: string): Observable<ApiResponse<ProcurementPurchaseOrder>> {
    return this.api.post<ProcurementPurchaseOrder>(`procurement/purchase-orders/${id}/cancel`, { reason }, this.idempotencyHeaders());
  }

  listGoodsReceipts(
    restaurantId: string,
    outletId: string,
    query: { page: number; pageSize: number; receiptNumber?: string; status?: GoodsReceiptStatus },
  ): Observable<PagedResponse<ProcurementGoodsReceipt>> {
    return this.api.getPage<ProcurementGoodsReceipt>('procurement/goods-receipts', { restaurantId, outletId, ...query });
  }

  getGoodsReceipt(id: string): Observable<ApiResponse<ProcurementGoodsReceipt>> {
    return this.api.get<ProcurementGoodsReceipt>(`procurement/goods-receipts/${id}`);
  }

  createGoodsReceipt(input: {
    restaurantId: string;
    outletId: string;
    purchaseOrderId: string;
    receivedAt: string;
    items: Array<{
      purchaseOrderItemId: string;
      inventoryItemId: string;
      receivedQuantity: string;
      acceptedQuantity: string;
      rejectedQuantity: string;
      unitCost: string;
    }>;
  }): Observable<ApiResponse<ProcurementGoodsReceipt>> {
    return this.api.post<ProcurementGoodsReceipt>('procurement/goods-receipts', input, this.idempotencyHeaders());
  }

  postGoodsReceipt(id: string): Observable<ApiResponse<ProcurementGoodsReceipt>> {
    return this.api.post<ProcurementGoodsReceipt>(`procurement/goods-receipts/${id}/post`, {}, this.idempotencyHeaders());
  }

  cancelGoodsReceipt(id: string): Observable<ApiResponse<ProcurementGoodsReceipt>> {
    return this.api.post<ProcurementGoodsReceipt>(`procurement/goods-receipts/${id}/cancel`, {}, this.idempotencyHeaders());
  }

  listInventoryItems(restaurantId: string, outletId: string): Observable<PagedResponse<ProcurementInventoryItem>> {
    return this.api.getPage<ProcurementInventoryItem>('inventory/items', { restaurantId, outletId, status: 'ACTIVE', page: 1, pageSize: 100 });
  }

  listInventoryUnits(restaurantId: string): Observable<PagedResponse<ProcurementInventoryUnit>> {
    return this.api.getPage<ProcurementInventoryUnit>('inventory/units', { restaurantId, status: 'ACTIVE', page: 1, pageSize: 100 });
  }

  private idempotencyHeaders(): HttpHeaders {
    return new HttpHeaders({ 'Idempotency-Key': globalThis.crypto.randomUUID() });
  }
}
