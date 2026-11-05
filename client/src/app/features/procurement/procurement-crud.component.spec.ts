import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { API_BASE_URL } from '../../core/tokens/api-base-url.token';
import { ApplicationContextService } from '../../core/services/application-context.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { CapabilityService } from '../../core/auth/capability.service';
import { ProcurementCrudComponent } from './procurement-crud.component';

describe('ProcurementCrudComponent', () => {
  const apiBaseUrl = 'https://api.example.test/api/v1';
  let fixture: ComponentFixture<ProcurementCrudComponent>;
  let tenant: TenantContextService;
  let http: HttpTestingController;
  let routeParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  function setupTenant(): void {
    tenant.initializeFromUser({
      id: 'user-1',
      organizationId: 'organization-1',
      email: 'user@example.test',
      firstName: 'Test',
      lastName: 'User',
      status: 'ACTIVE',
    });
    tenant.setWorkspaces([{ id: 'workspace-1', organizationId: 'organization-1', name: 'Workspace', code: 'workspace-1', status: 'ACTIVE', createdAt: '', updatedAt: '' }]);
    tenant.selectWorkspace('workspace-1');
    tenant.setRestaurants([{ id: 'restaurant-1', workspaceId: 'workspace-1', name: 'Restaurant', code: 'restaurant-1', status: 'ACTIVE', currency: 'USD', timeZone: 'UTC', createdAt: '', updatedAt: '' }]);
    tenant.selectRestaurant('restaurant-1');
    tenant.setOutlets([
      { id: 'outlet-1', restaurantId: 'restaurant-1', name: 'Outlet A1', code: 'A1', status: 'ACTIVE', timezone: 'UTC', createdAt: '', updatedAt: '' },
      { id: 'outlet-2', restaurantId: 'restaurant-1', name: 'Outlet A2', code: 'A2', status: 'ACTIVE', timezone: 'UTC', createdAt: '', updatedAt: '' },
    ]);
    tenant.selectOutlet('outlet-1');
  }

  function flushWorkspace(empty = false): void {
    const requests = http.match((request) =>
      [
        `${apiBaseUrl}/procurement/suppliers`,
        `${apiBaseUrl}/procurement/purchase-orders`,
        `${apiBaseUrl}/procurement/goods-receipts`,
        `${apiBaseUrl}/inventory/items`,
        `${apiBaseUrl}/inventory/units`,
      ].includes(request.url),
    );
    expect(requests.length).toBe(5);
    for (const request of requests) {
      if (request.request.url.endsWith('/suppliers')) {
        request.flush({ data: empty ? [] : [{ id: 'supplier-1', restaurantId: 'restaurant-1', code: 'SUP-1', name: 'Acceptance Supplier', status: 'ACTIVE', currencyCode: 'USD' }], pagination: { page: 1, pageSize: 100, total: empty ? 0 : 1, totalPages: 1 } });
      } else if (request.request.url.endsWith('/purchase-orders')) {
        request.flush({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 1 } });
      } else if (request.request.url.endsWith('/goods-receipts')) {
        request.flush({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 1 } });
      } else if (request.request.url.endsWith('/items')) {
        request.flush({ data: empty ? [] : [{ id: 'item-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', unitId: 'unit-1', sku: 'RICE-1', name: 'Rice', status: 'ACTIVE' }], pagination: { page: 1, pageSize: 100, total: empty ? 0 : 1, totalPages: 1 } });
      } else {
        request.flush({ data: empty ? [] : [{ id: 'unit-1', code: 'KG', name: 'Kilogram', symbol: 'kg', status: 'ACTIVE' }], pagination: { page: 1, pageSize: 100, total: empty ? 0 : 1, totalPages: 1 } });
      }

    }
  }

  async function openDraftEditor(): Promise<void> {
    fixture.detectChanges();
    flushWorkspace();
    const po = {
      id: 'po-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', supplierId: 'supplier-1',
      poNumber: 'PO-1', status: 'DRAFT' as const, orderDate: '2026-10-14', expectedDeliveryDate: null,
      currencyCode: 'USD', subtotal: '10', discountAmount: '0', taxAmount: '0', shippingAmount: '0', totalAmount: '10',
      items: [{
        id: 'line-1', purchaseOrderId: 'po-1', inventoryItemId: 'item-1', unitId: 'unit-1',
        descriptionSnapshot: 'Rice', skuSnapshot: 'RICE-1', orderedQuantity: '5', receivedQuantity: '0',
        unitCost: '2', discountAmount: '0', taxAmount: '0', totalAmount: '10',
      }],
    };
    fixture.componentInstance.editPurchaseOrder(po);
    http.expectOne(`${apiBaseUrl}/procurement/purchase-orders/po-1`).flush({ data: po });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function enterDraftValue(selector: string, value: string): Promise<HTMLInputElement> {
    const input: HTMLInputElement = fixture.nativeElement.querySelector(selector);
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return input;
  }

  beforeEach(() => {
    routeParams = new BehaviorSubject(convertToParamMap({}));
    TestBed.configureTestingModule({
      imports: [ProcurementCrudComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: routeParams.asObservable() } },
        { provide: API_BASE_URL, useValue: apiBaseUrl },
        { provide: ApplicationContextService, useValue: { state: signal('ready'), error: signal(null), selectOutlet: () => of(true) } },
        { provide: CapabilityService, useValue: { hasCapability: () => true, canForScope: () => true, loadForScope: () => of(true) } },
      ],
    });
    tenant = TestBed.inject(TenantContextService);
    http = TestBed.inject(HttpTestingController);
    setupTenant();
    fixture = TestBed.createComponent(ProcurementCrudComponent);
  });

  afterEach(() => http.verify());

  it('loads supplier, purchase order, receipt, inventory-item, and unit data from the APIs', () => {
    fixture.detectChanges();
    flushWorkspace();
    fixture.detectChanges();

    expect(fixture.componentInstance.suppliers()[0].name).toBe('Acceptance Supplier');
    expect(fixture.componentInstance.inventoryItems()[0].name).toBe('Rice');
    expect(fixture.componentInstance.purchaseOrdersState()).toBe('empty');
    expect(fixture.nativeElement.textContent).toContain('Create Purchase Order');
  });

  it('clears loaded procurement data and reloads for a newly selected outlet', () => {
    fixture.detectChanges();
    flushWorkspace();
    const component = fixture.componentInstance;
    component.suppliers.set([{
      id: 'supplier-1',
      restaurantId: 'restaurant-1',
      code: 'SUP-1',
      name: 'Acceptance Supplier',
      legalName: null,
      contactPerson: null,
      email: null,
      phone: null,
      city: null,
      state: null,
      status: 'ACTIVE',
      currencyCode: 'USD',
    }]);

    tenant.selectOutlet('outlet-2');
    fixture.detectChanges();

    expect(component.suppliers()).toEqual([]);
    expect(component.outletId()).toBe('outlet-2');
    flushWorkspace(true);
    fixture.detectChanges();
    expect(component.suppliers()).toEqual([]);
  });

  it('creates and updates supplier records through the restaurant-scoped API', () => {
    fixture.detectChanges();
    flushWorkspace();
    const component = fixture.componentInstance;
    component.createSupplier();
    component.supplierForm.setValue({
      code: 'SUP-NEW',
      name: 'New Supplier',
      legalName: '',
      contactPerson: '',
      email: '',
      phone: '',
      alternatePhone: '',
      addressLine1: '',
      addressLine2: '',
      city: '',
      state: '',
      postalCode: '',
      country: '',
      taxIdentifier: '',
      paymentTerms: '',
      creditLimit: 5000,
      currencyCode: 'USD',
      notes: '',
      status: 'ACTIVE',
    });
    component.supplierSearch.set('New');
    component.saveSupplier();

    const create = http.expectOne((request) =>
      request.method === 'POST' && request.url === `${apiBaseUrl}/procurement/suppliers`,
    );
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({
      restaurantId: 'restaurant-1',
      code: 'SUP-NEW',
      name: 'New Supplier',
      legalName: null,
      contactPerson: null,
      email: null,
      phone: null,
      alternatePhone: null,
      addressLine1: null,
      addressLine2: null,
      city: null,
      state: null,
      postalCode: null,
      country: null,
      taxIdentifier: null,
      paymentTerms: null,
      creditLimit: '5000',
      currencyCode: 'USD',
      notes: null,
      status: 'ACTIVE',
    });
    const supplier = { id: 'supplier-2', restaurantId: 'restaurant-1', code: 'SUP-NEW', name: 'New Supplier', legalName: null, contactPerson: null, email: null, phone: null, city: null, state: null, currencyCode: 'USD', status: 'ACTIVE' as const };
    create.flush({ data: supplier });
    http.expectOne(`${apiBaseUrl}/procurement/suppliers/supplier-2`).flush({ data: supplier });
    const refreshed = http.expectOne((request) =>
      request.url === `${apiBaseUrl}/procurement/suppliers` &&
      request.params.get('page') === '1' && request.params.get('search') === 'New',
    );
    refreshed.flush({ data: [supplier], pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 } });
    component.openSupplier('supplier-2');
    http.expectOne(`${apiBaseUrl}/procurement/suppliers/supplier-2`).flush({ data: supplier });
    http.expectOne((request) =>
      request.url === `${apiBaseUrl}/procurement/suppliers/supplier-2/purchase-orders` &&
      request.params.get('page') === '1' &&
      request.params.get('pageSize') === '20',
    ).flush({
      data: [],
      pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
    });
    component.editSupplier(supplier);
    http.expectOne(`${apiBaseUrl}/procurement/suppliers/supplier-2`).flush({ data: supplier });
    component.supplierForm.controls.name.setValue('Updated Supplier');
    component.saveSupplier();
    const update = http.expectOne((request) =>
      request.method === 'PATCH' && request.url === `${apiBaseUrl}/procurement/suppliers/supplier-2`,
    );
    expect(update.request.method).toBe('PATCH');
    expect(update.request.body).toEqual(jasmine.objectContaining({ name: 'Updated Supplier', code: 'SUP-NEW' }));
    update.flush({ data: { ...supplier, name: 'Updated Supplier' } });
    http.expectOne(`${apiBaseUrl}/procurement/suppliers/supplier-2`)
      .flush({ data: { ...supplier, name: 'Updated Supplier' } });
    const refreshedAfterUpdate = http.expectOne((request) =>
      request.url === `${apiBaseUrl}/procurement/suppliers` && request.params.get('search') === 'New',
    );
    refreshedAfterUpdate.flush({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } });
  });

  it('updates draft purchase-order header fields through the outlet-scoped API', () => {
    fixture.detectChanges();
    flushWorkspace();
    const component = fixture.componentInstance;
    const po = {
      id: 'po-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      supplierId: 'supplier-1',
      poNumber: 'PO-1',
      status: 'DRAFT' as const,
      orderDate: '2026-03-01',
      expectedDeliveryDate: '2026-03-05',
      currencyCode: 'USD',
      subtotal: '10.00',
      discountAmount: '0.00',
      taxAmount: '0.00',
      shippingAmount: '0.00',
      totalAmount: '10.00',
      items: [{
        id: 'po-line-1',
        purchaseOrderId: 'po-1',
        inventoryItemId: 'item-1',
        descriptionSnapshot: 'Rice',
        skuSnapshot: 'RICE-1',
        unitId: 'unit-1',
        orderedQuantity: '5',
        receivedQuantity: '0',
        unitCost: '2',
        discountAmount: '0',
        taxAmount: '0',
        totalAmount: '10',
        notes: null,
      }],
    };
    component.editPurchaseOrder(po);
    http.expectOne(`${apiBaseUrl}/procurement/purchase-orders/po-1`).flush({ data: po });
    component.purchaseOrderDate.set('2026-03-02');
    component.expectedDeliveryDate.set('2026-03-10');
    component.purchaseOrderShippingAmount.set('2.5');
    component.purchaseOrderNotes.set('Header note');
    component.purchaseOrderTerms.set('Net 30');
    component.updateDraftLine(0, { orderedQuantity: '6', unitCost: '3', taxAmount: '1', notes: 'Updated line' });
    fixture.detectChanges();
    const form: HTMLFormElement = fixture.nativeElement.querySelector('input[name="draftOrderDate"]').form;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    const update = http.expectOne((request) =>
      request.method === 'PATCH' && request.url === `${apiBaseUrl}/procurement/purchase-orders/po-1`,
    );
    expect(update.request.body).toEqual({
      supplierId: 'supplier-1',
      orderDate: '2026-03-02',
      expectedDeliveryDate: '2026-03-10',
      currencyCode: 'USD',
      shippingAmount: '2.5',
      notes: 'Header note',
      termsAndConditions: 'Net 30',
      items: [{
        inventoryItemId: 'item-1',
        unitId: 'unit-1',
        orderedQuantity: '6',
        unitCost: '3',
        discountAmount: '0',
        taxAmount: '1',
        notes: 'Updated line',
      }],
    });
    const updatedPo = {
      ...po,
      orderDate: '2026-03-02',
      expectedDeliveryDate: '2026-03-10',
      shippingAmount: '2.5',
      notes: 'Header note',
      termsAndConditions: 'Net 30',
      items: [{ ...po.items![0]!, orderedQuantity: '6', unitCost: '3', taxAmount: '1', notes: 'Updated line' }],
    };
    update.flush({ data: updatedPo });
    http.expectOne(`${apiBaseUrl}/procurement/purchase-orders/po-1`).flush({ data: updatedPo });
    flushWorkspace();
    expect(component.selectedPurchaseOrder()?.expectedDeliveryDate).toBe('2026-03-10');
    expect(component.editingPurchaseOrder()).toBeFalse();
  });

  it('refreshes an expired update capability on editor submit instead of silently dropping the save', async () => {
    fixture.detectChanges();
    flushWorkspace();
    const component = fixture.componentInstance;
    const po = {
      id: 'po-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', supplierId: 'supplier-1',
      poNumber: 'PO-1', status: 'DRAFT' as const, orderDate: '2026-10-14', expectedDeliveryDate: null, currencyCode: 'USD',
      subtotal: '10', discountAmount: '0', taxAmount: '0', shippingAmount: '0', totalAmount: '10',
      items: [{
        id: 'line-1', purchaseOrderId: 'po-1', inventoryItemId: 'item-1', unitId: 'unit-1',
        descriptionSnapshot: 'Rice', skuSnapshot: 'RICE-1', orderedQuantity: '5', receivedQuantity: '0',
        unitCost: '2', discountAmount: '0', taxAmount: '0', totalAmount: '10', notes: null,
      }],
    };
    component.editPurchaseOrder(po);
    http.expectOne(`${apiBaseUrl}/procurement/purchase-orders/po-1`).flush({ data: po });
    fixture.detectChanges();
    await fixture.whenStable();
    const notes: HTMLTextAreaElement = fixture.nativeElement.querySelector('[name="draftOrderNotes"]');
    notes.value = 'Edited through the form';
    notes.dispatchEvent(new Event('input', { bubbles: true }));
    const quantity: HTMLInputElement = fixture.nativeElement.querySelector('.draft-po-line input');
    quantity.value = '6';
    quantity.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    const capabilities = TestBed.inject(CapabilityService);
    const refresh = new Subject<boolean>();
    const can = spyOn(capabilities, 'canForScope').and.returnValue(false);
    const load = spyOn(capabilities, 'loadForScope').and.returnValue(refresh);
    const form: HTMLFormElement = notes.form!;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(load).toHaveBeenCalledWith('OUTLET', 'outlet-1');
    expect(component.busy()).toBeTrue();
    http.expectNone((request) => request.method === 'PATCH');
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(load).toHaveBeenCalledTimes(1);
    can.and.returnValue(true);
    refresh.next(true);
    refresh.complete();
    const update = http.expectOne((request) => request.method === 'PATCH');
    expect(update.request.body.notes).toBe('Edited through the form');
    expect(update.request.body.items[0].orderedQuantity).toBe('6');
    expect(component.actionSuccess()).toBeNull();
    update.flush({ error: { code: 'FORBIDDEN', message: 'Update permission revoked.' } }, { status: 403, statusText: 'Forbidden' });
    expect(component.actionError()).toBeTruthy();
    expect(component.busy()).toBeFalse();
    expect(component.editingPurchaseOrder()).toBeTrue();
  });

  it('keeps line inputs mounted and serializes numeric shipping when Save Draft is clicked', async () => {
    await openDraftEditor();
    const line = await enterDraftValue('.draft-po-line input', '6');
    expect(fixture.nativeElement.querySelector('.draft-po-line input')).toBe(line);
    await enterDraftValue('[name="draftShippingAmount"]', '2.5');
    const save: HTMLButtonElement = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.trim() === 'Save Draft')!;
    expect(save.disabled).toBeFalse();
    save.click();
    save.click();
    const patch = http.expectOne((request) => request.method === 'PATCH');
    expect(patch.request.body.shippingAmount).toBe('2.5');
    expect(patch.request.body.items[0].orderedQuantity).toBe('6');
    expect(fixture.componentInstance.actionSuccess()).toBeNull();
    patch.flush({ data: { id: 'po-1' } });
    http.expectOne(`${apiBaseUrl}/procurement/purchase-orders/po-1`)
      .flush({ error: { code: 'SERVER_ERROR', message: 'Canonical detail unavailable' } }, { status: 500, statusText: 'Server Error' });
    expect(fixture.componentInstance.actionError()).toContain('saved, but');
    expect(fixture.componentInstance.actionSuccess()).toBeNull();
  });

  it('disables unchanged and invalid draft forms and explains invalid line values', async () => {
    await openDraftEditor();
    const save = () => Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.trim() === 'Save Draft')!;
    expect(save().disabled).toBeTrue();
    await enterDraftValue('.draft-po-line input', '-1');
    expect(save().disabled).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('positive quantity');
    save().click();
    http.expectNone((request) => request.method === 'PATCH');
    await enterDraftValue('.draft-po-line input', '6');
    expect(save().disabled).toBeFalse();
  });

  it('does not mutate after a denied capability refresh and preserves the draft for feedback', async () => {
    await openDraftEditor();
    await enterDraftValue('[name="draftOrderNotes"]', 'Pending edit');
    spyOn(TestBed.inject(CapabilityService), 'loadForScope').and.returnValue(of(false));
    fixture.nativeElement.querySelector('[name="draftOrderNotes"]').form
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    http.expectNone((request) => request.method === 'PATCH');
    expect(fixture.componentInstance.actionError()).toContain('update permission is unavailable');
    expect(fixture.componentInstance.busy()).toBeFalse();
    expect(fixture.componentInstance.editingPurchaseOrder()).toBeTrue();
  });

  it('ignores a pending save authorization response after the outlet changes', async () => {
    await openDraftEditor();
    await enterDraftValue('[name="draftOrderNotes"]', 'Pending old-outlet edit');
    const refresh = new Subject<boolean>();
    const load = spyOn(TestBed.inject(CapabilityService), 'loadForScope').and.returnValue(refresh);
    fixture.nativeElement.querySelector('[name="draftOrderNotes"]').form
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    load.and.returnValue(of(true));
    tenant.selectOutlet('outlet-2');
    fixture.detectChanges();
    flushWorkspace();
    refresh.next(true);
    refresh.complete();
    http.expectNone((request) => request.method === 'PATCH');
    expect(fixture.componentInstance.selectedPurchaseOrder()).toBeNull();
    expect(fixture.componentInstance.actionSuccess()).toBeNull();
  });

  it('consumes the replenishment handoff URL so a subsequent outlet switch cannot reselect its old outlet', () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    routeParams.next(convertToParamMap({
      section: 'purchase-orders', inventoryItemId: 'item-1', quantity: '10', outletId: 'outlet-1',
    }));
    fixture.detectChanges();
    flushWorkspace();
    expect(fixture.componentInstance.inventoryItemId()).toBe('item-1');
    expect(fixture.componentInstance.orderedQuantity()).toBe('10');
    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: TestBed.inject(ActivatedRoute),
      queryParams: { inventoryItemId: null, quantity: null, outletId: null },
      queryParamsHandling: 'merge', replaceUrl: true,
    });
    http.expectNone((request) => request.method === 'POST');
  });

  it('does not send a pending draft update after the editor is destroyed', async () => {
    await openDraftEditor();
    await enterDraftValue('[name="draftOrderNotes"]', 'Pending edit');
    const refresh = new Subject<boolean>();
    spyOn(TestBed.inject(CapabilityService), 'loadForScope').and.returnValue(refresh);
    fixture.nativeElement.querySelector('[name="draftOrderNotes"]').form
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.destroy();
    refresh.next(true);
    refresh.complete();
    http.expectNone((request) => request.method === 'PATCH');
  });

  it('opens a goods receipt selected by the Inventory traceability deep link', () => {
    fixture.detectChanges();
    flushWorkspace();
    routeParams.next(convertToParamMap({ section: 'goods-receipts', receiptId: 'receipt-1' }));
    expect(fixture.componentInstance.section()).toBe('goods-receipts');
    const request = http.expectOne(`${apiBaseUrl}/procurement/goods-receipts/receipt-1`);
    request.flush({ data: {
      id: 'receipt-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      purchaseOrderId: 'po-1',
      receiptNumber: 'GR-1',
      status: 'POSTED',
      receivedAt: '2026-01-10T12:00:00.000Z',
      notes: null,
    } });
    expect(fixture.componentInstance.selectedReceipt()?.id).toBe('receipt-1');
  });

  it('creates a backend Purchase Order with selected tenant context and an idempotency key', () => {
    fixture.detectChanges();
    flushWorkspace();
    const component = fixture.componentInstance;
    component.supplierId.set('supplier-1');
    component.inventoryItemId.set('item-1');
    component.orderedQuantity.set('10');
    component.unitCost.set('2');
    component.createPurchaseOrder();

    const create = http.expectOne(`${apiBaseUrl}/procurement/purchase-orders`);
    expect(create.request.method).toBe('POST');
    expect(create.request.headers.get('Idempotency-Key')).toBeTruthy();
    expect(create.request.body).toEqual({
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      supplierId: 'supplier-1',
      orderDate: jasmine.any(String),
      expectedDeliveryDate: jasmine.any(String),
      currencyCode: 'USD',
      items: [{ inventoryItemId: 'item-1', unitId: 'unit-1', orderedQuantity: '10', unitCost: '2' }],
    });
    create.flush({ data: { id: 'po-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', supplierId: 'supplier-1', poNumber: 'PO-000001', status: 'DRAFT', orderDate: '2026-10-05', currencyCode: 'USD', totalAmount: '20', items: [] } });
    flushWorkspace();
    fixture.detectChanges();
    expect(component.selectedPurchaseOrder()?.id).toBe('po-1');
    expect(component.actionSuccess()).toContain('Purchase order created');
  });

  it('posts a receipt, refreshes the collections, and reloads the authoritative receipt detail', () => {
    fixture.detectChanges();
    flushWorkspace();
    const receipt = {
      id: 'receipt-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      purchaseOrderId: 'po-1',
      receiptNumber: 'GRN-1',
      status: 'DRAFT' as const,
      receivedAt: '2026-10-05T00:00:00.000Z',
      notes: null,
      items: [],
    };
    fixture.componentInstance.postReceipt(receipt);

    const post = http.expectOne(`${apiBaseUrl}/procurement/goods-receipts/receipt-1/post`);
    expect(post.request.method).toBe('POST');
    expect(post.request.headers.get('Idempotency-Key')).toBeTruthy();
    post.flush({ data: { ...receipt, status: 'POSTED' } });
    flushWorkspace();
    http.expectOne(`${apiBaseUrl}/procurement/goods-receipts/receipt-1`).flush({ data: { ...receipt, status: 'POSTED' } });

    expect(fixture.componentInstance.selectedReceipt()?.status).toBe('POSTED');
    expect(fixture.componentInstance.actionSuccess()).toContain('Goods receipt posted');
  });

  it('creates a receipt using the outstanding purchase-order line and decimal strings', () => {
    fixture.detectChanges();
    flushWorkspace();
    const component = fixture.componentInstance;
    component.purchaseOrders.set([{
      id: 'po-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      supplierId: 'supplier-1',
      poNumber: 'PO-1',
      status: 'APPROVED',
      orderDate: '2026-10-05',
      expectedDeliveryDate: null,
      currencyCode: 'USD',
      subtotal: '20.00',
      discountAmount: '0.00',
      taxAmount: '0.00',
      shippingAmount: '0.00',
      totalAmount: '20.00',
      items: [{
        id: 'po-item-1',
        purchaseOrderId: 'po-1',
        inventoryItemId: 'item-1',
        descriptionSnapshot: 'Rice',
        skuSnapshot: 'RICE-1',
        unitId: 'unit-1',
        orderedQuantity: '10.000000',
        receivedQuantity: '0.000000',
        unitCost: '2.000000',
        discountAmount: '0.00',
        taxAmount: '0.00',
        totalAmount: '20.00',
      }],
    }]);
    component.receiptPurchaseOrderId.set('po-1');
    component.acceptedQuantity.set('3');
    component.createGoodsReceipt();

    http.expectOne(`${apiBaseUrl}/procurement/purchase-orders/po-1`).flush({
      data: component.purchaseOrders()[0],
    });
    const create = http.expectOne(`${apiBaseUrl}/procurement/goods-receipts`);
    expect(create.request.method).toBe('POST');
    expect(create.request.headers.get('Idempotency-Key')).toBeTruthy();
    expect(create.request.body).toEqual({
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      purchaseOrderId: 'po-1',
      receivedAt: jasmine.any(String),
      items: [{
        purchaseOrderItemId: 'po-item-1',
        inventoryItemId: 'item-1',
        receivedQuantity: '3',
        acceptedQuantity: '3',
        rejectedQuantity: '0',
        unitCost: '2.000000',
      }],
    });
    create.flush({ data: { id: 'receipt-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', purchaseOrderId: 'po-1', receiptNumber: 'GRN-1', status: 'DRAFT', receivedAt: '2026-10-05T00:00:00.000Z', notes: null, items: [] } });
    flushWorkspace();
    expect(component.selectedReceipt()?.id).toBe('receipt-1');
  });

  it('surfaces a backend conflict when receipt posting is rejected', () => {
    fixture.detectChanges();
    flushWorkspace();
    fixture.componentInstance.postReceipt({
      id: 'receipt-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      purchaseOrderId: 'po-1',
      receiptNumber: 'GRN-1',
      status: 'DRAFT',
      receivedAt: '2026-10-05T00:00:00.000Z',
      notes: null,
      items: [],
    });

    http.expectOne(`${apiBaseUrl}/procurement/goods-receipts/receipt-1/post`).flush(
      { error: { code: 'RESOURCE_CONFLICT', message: 'Receipt changed during posting.' } },
      { status: 409, statusText: 'Conflict' },
    );
    expect(fixture.componentInstance.actionError()).toContain('operation conflicts with current data');
    expect(fixture.componentInstance.busy()).toBeFalse();
  });

  it('clears loaded outlet data immediately when the selected outlet changes', () => {
    fixture.detectChanges();
    flushWorkspace();
    expect(fixture.componentInstance.suppliers().length).toBe(1);

    tenant.selectOutlet('outlet-2');
    fixture.detectChanges();
    expect(fixture.componentInstance.purchaseOrders().length).toBe(0);
    expect(fixture.componentInstance.suppliers().length).toBe(0);
    flushWorkspace();
    expect(fixture.componentInstance.purchaseOrdersState()).toBe('empty');
  });

  it('surfaces a forbidden API response as an unauthorized supplier state', () => {
    fixture.detectChanges();
    const supplierRequest = http.expectOne((request) => request.url.endsWith('/procurement/suppliers'));
    supplierRequest.flush({ error: { code: 'FORBIDDEN', message: 'Permission denied' } }, { status: 403, statusText: 'Forbidden' });
    const others = http.match((request) =>
      request.url.endsWith('/procurement/purchase-orders') ||
      request.url.endsWith('/procurement/goods-receipts') ||
      request.url.endsWith('/inventory/items') ||
      request.url.endsWith('/inventory/units'),
    );
    others.forEach((request) => request.flush({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 1 } }));
    fixture.detectChanges();
    expect(fixture.componentInstance.suppliersState()).toBe('unauthorized');
  });
});
