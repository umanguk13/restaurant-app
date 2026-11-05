import { Injectable, signal } from '@angular/core';

export type RequestPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
export type RequestStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'CONVERTED';
export type PoStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'SENT' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CANCELLED';
export type DeliveryStatus = 'UPCOMING' | 'DUE_TODAY' | 'OVERDUE' | 'RECEIVED';

export interface PurchaseRequestItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

export interface PurchaseRequest {
  id: string;
  requestNumber: string;
  outletId: string;
  requestedBy: string;
  createdAt: string;
  priority: RequestPriority;
  status: RequestStatus;
  requiredBy: string;
  items: PurchaseRequestItem[];
  notes?: string;
}

export interface PurchaseOrderItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  received: number;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  outletId: string;
  createdAt: string;
  expectedDeliveryDate: string;
  status: PoStatus;
  items: PurchaseOrderItem[];
  subtotal: number;
  tax: number;
  total: number;
}

export interface Supplier {
  id: string;
  name: string;
  category: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  gstNumber: string;
  status: 'ACTIVE' | 'INACTIVE';
  active: boolean;
  suppliedCategories: string[];
  openPoCount: number;
  lastOrderDate: string;
}

export interface ReceivingRecord {
  id: string;
  poNumber: string;
  supplierId: string;
  outletId: string;
  receivedAt: string;
  accepted: number;
  rejected: number;
  status: 'PARTIAL' | 'FULL';
}

const initialRequests: PurchaseRequest[] = [
  {
    id: 'pr-101', requestNumber: 'PR-1024', outletId: 'ahmedabad-sg-highway', requestedBy: 'Aditi Shah', createdAt: '2026-09-21T08:10:00', priority: 'HIGH', status: 'SUBMITTED', requiredBy: '2026-09-25', items: [
      { id: 'i1', name: 'Tomato', quantity: 20, unit: 'kg', unitPrice: 45 },
      { id: 'i2', name: 'Cooking Oil', quantity: 10, unit: 'L', unitPrice: 145 },
    ], notes: 'Required for upcoming weekend demand.'
  },
  {
    id: 'pr-102', requestNumber: 'PR-1025', outletId: 'ahmedabad-satellite', requestedBy: 'Rohan Mehta', createdAt: '2026-09-20T14:05:00', priority: 'NORMAL', status: 'APPROVED', requiredBy: '2026-09-28', items: [
      { id: 'i3', name: 'Paneer', quantity: 12, unit: 'kg', unitPrice: 320 },
    ], notes: 'Current stock is below reorder threshold.'
  },
  {
    id: 'pr-103', requestNumber: 'PR-1026', outletId: 'ahmedabad-sg-highway', requestedBy: 'Nisha Patel', createdAt: '2026-09-19T19:20:00', priority: 'URGENT', status: 'DRAFT', requiredBy: '2026-09-23', items: [
      { id: 'i4', name: 'Butter', quantity: 8, unit: 'kg', unitPrice: 420 },
    ], notes: 'Out of stock risk.'
  },
];

const initialOrders: PurchaseOrder[] = [
  {
    id: 'po-201', poNumber: 'PO-1021', supplierId: 'supplier-fresh-farm', outletId: 'ahmedabad-sg-highway', createdAt: '2026-09-18T10:00:00', expectedDeliveryDate: '2026-09-22', status: 'SENT', items: [
      { id: 'it1', name: 'Tomato', quantity: 20, unit: 'kg', unitPrice: 45, received: 20 },
      { id: 'it2', name: 'Onion', quantity: 18, unit: 'kg', unitPrice: 32, received: 12 },
    ], subtotal: 1490, tax: 150, total: 1640,
  },
  {
    id: 'po-202', poNumber: 'PO-1022', supplierId: 'supplier-gujarat-dairy', outletId: 'ahmedabad-sg-highway', createdAt: '2026-09-20T11:00:00', expectedDeliveryDate: '2026-09-24', status: 'PARTIALLY_RECEIVED', items: [
      { id: 'it3', name: 'Paneer', quantity: 8, unit: 'kg', unitPrice: 320, received: 5 },
    ], subtotal: 2560, tax: 250, total: 2810,
  },
  {
    id: 'po-203', poNumber: 'PO-1023', supplierId: 'supplier-sunrise-beverages', outletId: 'ahmedabad-satellite', createdAt: '2026-09-17T16:00:00', expectedDeliveryDate: '2026-09-19', status: 'RECEIVED', items: [
      { id: 'it4', name: 'Mineral Water', quantity: 35, unit: 'L', unitPrice: 28, received: 35 },
    ], subtotal: 980, tax: 80, total: 1060,
  },
];

