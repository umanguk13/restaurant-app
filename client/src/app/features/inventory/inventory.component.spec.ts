import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal, WritableSignal } from '@angular/core';
import { of } from 'rxjs';
import { CapabilityService } from '../../core/auth/capability.service';
import { API_BASE_URL } from '../../core/tokens/api-base-url.token';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { InventoryComponent } from './inventory.component';

describe('InventoryComponent', () => {
  const apiBaseUrl = 'https://api.example.test/api/v1';
  let fixture: ComponentFixture<InventoryComponent>;
  let tenant: TenantContextService;
  let http: HttpTestingController;
  let mutationCapability: WritableSignal<'granted' | 'revoked' | 'unavailable'>;
  let refreshCapabilities: jasmine.Spy;

  function setupTenant(): void {
    tenant.initializeFromUser({
      id: 'user-1',
      organizationId: 'organization-1',
      email: 'user@example.test',
      firstName: 'Test',
      lastName: 'User',
      status: 'ACTIVE',
    });
    tenant.setWorkspaces([{
      id: 'workspace-1',
      organizationId: 'organization-1',
      name: 'Workspace',
      code: 'workspace-1',
      status: 'ACTIVE',
      createdAt: '',
      updatedAt: '',
    }]);
    tenant.selectWorkspace('workspace-1');
    tenant.setRestaurants([{
      id: 'restaurant-1',
      workspaceId: 'workspace-1',
      name: 'Restaurant',
      code: 'restaurant-1',
      status: 'ACTIVE',
      currency: 'USD',
      timeZone: 'UTC',
      createdAt: '',
      updatedAt: '',
    }]);
    tenant.selectRestaurant('restaurant-1');
    tenant.setOutlets([
      {
        id: 'outlet-1',
        restaurantId: 'restaurant-1',
        name: 'Outlet',
        code: 'outlet-1',
        status: 'ACTIVE',
        timezone: 'UTC',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'outlet-2',
        restaurantId: 'restaurant-1',
        name: 'Outlet 2',
        code: 'outlet-2',
        status: 'ACTIVE',
        timezone: 'UTC',
        createdAt: '',
        updatedAt: '',
      },
    ]);
    tenant.selectOutlet('outlet-1');
  }

  function flushInventory(quantity: string, includeItem = true): void {
    const categoryLists = http.match((request) =>
      request.url === `${apiBaseUrl}/inventory/categories`);
    for (const request of categoryLists) {
      request.flush({ data: [{ id: 'category-1', name: 'Grains' }], pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 } });
    }
    http.expectOne((request) =>
      request.url === `${apiBaseUrl}/inventory/items` &&
      request.params.get('pageSize') === '20',
    ).flush({ data: includeItem ? [{
      id: 'item-1', restaurantId: 'restaurant-1', outletId: null, categoryId: 'category-1',
      unitId: 'unit-1', sku: 'SKU-1', name: 'Rice', status: 'ACTIVE',
      reorderLevel: '5', trackBatch: false, trackExpiry: false,
      updatedAt: '2026-10-01T00:00:00.000Z',
    }] : [], pagination: { page: 1, pageSize: 20, total: includeItem ? 1 : 0, totalPages: 1 } });
    if (!includeItem) return;
    http.expectOne(`${apiBaseUrl}/inventory/categories/category-1`)
      .flush({ data: { id: 'category-1', name: 'Grains' } });
    http.expectOne(`${apiBaseUrl}/inventory/units/unit-1`)
      .flush({ data: { id: 'unit-1', code: 'KG', symbol: 'kg' } });
    http.expectOne((request) =>
      request.url === `${apiBaseUrl}/inventory/stock/item-1` &&
      request.params.get('outletId') === 'outlet-1',
    ).flush({ data: {
      id: 'balance-1',
      inventoryItemId: 'item-1',
      outletId: 'outlet-1',
      quantityOnHand: quantity,
      quantityReserved: '0',
      quantityAvailable: quantity,
      averageCost: '4',
      lastMovementAt: null,
      version: 1,
    } });
  }

  function flushMovements(data: unknown[] = []): void {
    http.expectOne((request) => request.url === `${apiBaseUrl}/inventory/movements`)
      .flush({ data, pagination: { page: 1, pageSize: 100, total: data.length, totalPages: data.length ? 1 : 0 } });
    fixture.detectChanges();
    const stockDetails = http.match((request) =>
      request.url === `${apiBaseUrl}/inventory/stock/item-1` &&
      request.params.get('outletId') === 'outlet-1',
    );
    const item = fixture.componentInstance.inventory()[0];
    for (const request of stockDetails) {
      request.flush({ data: {
        id: 'balance-1',
        inventoryItemId: 'item-1',
        outletId: 'outlet-1',
        quantityOnHand: String(item?.quantityOnHand ?? 10),
        quantityReserved: String(item?.quantityReserved ?? 0),
        quantityAvailable: String(item?.quantityAvailable ?? 10),
        averageCost: '4',
        lastMovementAt: null,
        version: 1,
      } });
    }
  }

  beforeEach(() => {
    mutationCapability = signal<'granted' | 'revoked' | 'unavailable'>('granted');
    refreshCapabilities = jasmine.createSpy('refreshCapabilities')
      .and.callFake(() => of(mutationCapability() === 'granted'));
    TestBed.configureTestingModule({
      imports: [InventoryComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: API_BASE_URL, useValue: apiBaseUrl },
        {
          provide: CapabilityService,
          useValue: {
            can: () => mutationCapability() === 'granted',
            canForScope: () => mutationCapability() === 'granted',
            loadForScope: () => of(true),
            refresh: refreshCapabilities,
          },
        },
      ],
    });
    tenant = TestBed.inject(TenantContextService);
    http = TestBed.inject(HttpTestingController);
    setupTenant();
    fixture = TestBed.createComponent(InventoryComponent);
  });

  afterEach(() => http.verify());

  it('renders API-backed stock and records an explicit operator consumption', () => {
    fixture.detectChanges();
    flushInventory('10');
    flushMovements();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Rice');
    expect(fixture.nativeElement.textContent).toContain('10 kg');
    expect(fixture.nativeElement.textContent).toContain('Consume Stock');

    const component = fixture.componentInstance;
    component.consumeQuantity.set('2');
    component.consumeReferenceId.set('manual-ui-note');
    component.consumeStock(component.selectedItem()!);
    const consumeRequest = http.expectOne(`${apiBaseUrl}/inventory/stock/consume`);
    expect(consumeRequest.request.method).toBe('POST');
    expect(consumeRequest.request.headers.get('Idempotency-Key')).toBeTruthy();
    expect(consumeRequest.request.body).toEqual({
      inventoryItemId: 'item-1',
      outletId: 'outlet-1',
      quantity: '2',
      referenceType: 'MANUAL',
      referenceId: 'manual-ui-note',
    });
    consumeRequest.flush({ data: { movementIds: ['movement-1'] }, message: 'Stock consumed' });

    flushInventory('8');
    flushMovements();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('8 kg');
    expect(fixture.nativeElement.textContent).toContain('Stock consumption recorded.');
  });

  it('hides stock mutations when grants are revoked or unavailable', () => {
    fixture.detectChanges();
    flushInventory('10');
    flushMovements();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('form.consume-form').length).toBe(3);

    mutationCapability.set('revoked');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('form.consume-form').length).toBe(0);

    mutationCapability.set('unavailable');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('form.consume-form').length).toBe(0);
  });

  it('clears the previous outlet data before loading the newly selected context', () => {
    fixture.detectChanges();
    flushInventory('10');
    flushMovements();
    fixture.detectChanges();

    tenant.selectOutlet('outlet-2');
    fixture.detectChanges();
    expect(fixture.componentInstance.inventory()).toEqual([]);
    const categoryList = http.expectOne((request) =>
      request.url === `${apiBaseUrl}/inventory/categories` &&
      request.params.get('restaurantId') === 'restaurant-1',
    );
    categoryList.flush({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 1 } });
    const items = http.expectOne((request) =>
      request.url === `${apiBaseUrl}/inventory/items` &&
      request.params.get('outletId') === 'outlet-2');
    items.flush({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } });
    flushMovements();
    fixture.detectChanges();
    expect(fixture.componentInstance.state()).toBe('empty');
    expect(fixture.nativeElement.textContent).not.toContain('Rice');
  });

  it('filters movements and displays persisted balance and traceability details', () => {
    fixture.detectChanges();
    flushInventory('10');
    flushMovements([{
      id: 'movement-1',
      inventoryItemId: 'item-1',
      outletId: 'outlet-1',
      movementType: 'PURCHASE_RECEIPT',
      quantity: '5',
      balanceBefore: '10',
      balanceAfter: '15',
      unitCost: '10',
      totalCost: '50',
      reason: 'Supplier delivery',
      createdAt: '2026-01-10T12:00:00.000Z',
      notes: 'Received safely',
      referenceType: 'GOODS_RECEIPT',
      referenceId: 'receipt-1',
      batchNumber: 'B-1',
      lotNumber: 'L-1',
      expiryDate: '2026-12-31T00:00:00.000Z',
      actorUserId: 'user-1',
    }]);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.workspace.set('movements');
    component.movementFilters.movementType.set('PURCHASE_RECEIPT');
    component.movementFilters.referenceId.set('receipt-1');
    component.applyMovementFilters();
    const movementRequest = http.expectOne((request) =>
      request.url === `${apiBaseUrl}/inventory/movements` &&
      request.params.get('outletId') === 'outlet-1' &&
      request.params.get('movementType') === 'PURCHASE_RECEIPT' &&
      request.params.get('referenceId') === 'receipt-1',
    );
    movementRequest.flush({ data: [{
      id: 'movement-1',
      inventoryItemId: 'item-1',
      outletId: 'outlet-1',
      movementType: 'PURCHASE_RECEIPT',
      quantity: '5',
      balanceBefore: '10',
      balanceAfter: '15',
      unitCost: '10',
      totalCost: '50',
      reason: 'Supplier delivery',
      createdAt: '2026-01-10T12:00:00.000Z',
      notes: 'Received safely',
      referenceType: 'GOODS_RECEIPT',
      referenceId: 'receipt-1',
      batchNumber: 'B-1',
      lotNumber: 'L-1',
      expiryDate: '2026-12-31T00:00:00.000Z',
      actorUserId: 'user-1',
    }], pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 } });
    fixture.detectChanges();
    component.selectMovement(component.movements()[0]!);
    http.expectOne(`${apiBaseUrl}/inventory/movements/movement-1`).flush({ data: {
      id: 'movement-1',
      inventoryItemId: 'item-1',
      outletId: 'outlet-1',
      movementType: 'PURCHASE_RECEIPT',
      quantity: '5',
      balanceBefore: '10',
      balanceAfter: '15',
      unitCost: '10',
      totalCost: '50',
      reason: 'Supplier delivery',
      createdAt: '2026-01-10T12:00:00.000Z',
      notes: 'Received safely',
      referenceType: 'GOODS_RECEIPT',
      referenceId: 'receipt-1',
      batchNumber: 'B-1',
      lotNumber: 'L-1',
      expiryDate: '2026-12-31T00:00:00.000Z',
      actorUserId: 'user-1',
    } });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('10 / 15');
    expect(fixture.nativeElement.textContent).toContain('GOODS_RECEIPT');
    expect(fixture.nativeElement.textContent).toContain('B-1 / L-1');
    expect(fixture.nativeElement.textContent).toContain('user-1');
    const sourceLink = fixture.nativeElement.querySelector('a');
    expect(sourceLink.textContent).toContain('Open goods receipt');
    expect(sourceLink.getAttribute('href')).toContain('receiptId=receipt-1');
  });

  it('records an adjustment with traceability metadata and refreshes stock and movements', () => {
    fixture.detectChanges();
    flushInventory('10');
    flushMovements();
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.adjustmentQuantity.set('3');
    component.adjustmentReason.set('Physical count');
    component.adjustmentUnitCost.set('10');
    component.adjustmentBatchNumber.set('BATCH-3');
    component.adjustStock(component.selectedItem()!);

    const adjustment = http.expectOne(`${apiBaseUrl}/inventory/stock/adjust`);
    expect(adjustment.request.headers.get('Idempotency-Key')).toBeTruthy();
    expect(adjustment.request.body).toEqual({
      inventoryItemId: 'item-1',
      outletId: 'outlet-1',
      quantity: '3',
      direction: 'IN',
      reason: 'Physical count',
      unitCost: '10',
      batchNumber: 'BATCH-3',
    });
    adjustment.flush({ data: { movementIds: ['movement-2'] }, message: 'Stock adjusted' });
    flushInventory('13');
    flushMovements();
    fixture.detectChanges();
    expect(component.adjustmentSuccess()).toBe('Stock adjustment recorded.');
    expect(component.selectedItem()?.quantityOnHand).toBe(13);
  });

  it('transfers available stock to another outlet through the authorized restaurant-scoped operation', () => {
    fixture.detectChanges();
    flushInventory('10');
    flushMovements();
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.transferDestinationOutletId.set('outlet-2');
    component.transferQuantity.set('3');
    component.transferReason.set('Outlet replenishment');
    component.transferStock(component.selectedItem()!);

    const transfer = http.expectOne(`${apiBaseUrl}/inventory/stock/transfers`);
    expect(transfer.request.method).toBe('POST');
    expect(transfer.request.headers.get('Idempotency-Key')).toBeTruthy();
    expect(transfer.request.body).toEqual({
      inventoryItemId: 'item-1',
      fromOutletId: 'outlet-1',
      toOutletId: 'outlet-2',
      quantity: '3',
      reason: 'Outlet replenishment',
    });
    transfer.flush({ data: { movements: [] } });
    flushInventory('7');
    flushMovements();
    fixture.detectChanges();
    expect(component.transferSuccess()).toContain('destination outlet');
    expect(component.selectedItem()?.quantityOnHand).toBe(7);
  });

  it('surfaces conflict and revoked-capability adjustment failures without refreshing stale stock', () => {
    fixture.detectChanges();
    flushInventory('10');
    flushMovements();
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.adjustmentQuantity.set('1');
    component.adjustmentReason.set('Correction');
    component.adjustStock(component.selectedItem()!);
    http.expectOne(`${apiBaseUrl}/inventory/stock/adjust`)
      .flush({ error: { code: 'RESOURCE_CONFLICT', message: 'Duplicate adjustment.' } }, { status: 409, statusText: 'Conflict' });
    expect(component.adjustmentError()).toBe('The requested operation conflicts with current data.');
    expect(component.adjusting()).toBeFalse();

    refreshCapabilities.and.callFake(() => {
      mutationCapability.set('revoked');
      return of(false);
    });
    component.adjustStock(component.selectedItem()!);
    http.expectOne(`${apiBaseUrl}/inventory/stock/adjust`)
      .flush({ error: { code: 'FORBIDDEN', message: 'Capability revoked.' } }, { status: 403, statusText: 'Forbidden' });
    expect(component.adjustmentError()).toBe("You don't have permission to perform this action.");
    expect(component.adjusting()).toBeFalse();
    expect(refreshCapabilities).toHaveBeenCalled();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('form.consume-form').length).toBe(0);
    http.expectNone((request) => request.url.startsWith(`${apiBaseUrl}/inventory/`) && !request.url.endsWith('/adjust'));
  });
});
