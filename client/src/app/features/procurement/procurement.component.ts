import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ProcurementService, PurchaseOrder, PurchaseRequest, Supplier } from './procurement.service';

@Component({
  selector: 'app-procurement',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './procurement.component.html',
  styleUrl: './procurement.component.scss',
})
export class ProcurementComponent {
  private readonly procurementService = new ProcurementService();

  readonly activeTab = signal<'overview' | 'requests' | 'orders' | 'suppliers' | 'receiving' | 'history'>('overview');
  readonly requests = this.procurementService.purchaseRequests;
  readonly orders = this.procurementService.purchaseOrders;
  readonly suppliers = this.procurementService.suppliers;
  readonly receipts = this.procurementService.receipts;
  readonly metrics = computed(() => this.procurementService.getMetrics());

  readonly requestSearch = signal('');
  readonly requestStatusFilter = signal('All');
  readonly requestPriorityFilter = signal('All');

  readonly orderSearch = signal('');
  readonly orderStatusFilter = signal('All');

  readonly supplierSearch = signal('');
  readonly supplierCategoryFilter = signal('All');

  readonly filteredRequests = computed(() => {
    const query = this.requestSearch().trim().toLowerCase();
    return this.requests().filter((request) => {
      const matchesStatus = this.requestStatusFilter() === 'All' || request.status === this.requestStatusFilter();
      const matchesPriority = this.requestPriorityFilter() === 'All' || request.priority === this.requestPriorityFilter();
      const matchesQuery = !query || [request.requestNumber, request.requestedBy].join(' ').toLowerCase().includes(query);
      return matchesStatus && matchesPriority && matchesQuery;
    });
  });

  readonly filteredOrders = computed(() => {
    const query = this.orderSearch().trim().toLowerCase();
    return this.orders().filter((order) => {
      const matchesStatus = this.orderStatusFilter() === 'All' || order.status === this.orderStatusFilter();
      const matchesQuery = !query || [order.poNumber, this.supplierById(order.supplierId)?.name ?? ''].join(' ').toLowerCase().includes(query);
      return matchesStatus && matchesQuery;
    });
  });

  readonly filteredSuppliers = computed(() => {
    const query = this.supplierSearch().trim().toLowerCase();
    return this.suppliers().filter((supplier) => {
      const matchesCategory = this.supplierCategoryFilter() === 'All' || supplier.category === this.supplierCategoryFilter();
      const matchesQuery = !query || supplier.name.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });
  });

  readonly selectedSupplier = signal<Supplier | null>(this.suppliers()[0]);
  readonly selectedRequest = signal<PurchaseRequest | null>(this.requests()[0]);
  readonly selectedOrder = signal<PurchaseOrder | null>(this.orders()[0]);

  readonly tabs = ['overview', 'requests', 'orders', 'suppliers', 'receiving', 'history'];
  readonly requestStatuses = ['All', 'DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CONVERTED'];
  readonly requestPriorities = ['All', 'LOW', 'NORMAL', 'HIGH', 'URGENT'];
  readonly poStatuses = ['All', 'DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'];
  readonly supplierCategories = ['All', 'Vegetables', 'Dairy', 'Grains', 'Beverages', 'Packaging'];

  supplierById(id: string): Supplier | undefined {
    return this.suppliers().find((supplier) => supplier.id === id);
  }

  requestTotal(request: PurchaseRequest): number {
    return request.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  }

  orderTotal(order: PurchaseOrder): number {
    return order.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  }

  formatCurrency(value: number): string {
    return `₹${value.toLocaleString('en-IN')}`;
  }

  getStatusClass(status: string): string {
    const normalized = status.toLowerCase();
    if (normalized.includes('approved') || normalized.includes('received')) return 'approved';
    if (normalized.includes('rejected') || normalized.includes('cancelled')) return 'rejected';
    if (normalized.includes('pending') || normalized.includes('submitted') || normalized.includes('draft')) return 'pending';
    return 'neutral';
  }

  approveRequest(request: PurchaseRequest): void {
    this.procurementService.approveRequest(request.id);
    this.selectedRequest.set({ ...request, status: 'APPROVED' });
  }

  rejectRequest(request: PurchaseRequest): void {
    this.procurementService.rejectRequest(request.id);
    this.selectedRequest.set({ ...request, status: 'REJECTED' });
  }

  convertToPo(request: PurchaseRequest): void {
    this.procurementService.convertToPo(request.id);
    this.selectedRequest.set({ ...request, status: 'CONVERTED' });
  }
}