const initialSuppliers: Supplier[] = [
  { id: 'supplier-fresh-farm', name: 'Fresh Farm Foods', category: 'Vegetables', contactPerson: 'Jitendra Rawal', phone: '+91 90990 11223', email: 'jitendra@freshfarm.in', address: 'A-14, GIDC Estate, Ahmedabad', gstNumber: '24AAACF1234A1Z5', status: 'ACTIVE', active: true, suppliedCategories: ['Vegetables', 'Fruits'], openPoCount: 2, lastOrderDate: '2026-09-20' },
  { id: 'supplier-gujarat-dairy', name: 'Gujarat Dairy Supply', category: 'Dairy', contactPerson: 'Mira Patel', phone: '+91 98240 33211', email: 'mira@gujaratdairy.in', address: 'Dairy Road, Ahmedabad', gstNumber: '24AABCG4321P1Z2', status: 'ACTIVE', active: true, suppliedCategories: ['Dairy', 'Bakery'], openPoCount: 1, lastOrderDate: '2026-09-21' },
  { id: 'supplier-metro-food', name: 'Metro Food Distributors', category: 'Grains', contactPerson: 'Sagar Shah', phone: '+91 77770 90121', email: 'sagar@metrofood.in', address: 'Market Yard, Ahmedabad', gstNumber: '24AAHCM8899L1Z8', status: 'ACTIVE', active: true, suppliedCategories: ['Grains', 'Pulses'], openPoCount: 3, lastOrderDate: '2026-09-16' },
  { id: 'supplier-sunrise-beverages', name: 'Sunrise Beverages', category: 'Beverages', contactPerson: 'Kavita Joshi', phone: '+91 93240 11332', email: 'kavita@sunrise.in', address: 'Beverage Park, Ahmedabad', gstNumber: '24AATCS5511Q1ZX', status: 'INACTIVE', active: false, suppliedCategories: ['Beverages'], openPoCount: 1, lastOrderDate: '2026-09-19' },
  { id: 'supplier-royal-packaging', name: 'Royal Packaging', category: 'Packaging', contactPerson: 'Dhruv Sen', phone: '+91 99880 66142', email: 'dhruv@royalpackaging.in', address: 'Packaging Zone, Ahmedabad', gstNumber: '24AAECR8821K1Z7', status: 'ACTIVE', active: true, suppliedCategories: ['Packaging'], openPoCount: 1, lastOrderDate: '2026-09-14' },
];

const initialReceiving: ReceivingRecord[] = [
  { id: 'grn-1001', poNumber: 'PO-1021', supplierId: 'supplier-fresh-farm', outletId: 'ahmedabad-sg-highway', receivedAt: '2026-09-21T09:20:00', accepted: 18, rejected: 2, status: 'PARTIAL' },
  { id: 'grn-1002', poNumber: 'PO-1023', supplierId: 'supplier-sunrise-beverages', outletId: 'ahmedabad-satellite', receivedAt: '2026-09-19T15:10:00', accepted: 35, rejected: 0, status: 'FULL' },
];

@Injectable({ providedIn: 'root' })
export class ProcurementService {
  readonly purchaseRequests = signal<PurchaseRequest[]>(initialRequests);
  readonly purchaseOrders = signal<PurchaseOrder[]>(initialOrders);
  readonly suppliers = signal<Supplier[]>(initialSuppliers);
  readonly receipts = signal<ReceivingRecord[]>(initialReceiving);

  getAllSuppliers(): Supplier[] {
    return this.suppliers();
  }

  getSupplierById(id: string): Supplier | undefined {
    return this.suppliers().find((supplier) => supplier.id === id);
  }

  createSupplier(supplier: Supplier): Supplier {
    this.suppliers.set([supplier, ...this.suppliers()]);
    return supplier;
  }

  updateSupplier(id: string, updates: Partial<Supplier>): Supplier | undefined {
    let updated: Supplier | undefined;
    this.suppliers.update((items) => items.map((supplier) => {
      if (supplier.id !== id) return supplier;
      updated = { ...supplier, ...updates };
      return updated;
    }));
    return updated;
  }

