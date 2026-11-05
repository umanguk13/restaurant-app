import { CommonModule } from '@angular/common';
import { Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { normalizeApiError } from '../../core/api/api-error';
import { ApiResponse } from '../../core/api/api.types';
import { CapabilityService } from '../../core/auth/capability.service';
import { ApplicationContextService } from '../../core/services/application-context.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import {
  ProcurementApiService,
  ProcurementGoodsReceipt,
  ProcurementInventoryItem,
  ProcurementInventoryUnit,
  ProcurementPurchaseOrder,
  ProcurementPurchaseOrderItem,
  ProcurementSupplier,
} from './procurement-api.service';

type Section = 'suppliers' | 'purchase-orders' | 'goods-receipts';
type LoadState = 'idle' | 'loading' | 'ready' | 'empty' | 'error' | 'unauthorized' | 'context-required';
interface ReplenishmentHandoff { inventoryItemId: string; quantity: string; outletId: string; }
interface DraftPurchaseOrderLine {
  inventoryItemId: string;
  unitId: string;
  orderedQuantity: string | number | null;
  unitCost: string | number | null;
  discountAmount: string | number | null;
  taxAmount: string | number | null;
  notes: string;
}

@Component({
  selector: 'app-procurement-crud',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './procurement-crud.component.html',
  styleUrl: './procurement-crud.component.scss',
})
export class ProcurementCrudComponent {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ProcurementApiService);
  private readonly tenant = inject(TenantContextService);
  private readonly applicationContext = inject(ApplicationContextService);
  private readonly capabilities = inject(CapabilityService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private generation = 0;
  private pendingReceiptId: string | null = null;
  private pendingReplenishment: ReplenishmentHandoff | null = null;

  readonly section = signal<Section>('purchase-orders');
  readonly suppliers = signal<ProcurementSupplier[]>([]);
  readonly purchaseOrders = signal<ProcurementPurchaseOrder[]>([]);
  readonly goodsReceipts = signal<ProcurementGoodsReceipt[]>([]);
  readonly inventoryItems = signal<ProcurementInventoryItem[]>([]);
  readonly inventoryUnits = signal<ProcurementInventoryUnit[]>([]);
  readonly suppliersState = signal<LoadState>('idle');
  readonly purchaseOrdersState = signal<LoadState>('idle');
  readonly goodsReceiptsState = signal<LoadState>('idle');
  readonly inventoryState = signal<LoadState>('idle');
  readonly suppliersError = signal<string | null>(null);
  readonly purchaseOrdersError = signal<string | null>(null);
  readonly goodsReceiptsError = signal<string | null>(null);
  readonly inventoryError = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly actionSuccess = signal<string | null>(null);
  readonly busy = signal(false);
  readonly selectedPurchaseOrder = signal<ProcurementPurchaseOrder | null>(null);
  readonly editingPurchaseOrder = signal(false);
  readonly draftPurchaseOrderLines = signal<DraftPurchaseOrderLine[]>([]);
  readonly selectedReceipt = signal<ProcurementGoodsReceipt | null>(null);
  readonly selectedSupplier = signal<ProcurementSupplier | null>(null);
  readonly supplierEditorOpen = signal(false);
  readonly supplierSaving = signal(false);
  readonly supplierError = signal<string | null>(null);
  readonly supplierSearch = signal('');
  readonly supplierStatus = signal<'ALL' | 'ACTIVE' | 'INACTIVE'>('ACTIVE');
  readonly supplierPage = signal(1);
  readonly supplierTotal = signal(0);
  readonly supplierTotalPages = signal(1);
  readonly supplierPurchaseOrders = signal<ProcurementPurchaseOrder[]>([]);
  readonly supplierPurchaseOrdersLoading = signal(false);
  readonly supplierPurchaseOrdersError = signal<string | null>(null);
  readonly supplierPurchaseOrdersPage = signal(1);
  readonly supplierPurchaseOrdersTotal = signal(0);
  readonly supplierPurchaseOrdersTotalPages = signal(1);
  private supplierHistoryGeneration = 0;
  readonly purchaseOrderPage = signal(1);
  readonly purchaseOrderTotalPages = signal(1);
  readonly receiptPage = signal(1);
  readonly receiptTotalPages = signal(1);
  readonly receiptSearch = signal('');
  readonly receiptStatus = signal<'ALL' | 'DRAFT' | 'POSTED' | 'CANCELLED'>('ALL');
  readonly search = signal('');
  readonly purchaseOrderStatus = signal<'ALL' | ProcurementPurchaseOrder['status']>('ALL');
  readonly purchaseOrderReason = signal('');
  readonly supplierForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.maxLength(80)]],
    name: ['', [Validators.required, Validators.maxLength(200)]],
    legalName: [''],
    contactPerson: [''],
    email: ['', [Validators.email]],
    phone: [''],
    alternatePhone: [''],
    addressLine1: [''],
    addressLine2: [''],
    city: [''],
    state: [''],
    postalCode: [''],
    country: [''],
    taxIdentifier: [''],
    paymentTerms: [''],
    creditLimit: this.fb.control<string | number>('', { validators: [Validators.min(0)] }),
    currencyCode: ['USD', [Validators.required, Validators.maxLength(3)]],
    notes: [''],
    status: ['ACTIVE' as 'ACTIVE' | 'INACTIVE', [Validators.required]],
  });

  readonly supplierId = signal('');
  readonly purchaseOrderDate = signal('');
  readonly purchaseOrderCurrencyCode = signal('');
  readonly purchaseOrderShippingAmount = signal<string | number>('');
  readonly purchaseOrderNotes = signal('');
  readonly purchaseOrderTerms = signal('');
  readonly inventoryItemId = signal('');
  readonly orderedQuantity = signal('');
  readonly unitCost = signal('');
  readonly expectedDeliveryDate = signal('');
  readonly receiptPurchaseOrderId = signal('');
  readonly acceptedQuantity = signal('');
  readonly replenishmentHandoff = signal(false);

  readonly outlets = this.tenant.outlets;
  readonly outletId = this.tenant.outletId;
  readonly context = this.tenant.context;
  readonly activeSuppliers = () => this.suppliers().filter((supplier) => supplier.status === 'ACTIVE');
  readonly eligiblePurchaseOrders = () => this.purchaseOrders().filter((po) => po.status === 'APPROVED' || po.status === 'PARTIALLY_RECEIVED');
  readonly filteredPurchaseOrders = this.purchaseOrders;

  constructor() {
    inject(DestroyRef).onDestroy(() => { this.generation += 1; });
    this.route.queryParamMap.subscribe((params) => {
      const requested = params.get('section');
      if (requested === 'suppliers' || requested === 'purchase-orders' || requested === 'goods-receipts') this.section.set(requested);
      const receiptId = params.get('receiptId');
      if (receiptId) {
        this.section.set('goods-receipts');
        if (this.generation === 0) this.pendingReceiptId = receiptId;
        else this.openReceipt(receiptId);
      }
      const inventoryItemId = params.get('inventoryItemId');
      const quantity = params.get('quantity');
      const outletId = params.get('outletId');
      if (inventoryItemId && quantity && outletId && Number.isFinite(Number(quantity)) && Number(quantity) > 0) {
        this.section.set('purchase-orders');
        this.pendingReplenishment = { inventoryItemId, quantity, outletId };
        this.replenishmentHandoff.set(true);
        if (this.tenant.context().outletId !== outletId) {
          this.applicationContext.selectOutlet(outletId).subscribe((ready) => {
            if (!ready) this.actionError.set(this.applicationContext.error() ?? 'The replenishment outlet is not available in the current authorized context.');
          });
        }
      }
    });
    effect(() => {
      const contextState = this.applicationContext.state();
      const context = this.tenant.context();
      const receiptId = this.pendingReceiptId;
      this.pendingReceiptId = null;
      this.generation += 1;
      const generation = this.generation;
      untracked(() => {
        this.clearData();
        const context = this.tenant.context();
        if (context.outletId) {
          if (this.pendingReplenishment && this.pendingReplenishment.outletId !== context.outletId) {
            this.pendingReplenishment = null;
            this.replenishmentHandoff.set(false);
          }
          this.resetPurchaseOrderForm();
        }
        if (contextState !== 'ready') return;
        this.load(generation, context.restaurantId, context.outletId);
        if (receiptId) this.openReceipt(receiptId);
      });
    });
  }

  has(domain: string, action: string, scope: 'RESTAURANT' | 'OUTLET' = 'OUTLET'): boolean {
    const context = this.context();
    const scopeId = scope === 'RESTAURANT' ? context.restaurantId : context.outletId;
    return !!scopeId && this.capabilities.canForScope({ domain, action, scope }, scopeId);
  }

  selectSection(section: Section): void {
    this.section.set(section);
    this.actionError.set(null);
    this.actionSuccess.set(null);
    void this.router.navigate([], { relativeTo: this.route, queryParams: { section }, queryParamsHandling: 'merge' });
  }

  selectOutlet(outletId: string): void {
    this.actionError.set(null);
    this.applicationContext.selectOutlet(outletId || null).subscribe((ready) => {
      if (!ready) this.actionError.set(this.applicationContext.error() ?? 'Unable to switch outlet context.');
    });
  }

  refresh(): void {
    const current = this.context();
    const generation = ++this.generation;
    this.clearData();
    if (this.applicationContext.state() === 'ready') this.load(generation, current.restaurantId, current.outletId);
  }

  applySupplierFilters(): void {
    this.supplierPage.set(1);
    this.loadSupplierPage();
  }

  changeSupplierPage(page: number): void {
    this.loadSupplierPage(page);
  }

  applyPurchaseOrderFilters(): void {
    this.purchaseOrderPage.set(1);
    this.loadPurchaseOrderPage();
  }

  changePurchaseOrderPage(page: number): void {
    this.loadPurchaseOrderPage(page);
  }

  applyReceiptFilters(): void {
    this.receiptPage.set(1);
    this.loadReceiptPage();
  }

  changeReceiptPage(page: number): void {
    this.loadReceiptPage(page);
  }

  createSupplier(): void {
    if (!this.has('procurement-suppliers', 'CREATE', 'RESTAURANT')) return;
    this.selectedSupplier.set(null);
    this.supplierError.set(null);
    const restaurant = this.tenant.restaurants().find((item) => item.id === this.context().restaurantId);
    this.supplierForm.reset({
      code: '', name: '', legalName: '', contactPerson: '', email: '', phone: '',
      alternatePhone: '', addressLine1: '', addressLine2: '', city: '', state: '',
      postalCode: '', country: '', taxIdentifier: '', paymentTerms: '', creditLimit: '',
      currencyCode: restaurant?.currency ?? 'USD', notes: '', status: 'ACTIVE',
    });
    this.supplierEditorOpen.set(true);
  }

  openSupplier(id: string): void {
    const generation = this.generation;
    const requestGeneration = ++this.supplierHistoryGeneration;
    this.supplierError.set(null);
    this.selectedSupplier.set(null);
    this.supplierPurchaseOrders.set([]);
    this.supplierPurchaseOrdersLoading.set(false);
    this.supplierPurchaseOrdersError.set(null);
    this.api.getSupplier(id).subscribe({
      next: ({ data }) => {
        if (generation !== this.generation || requestGeneration !== this.supplierHistoryGeneration) return;
        this.selectedSupplier.set(data);
        this.supplierEditorOpen.set(false);
        this.loadSupplierPurchaseHistory(data.id, 1);
      },
      error: (error: unknown) => {
        if (generation === this.generation && requestGeneration === this.supplierHistoryGeneration) {
          this.supplierError.set(normalizeApiError(error).userMessage);
        }
      },
    });
  }

  loadSupplierPurchaseHistory(supplierId: string, page = 1): void {
    const contextGeneration = this.generation;
    const requestGeneration = ++this.supplierHistoryGeneration;
    this.supplierPurchaseOrdersPage.set(page);
    this.supplierPurchaseOrdersLoading.set(true);
    this.supplierPurchaseOrdersError.set(null);
    this.api.listSupplierPurchaseOrders(supplierId, { page, pageSize: 20 }).subscribe({
      next: (response) => {
        if (contextGeneration !== this.generation ||
            requestGeneration !== this.supplierHistoryGeneration ||
            this.selectedSupplier()?.id !== supplierId) return;
        this.supplierPurchaseOrders.set(response.data);
        this.supplierPurchaseOrdersPage.set(response.pagination.page);
        this.supplierPurchaseOrdersTotal.set(response.pagination.total);
        this.supplierPurchaseOrdersTotalPages.set(Math.max(response.pagination.totalPages, 1));
        this.supplierPurchaseOrdersLoading.set(false);
      },
      error: (error: unknown) => {
        if (contextGeneration !== this.generation ||
            requestGeneration !== this.supplierHistoryGeneration ||
            this.selectedSupplier()?.id !== supplierId) return;
        this.supplierPurchaseOrdersError.set(normalizeApiError(error).userMessage);
        this.supplierPurchaseOrdersLoading.set(false);
      },
    });
  }

  editSupplier(supplier: ProcurementSupplier): void {
    if (!this.has('procurement-suppliers', 'UPDATE', 'RESTAURANT')) return;
    const generation = this.generation;
    this.supplierError.set(null);
    this.api.getSupplier(supplier.id).subscribe({
      next: ({ data }) => {
        if (generation !== this.generation) return;
        this.selectedSupplier.set(data);
        this.populateSupplierForm(data);
        this.supplierEditorOpen.set(true);
      },
      error: (error: unknown) => {
        if (generation === this.generation) this.supplierError.set(normalizeApiError(error).userMessage);
      },
    });
  }

  private populateSupplierForm(supplier: ProcurementSupplier): void {
    this.supplierForm.reset({
      code: supplier.code,
      name: supplier.name,
      legalName: supplier.legalName ?? '',
      contactPerson: supplier.contactPerson ?? '',
      email: supplier.email ?? '',
      phone: supplier.phone ?? '',
      alternatePhone: supplier.alternatePhone ?? '',
      addressLine1: supplier.addressLine1 ?? '',
      addressLine2: supplier.addressLine2 ?? '',
      city: supplier.city ?? '',
      state: supplier.state ?? '',
      postalCode: supplier.postalCode ?? '',
      country: supplier.country ?? '',
      taxIdentifier: supplier.taxIdentifier ?? '',
      paymentTerms: supplier.paymentTerms ?? '',
      creditLimit: supplier.creditLimit ?? '',
      currencyCode: supplier.currencyCode,
      notes: supplier.notes ?? '',
      status: supplier.status,
    });
  }

  saveSupplier(): void {
    const restaurantId = this.context().restaurantId;
    if (this.supplierSaving() || this.supplierForm.invalid) {
      this.supplierForm.markAllAsTouched();
      return;
    }
    const value = this.supplierForm.getRawValue();
    const optional = (value: string | number | null | undefined) => {
      const text = typeof value === 'number' ? String(value) : value ?? '';
      return text.trim() || null;
    };
    const input = {
      code: value.code.trim(),
      name: value.name.trim(),
      legalName: optional(value.legalName),
      contactPerson: optional(value.contactPerson),
      email: optional(value.email),
      phone: optional(value.phone),
      alternatePhone: optional(value.alternatePhone),
      addressLine1: optional(value.addressLine1),
      addressLine2: optional(value.addressLine2),
      city: optional(value.city),
      state: optional(value.state),
      postalCode: optional(value.postalCode),
      country: optional(value.country),
      taxIdentifier: optional(value.taxIdentifier),
      paymentTerms: optional(value.paymentTerms),
      creditLimit: optional(value.creditLimit),
      currencyCode: value.currencyCode.trim().toUpperCase(),
      notes: optional(value.notes),
      status: value.status,
    };
    const selected = this.selectedSupplier();
    if (!restaurantId && !selected) return;
    if (!this.has('procurement-suppliers', selected ? 'UPDATE' : 'CREATE', 'RESTAURANT')) return;
    const generation = this.generation;
    this.supplierSaving.set(true);
    this.supplierError.set(null);
    const request = selected
      ? this.api.updateSupplier(selected.id, input)
      : this.api.createSupplier({ restaurantId: restaurantId!, ...input });
    request.subscribe({
      next: ({ data }) => {
        if (generation !== this.generation) return;
        this.api.getSupplier(data.id).subscribe({
          next: (canonical) => {
            if (generation !== this.generation) return;
            this.selectedSupplier.set(canonical.data);
            this.supplierEditorOpen.set(false);
            this.supplierSaving.set(false);
            this.applySupplierFilters();
          },
          error: (error: unknown) => {
            if (generation !== this.generation) return;
            this.supplierError.set(`Supplier saved, but its refreshed details could not be loaded: ${normalizeApiError(error).userMessage}`);
            this.supplierSaving.set(false);
            this.applySupplierFilters();
          },
        });
      },
      error: (error: unknown) => {
        if (generation !== this.generation) return;
        this.supplierError.set(normalizeApiError(error).userMessage);
        this.supplierSaving.set(false);
      },
    });
  }

  closeSupplierEditor(): void {
    this.supplierEditorOpen.set(false);
    this.supplierSaving.set(false);
    this.supplierError.set(null);
  }

  supplierName(id: string): string {
    return this.suppliers().find((supplier) => supplier.id === id)?.name ?? id;
  }

  itemName(id: string): string {
    return this.inventoryItems().find((item) => item.id === id)?.name ?? id;
  }

  unitLabel(id: string): string {
    const unit = this.inventoryUnits().find((item) => item.id === id);
    return unit?.symbol || unit?.code || unit?.name || id;
  }

  openPurchaseOrder(id: string): void {
    const generation = this.generation;
    this.actionError.set(null);
    this.api.getPurchaseOrder(id).subscribe({
      next: (response) => { if (generation === this.generation) this.selectedPurchaseOrder.set(response.data); },
      error: (error: unknown) => { if (generation === this.generation) this.actionError.set(normalizeApiError(error).userMessage); },
    });
  }

  openReceipt(id: string): void {
    const generation = this.generation;
    this.actionError.set(null);
    this.api.getGoodsReceipt(id).subscribe({
      next: (response) => { if (generation === this.generation) this.selectedReceipt.set(response.data); },
      error: (error: unknown) => { if (generation === this.generation) this.actionError.set(normalizeApiError(error).userMessage); },
    });
  }

  createPurchaseOrder(): void {
    const { restaurantId, outletId } = this.context();
    if (!restaurantId || !outletId || !this.supplierId() || !this.inventoryItemId() ||
        !this.orderedQuantity() || !this.unitCost()) {
      this.actionError.set('Select a supplier and inventory item, then enter quantity and unit cost.');
      return;
    }
    const item = this.inventoryItems().find((candidate) => candidate.id === this.inventoryItemId());
    const unit = item && this.inventoryUnits().find((candidate) => candidate.id === item.unitId);
    if (!item || !unit) {
      this.actionError.set('Choose an inventory item with a unit loaded from the current restaurant.');
      return;
    }
    this.runMutation(() => this.api.createPurchaseOrder({
      restaurantId,
      outletId,
      supplierId: this.supplierId(),
      orderDate: new Date().toISOString().slice(0, 10),
      expectedDeliveryDate: this.expectedDeliveryDate() || new Date().toISOString().slice(0, 10),
      currencyCode: this.tenant.restaurants().find((restaurant) => restaurant.id === restaurantId)?.currency ?? 'USD',
      items: [{ inventoryItemId: item.id, unitId: unit.id, orderedQuantity: String(this.orderedQuantity()), unitCost: String(this.unitCost()) }],
    }), 'Purchase order created.', (response) => {
      this.selectedPurchaseOrder.set(response.data);
      this.resetPurchaseOrderForm();
    });
  }

  editPurchaseOrder(po: ProcurementPurchaseOrder): void {
    if (po.status !== 'DRAFT' || this.busy()) return;
    const generation = this.generation;
    this.actionError.set(null);
    this.busy.set(true);
    this.authorizeDraftUpdate(generation, () => this.api.getPurchaseOrder(po.id).subscribe({
      next: ({ data }) => {
        if (generation !== this.generation) return;
        if (data.status !== 'DRAFT' || !data.items?.length) {
          this.actionError.set('Only a draft purchase order with at least one loaded line can be edited.');
          this.busy.set(false);
          return;
        }
        const existingItems = new Map(this.inventoryItems().map((item) => [item.id, item]));
        for (const line of data.items) {
          if (!existingItems.has(line.inventoryItemId)) {
            existingItems.set(line.inventoryItemId, {
              id: line.inventoryItemId,
              restaurantId: data.restaurantId,
              outletId: data.outletId,
              unitId: line.unitId,
              sku: line.skuSnapshot ?? '',
              name: line.descriptionSnapshot,
              status: 'ACTIVE',
            });
          }
          if (!this.inventoryUnits().some((unit) => unit.id === line.unitId)) {
            this.inventoryUnits.update((units) => [...units, {
              id: line.unitId,
              code: line.unitId,
              name: line.unitId,
              symbol: null,
              status: 'ACTIVE',
            }]);
          }
        }
        this.inventoryItems.set([...existingItems.values()]);
        this.selectedPurchaseOrder.set(data);
        this.supplierId.set(data.supplierId);
        this.purchaseOrderDate.set(data.orderDate.slice(0, 10));
        this.purchaseOrderCurrencyCode.set(data.currencyCode);
        this.purchaseOrderShippingAmount.set(data.shippingAmount);
        this.purchaseOrderNotes.set(data.notes ?? '');
        this.purchaseOrderTerms.set(data.termsAndConditions ?? '');
        this.expectedDeliveryDate.set(data.expectedDeliveryDate?.slice(0, 10) ?? '');
        this.draftPurchaseOrderLines.set(data.items.map((line) => ({
          inventoryItemId: line.inventoryItemId,
          unitId: line.unitId,
          orderedQuantity: line.orderedQuantity,
          unitCost: line.unitCost,
          discountAmount: line.discountAmount,
          taxAmount: line.taxAmount,
          notes: line.notes ?? '',
        })));
        this.editingPurchaseOrder.set(true);
        this.busy.set(false);
      },
      error: (error: unknown) => {
        if (generation !== this.generation) return;
        this.actionError.set(normalizeApiError(error).userMessage);
        this.busy.set(false);
      },
    }));
  }

  draftValidationError(): string | null {
    if (!this.supplierId() || !this.purchaseOrderDate() || !this.purchaseOrderCurrencyCode().trim()) {
      return 'Select a supplier, order date, and currency code.';
    }
    const currencyCode = this.purchaseOrderCurrencyCode().trim().toUpperCase();
    if (currencyCode.length !== 3 || !Number.isFinite(Number(this.purchaseOrderShippingAmount() || '0')) ||
        Number(this.purchaseOrderShippingAmount() || '0') < 0) {
      return 'Enter a three-letter currency code and a non-negative shipping amount.';
    }
    const lines = this.draftPurchaseOrderLines();
    if (!lines.length) {
      return 'A draft purchase order must contain at least one line.';
    }
    for (const line of lines) {
      const item = this.inventoryItems().find((candidate) => candidate.id === line.inventoryItemId);
      const quantity = Number(line.orderedQuantity);
      const unitCost = Number(line.unitCost);
      const discountAmount = Number(line.discountAmount || '0');
      const taxAmount = Number(line.taxAmount || '0');
      if (!item || item.unitId !== line.unitId || !Number.isFinite(quantity) || quantity <= 0 ||
          line.unitCost == null || line.unitCost === '' || !Number.isFinite(unitCost) || unitCost < 0 || !Number.isFinite(discountAmount) ||
          discountAmount < 0 || !Number.isFinite(taxAmount) || taxAmount < 0) {
        return 'Each line needs a valid inventory item and matching unit, positive quantity, and non-negative cost, discount, and tax.';
      }
    }
    return null;
  }

  savePurchaseOrder(form?: NgForm): void {
    const po = this.selectedPurchaseOrder();
    if (this.busy()) return;
    if (!po || po.status !== 'DRAFT' || !this.editingPurchaseOrder()) {
      this.actionError.set('Only an open draft purchase order can be saved.');
      return;
    }
    if (form?.invalid) {
      form.form.markAllAsTouched();
      this.actionError.set(this.draftValidationError() ?? 'Correct the highlighted draft fields before saving.');
      return;
    }
    const validationError = this.draftValidationError();
    if (validationError) {
      this.actionError.set(validationError);
      return;
    }
    const items = this.draftPurchaseOrderLines().map((line) => ({
        inventoryItemId: line.inventoryItemId,
        unitId: line.unitId,
        orderedQuantity: String(Number(line.orderedQuantity)),
        unitCost: String(Number(line.unitCost)),
        discountAmount: String(Number(line.discountAmount || '0')),
        taxAmount: String(Number(line.taxAmount || '0')),
        notes: line.notes.trim() || null,
    }));
    const input = {
      supplierId: this.supplierId(),
      orderDate: this.purchaseOrderDate(),
      expectedDeliveryDate: this.expectedDeliveryDate() || null,
      currencyCode: this.purchaseOrderCurrencyCode().trim().toUpperCase(),
      shippingAmount: String(this.purchaseOrderShippingAmount() || '0'),
      notes: this.purchaseOrderNotes().trim() || null,
      termsAndConditions: this.purchaseOrderTerms().trim() || null,
      items,
    };
    const generation = this.generation;
    this.busy.set(true);
    this.actionError.set(null);
    this.actionSuccess.set(null);
    this.authorizeDraftUpdate(generation, () => this.api.updatePurchaseOrder(po.id, input).subscribe({
      next: ({ data }) => {
        if (generation !== this.generation) return;
        this.api.getPurchaseOrder(data.id).subscribe({
          next: (canonical) => {
            if (generation !== this.generation) return;
            this.refresh();
            this.selectedPurchaseOrder.set(canonical.data);
            this.editingPurchaseOrder.set(false);
            this.actionSuccess.set('Draft purchase order updated.');
            this.busy.set(false);
          },
          error: (error: unknown) => {
            if (generation !== this.generation) return;
            this.actionError.set(`Purchase order saved, but its refreshed details could not be loaded: ${normalizeApiError(error).userMessage}`);
            this.busy.set(false);
          },
        });
      },
      error: (error: unknown) => {
        if (generation !== this.generation) return;
        this.actionError.set(normalizeApiError(error).userMessage);
        this.busy.set(false);
      },
    }));
  }

  private authorizeDraftUpdate(generation: number, action: () => void): void {
    const outletId = this.context().outletId;
    if (!outletId) {
      this.actionError.set('Select an authorized outlet before editing a draft.');
      this.busy.set(false);
      return;
    }
    // An expired capability returns false while scheduling its refresh. Await that refresh before acting.
    this.capabilities.loadForScope('OUTLET', outletId).subscribe({
      next: (ready) => {
        if (generation !== this.generation) return;
        if (!ready || !this.has('procurement-purchase-orders', 'UPDATE')) {
          this.actionError.set('Purchase order update permission is unavailable. Refresh your context or contact an administrator.');
          this.busy.set(false);
          return;
        }
        action();
      },
      error: (error: unknown) => {
        if (generation !== this.generation) return;
        this.actionError.set(normalizeApiError(error).userMessage);
        this.busy.set(false);
      },
    });
  }

  trackDraftLine(index: number): number {
    return index;
  }

  unitsForDraftLine(inventoryItemId: string): ProcurementInventoryUnit[] {
    const item = this.inventoryItems().find((candidate) => candidate.id === inventoryItemId);
    return item ? this.inventoryUnits().filter((unit) => unit.id === item.unitId) : [];
  }

  setDraftLineItem(index: number, inventoryItemId: string): void {
    const item = this.inventoryItems().find((candidate) => candidate.id === inventoryItemId);
    this.updateDraftLine(index, {
      inventoryItemId,
      unitId: item?.unitId ?? '',
    });
  }

  updateDraftLine(index: number, update: Partial<DraftPurchaseOrderLine>): void {
    this.draftPurchaseOrderLines.update((lines) =>
      lines.map((line, lineIndex) => lineIndex === index ? { ...line, ...update } : line));
  }

  addDraftPurchaseOrderLine(): void {
    this.draftPurchaseOrderLines.update((lines) => [...lines, {
      inventoryItemId: '',
      unitId: '',
      orderedQuantity: '',
      unitCost: '',
      discountAmount: '0',
      taxAmount: '0',
      notes: '',
    }]);
  }

  removeDraftPurchaseOrderLine(index: number): void {
    this.draftPurchaseOrderLines.update((lines) => lines.filter((_, lineIndex) => lineIndex !== index));
  }

  submitPurchaseOrder(po: ProcurementPurchaseOrder): void {
    this.runMutation(() => this.api.submitPurchaseOrder(po.id), 'Purchase order submitted.', (response) => this.openPurchaseOrder(response.data.id));
  }

  approvePurchaseOrder(po: ProcurementPurchaseOrder): void {
    this.runMutation(() => this.api.approvePurchaseOrder(po.id), 'Purchase order approved.', (response) => this.openPurchaseOrder(response.data.id));
  }

  rejectPurchaseOrder(po: ProcurementPurchaseOrder): void {
    const reason = this.purchaseOrderReason().trim();
    if (!reason || !this.has('procurement-purchase-orders', 'REJECT', 'RESTAURANT')) return;
    this.runMutation(() => this.api.rejectPurchaseOrder(po.id, reason), 'Purchase order rejected.', (response) => {
      this.purchaseOrderReason.set('');
      this.openPurchaseOrder(response.data.id);
    });
  }

  cancelPurchaseOrder(po: ProcurementPurchaseOrder): void {
    const reason = this.purchaseOrderReason().trim();
    if (!reason || !this.has('procurement-purchase-orders', 'CANCEL', 'RESTAURANT')) return;
    this.runMutation(() => this.api.cancelPurchaseOrder(po.id, reason), 'Purchase order cancelled.', (response) => {
      this.purchaseOrderReason.set('');
      this.openPurchaseOrder(response.data.id);
    });
  }

  createGoodsReceipt(): void {
    const { restaurantId, outletId } = this.context();
    const po = this.purchaseOrders().find((candidate) => candidate.id === this.receiptPurchaseOrderId());
    if (!restaurantId || !outletId || !po || !this.acceptedQuantity()) {
      this.actionError.set('Select an eligible purchase order and enter the accepted quantity.');
      return;
    }
    const generation = this.generation;
    this.api.getPurchaseOrder(po.id).subscribe({
      next: (response) => {
        if (generation !== this.generation) return;
        const order = response.data;
        const line = order.items?.find((item) => Number(item.orderedQuantity) > Number(item.receivedQuantity));
        if (!line) {
          this.actionError.set('This purchase order has no outstanding items available to receive.');
          return;
        }
        this.runMutation(() => this.api.createGoodsReceipt({
          restaurantId,
          outletId,
          purchaseOrderId: order.id,
          receivedAt: new Date().toISOString(),
          items: [{
            purchaseOrderItemId: line.id,
            inventoryItemId: line.inventoryItemId,
            receivedQuantity: String(this.acceptedQuantity()),
            acceptedQuantity: String(this.acceptedQuantity()),
            rejectedQuantity: '0',
            unitCost: line.unitCost,
          }],
        }), 'Goods receipt created. Review it and post it to update Inventory.', (created) => {
          this.selectedReceipt.set(created.data);
          this.receiptPurchaseOrderId.set('');
          this.acceptedQuantity.set('');
        });
      },
      error: (error: unknown) => { if (generation === this.generation) this.actionError.set(normalizeApiError(error).userMessage); },
    });
  }

  postReceipt(receipt: ProcurementGoodsReceipt): void {
    this.runMutation(() => this.api.postGoodsReceipt(receipt.id), 'Goods receipt posted; Inventory has been refreshed on the next load.', (response) => this.openReceipt(response.data.id));
  }

  cancelReceipt(receipt: ProcurementGoodsReceipt): void {
    this.runMutation(() => this.api.cancelGoodsReceipt(receipt.id), 'Goods receipt cancelled and stock reversed.', (response) => this.openReceipt(response.data.id));
  }

  canCreatePurchaseOrder(): boolean {
    return this.has('procurement-purchase-orders', 'CREATE') && this.inventoryState() === 'ready' && this.suppliersState() === 'ready';
  }

  canPostReceipt(): boolean { return this.has('procurement-goods-receipts', 'POST'); }
  canCancelReceipt(): boolean { return this.has('procurement-goods-receipts', 'CANCEL'); }

  purchaseOrderLine(po: ProcurementPurchaseOrder, line: ProcurementPurchaseOrderItem): string {
    return `${this.itemName(line.inventoryItemId)} · ${line.receivedQuantity} / ${line.orderedQuantity} ${this.unitLabel(line.unitId)}`;
  }

  private runMutation<T>(request: () => import('rxjs').Observable<ApiResponse<T>>, success: string, onSuccess?: (response: ApiResponse<T>) => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.actionError.set(null);
    this.actionSuccess.set(null);
    const generation = this.generation;
    request().subscribe({
      next: (response) => {
        if (generation !== this.generation) return;
        this.refresh();
        onSuccess?.(response);
        this.actionSuccess.set(success);
      },
      error: (error: unknown) => {
        if (generation !== this.generation) return;
        this.actionError.set(normalizeApiError(error).userMessage);
        this.busy.set(false);
      },
      complete: () => this.busy.set(false),
    });
  }

  private load(generation: number, restaurantId: string | null, outletId: string | null): void {
    if (!restaurantId) {
      this.suppliersState.set('context-required');
      this.purchaseOrdersState.set('context-required');
      this.goodsReceiptsState.set('context-required');
      this.inventoryState.set('context-required');
      return;
    }
    this.capabilities.loadForScope('RESTAURANT', restaurantId).subscribe();
    this.loadSupplierPage(1, generation, restaurantId);
    if (!outletId) {
      this.purchaseOrdersState.set('context-required');
      this.goodsReceiptsState.set('context-required');
      this.inventoryState.set('context-required');
      return;
    }
    this.loadPurchaseOrderPage(1, generation, restaurantId, outletId);
    this.loadReceiptPage(1, generation, restaurantId, outletId);
    this.inventoryState.set('loading');
    forkJoin({
      items: this.api.listInventoryItems(restaurantId, outletId),
      units: this.api.listInventoryUnits(restaurantId),
    }).subscribe({
      next: ({ items, units }) => {
        if (generation !== this.generation) return;
        this.inventoryItems.set(items.data);
        this.inventoryUnits.set(units.data);
        this.inventoryState.set(items.data.length ? 'ready' : 'empty');
        const handoff = this.pendingReplenishment;
        if (handoff && handoff.outletId === this.tenant.context().outletId &&
            items.data.some((item) => item.id === handoff.inventoryItemId)) {
          this.inventoryItemId.set(handoff.inventoryItemId);
          this.orderedQuantity.set(handoff.quantity);
          this.pendingReplenishment = null;
          void this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { inventoryItemId: null, quantity: null, outletId: null },
            queryParamsHandling: 'merge',
            replaceUrl: true,
          });
        }
      },
      error: (error: unknown) => { if (generation === this.generation) this.setCollectionError(error, this.inventoryState, this.inventoryError); },
    });
  }

  private loadSupplierPage(page = this.supplierPage(), generation = this.generation, restaurantId = this.context().restaurantId): void {
    if (!restaurantId) return;
    this.supplierPage.set(page);
    this.suppliersState.set('loading');
    this.suppliersError.set(null);
    const status = this.supplierStatus();
    this.api.listSuppliers(restaurantId, {
      page, pageSize: 20,
      ...(this.supplierSearch().trim() ? { search: this.supplierSearch().trim() } : {}),
      ...(status === 'ALL' ? {} : { status }),
    }).subscribe({
      next: (response) => {
        if (generation !== this.generation) return;
        this.suppliers.set(response.data);
        this.supplierTotal.set(response.pagination.total);
        this.supplierPage.set(response.pagination.page);
        this.supplierTotalPages.set(Math.max(1, response.pagination.totalPages));
        this.suppliersState.set(response.data.length ? 'ready' : 'empty');
      },
      error: (error: unknown) => { if (generation === this.generation) this.setCollectionError(error, this.suppliersState, this.suppliersError); },
    });
  }

  private loadPurchaseOrderPage(page = this.purchaseOrderPage(), generation = this.generation, restaurantId = this.context().restaurantId, outletId = this.context().outletId): void {
    if (!restaurantId || !outletId) return;
    this.purchaseOrderPage.set(page);
    this.purchaseOrdersState.set('loading');
    this.purchaseOrdersError.set(null);
    const status = this.purchaseOrderStatus();
    this.api.listPurchaseOrders(restaurantId, outletId, {
      page, pageSize: 20,
      ...(this.search().trim() ? { search: this.search().trim() } : {}),
      ...(status === 'ALL' ? {} : { status }),
    }).subscribe({
      next: (response) => {
        if (generation !== this.generation) return;
        this.purchaseOrders.set(response.data);
        this.purchaseOrderPage.set(response.pagination.page);
        this.purchaseOrderTotalPages.set(Math.max(1, response.pagination.totalPages));
        this.purchaseOrdersState.set(response.data.length ? 'ready' : 'empty');
      },
      error: (error: unknown) => { if (generation === this.generation) this.setCollectionError(error, this.purchaseOrdersState, this.purchaseOrdersError); },
    });
  }

  private loadReceiptPage(page = this.receiptPage(), generation = this.generation, restaurantId = this.context().restaurantId, outletId = this.context().outletId): void {
    if (!restaurantId || !outletId) return;
    this.receiptPage.set(page);
    this.goodsReceiptsState.set('loading');
    this.goodsReceiptsError.set(null);
    const status = this.receiptStatus();
    this.api.listGoodsReceipts(restaurantId, outletId, {
      page, pageSize: 20,
      ...(this.receiptSearch().trim() ? { receiptNumber: this.receiptSearch().trim() } : {}),
      ...(status === 'ALL' ? {} : { status }),
    }).subscribe({
      next: (response) => {
        if (generation !== this.generation) return;
        this.goodsReceipts.set(response.data);
        this.receiptPage.set(response.pagination.page);
        this.receiptTotalPages.set(Math.max(1, response.pagination.totalPages));
        this.goodsReceiptsState.set(response.data.length ? 'ready' : 'empty');
      },
      error: (error: unknown) => { if (generation === this.generation) this.setCollectionError(error, this.goodsReceiptsState, this.goodsReceiptsError); },
    });
  }

  private setCollectionError(error: unknown, state: import('@angular/core').WritableSignal<LoadState>, errorText: import('@angular/core').WritableSignal<string | null>): void {
    const normalized = normalizeApiError(error);
    state.set(normalized.status === 403 || normalized.status === 401 ? 'unauthorized' : 'error');
    errorText.set(normalized.userMessage);
  }

  private clearData(): void {
    this.suppliers.set([]);
    this.purchaseOrders.set([]);
    this.goodsReceipts.set([]);
    this.inventoryItems.set([]);
    this.inventoryUnits.set([]);
    this.selectedPurchaseOrder.set(null);
    this.editingPurchaseOrder.set(false);
    this.selectedReceipt.set(null);
    this.selectedSupplier.set(null);
    this.supplierEditorOpen.set(false);
    this.supplierSaving.set(false);
    this.supplierError.set(null);
    this.supplierPage.set(1);
    this.supplierTotal.set(0);
    this.purchaseOrderPage.set(1);
    this.receiptPage.set(1);
    this.suppliersState.set('idle');
    this.purchaseOrdersState.set('idle');
    this.goodsReceiptsState.set('idle');
    this.inventoryState.set('idle');
    this.suppliersError.set(null);
    this.purchaseOrdersError.set(null);
    this.goodsReceiptsError.set(null);
    this.inventoryError.set(null);
    this.actionError.set(null);
    this.actionSuccess.set(null);
    this.busy.set(false);
  }

  private resetPurchaseOrderForm(): void {
    this.supplierId.set('');
    this.purchaseOrderDate.set('');
    this.purchaseOrderCurrencyCode.set('');
    this.purchaseOrderShippingAmount.set('');
    this.purchaseOrderNotes.set('');
    this.purchaseOrderTerms.set('');
    this.inventoryItemId.set('');
    this.orderedQuantity.set('');
    this.unitCost.set('');
    this.expectedDeliveryDate.set('');
  }
}