  deleteSupplier(id: string): void {
    this.suppliers.update((items) => items.filter((supplier) => supplier.id !== id));
  }

  getAllPurchaseOrders(): PurchaseOrder[] {
    return this.purchaseOrders();
  }

  getPurchaseOrderById(id: string): PurchaseOrder | undefined {
    return this.purchaseOrders().find((order) => order.id === id);
  }

  createPurchaseOrder(order: PurchaseOrder): PurchaseOrder {
    this.purchaseOrders.set([order, ...this.purchaseOrders()]);
    return order;
  }

  updatePurchaseOrder(id: string, updates: Partial<PurchaseOrder>): PurchaseOrder | undefined {
    let updated: PurchaseOrder | undefined;
    this.purchaseOrders.update((orders) => orders.map((order) => {
      if (order.id !== id) return order;
      updated = { ...order, ...updates };
      return updated;
    }));
    return updated;
  }

  deletePurchaseOrder(id: string): void {
    this.purchaseOrders.update((orders) => orders.filter((order) => order.id !== id));
  }

  getRequestStatusValue(status: RequestStatus): string {
    return status.replace('_', ' ');
  }

  getPoStatusValue(status: PoStatus): string {
    return status.replace('_', ' ');
  }

  getDeliveryStatus(date: string): DeliveryStatus {
    const target = new Date(date).getTime();
    const today = new Date();
    const msPerDay = 24 * 60 * 60 * 1000;
    const diff = Math.round((target - today.getTime()) / msPerDay);
    if (diff < 0) return 'OVERDUE';
    if (diff === 0) return 'DUE_TODAY';
    return 'UPCOMING';
  }

  getRequestPriority(priority: RequestPriority): string {
    return priority.charAt(0) + priority.slice(1).toLowerCase();
  }

  getMetrics() {
    const requests = this.purchaseRequests();
    const orders = this.purchaseOrders();
    const receipts = this.receipts();
    return {
      openRequests: requests.filter((request) => request.status !== 'REJECTED' && request.status !== 'CONVERTED').length,
      pendingApproval: requests.filter((request) => request.status === 'SUBMITTED').length,
      openPo: orders.filter((order) => order.status !== 'RECEIVED' && order.status !== 'CANCELLED').length,
      expectedDeliveries: orders.filter((order) => this.getDeliveryStatus(order.expectedDeliveryDate) !== 'RECEIVED').length,
      receivedThisMonth: receipts.length,
      purchaseValue: orders.reduce((sum, order) => sum + order.total, 0),
    };
  }

  createRequest(request: PurchaseRequest): void {
    this.purchaseRequests.set([request, ...this.purchaseRequests()]);
  }

  approveRequest(requestId: string): void {
    this.purchaseRequests.update((items) => items.map((item) => item.id === requestId ? { ...item, status: 'APPROVED' } : item));
  }

  rejectRequest(requestId: string): void {
    this.purchaseRequests.update((items) => items.map((item) => item.id === requestId ? { ...item, status: 'REJECTED' } : item));
  }

  convertToPo(requestId: string): void {
    this.purchaseRequests.update((items) => items.map((item) => item.id === requestId ? { ...item, status: 'CONVERTED' } : item));
  }

  createOrder(order: PurchaseOrder): void {
    this.purchaseOrders.set([order, ...this.purchaseOrders()]);
  }

  receiveGoods(poNumber: string, accepted: number, rejected: number): void {
    const po = this.purchaseOrders().find((order) => order.poNumber === poNumber);
    if (!po) return;
    const status = accepted >= po.items.reduce((sum, item) => sum + item.quantity, 0) ? 'RECEIVED' : 'PARTIALLY_RECEIVED';
    this.purchaseOrders.update((orders) => orders.map((order) => order.poNumber === poNumber ? { ...order, status } : order));
    this.receipts.set([
      {
        id: `grn-${Date.now()}`,
        poNumber,
        supplierId: po.supplierId,
        outletId: po.outletId,
        receivedAt: new Date().toISOString(),
        accepted,
        rejected,
        status: accepted >= po.items.reduce((sum, item) => sum + item.quantity, 0) ? 'FULL' : 'PARTIAL',
      },
      ...this.receipts(),
    ]);
  }
}
