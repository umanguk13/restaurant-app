import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../../core/tokens/api-base-url.token';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { InventoryService } from './inventory.service';

describe('InventoryService', () => {
  const apiBaseUrl = 'https://api.example.test/api/v1';
  let service: InventoryService;
  let tenant: TenantContextService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: apiBaseUrl },
      ],
    });
    service = TestBed.inject(InventoryService);
    tenant = TestBed.inject(TenantContextService);
    http = TestBed.inject(HttpTestingController);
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
    tenant.setOutlets([{
      id: 'outlet-1',
      restaurantId: 'restaurant-1',
      name: 'Outlet',
      code: 'outlet-1',
      status: 'ACTIVE',
      timezone: 'UTC',
      createdAt: '',
      updatedAt: '',
    }]);
    tenant.selectOutlet('outlet-1');
  });

  afterEach(() => http.verify());

  it('loads current-context items, balances, and lookup data from the API', () => {
    service.load();
    const itemRequest = http.expectOne((request) =>
      request.url === `${apiBaseUrl}/inventory/items` &&
      request.params.get('restaurantId') === 'restaurant-1' &&
      request.params.get('outletId') === 'outlet-1' &&
      request.params.get('pageSize') === '20' &&
      request.params.get('page') === '1',
    );
    itemRequest.flush({ data: [{
      id: 'item-1', restaurantId: 'restaurant-1', outletId: null, categoryId: 'category-1',
      unitId: 'unit-1', sku: 'SKU-1', name: 'Rice', status: 'ACTIVE',
      reorderLevel: '5', trackBatch: false, trackExpiry: false,
      updatedAt: '2026-10-01T00:00:00.000Z',
    }], pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 } });
    http.expectNone(`${apiBaseUrl}/inventory/movements`);
    http.expectOne(`${apiBaseUrl}/inventory/categories/category-1`)
      .flush({ data: { id: 'category-1', name: 'Grains' } });
    http.expectOne(`${apiBaseUrl}/inventory/units/unit-1`)
      .flush({ data: { id: 'unit-1', code: 'KG', symbol: 'kg' } });
    http.expectOne((request) =>
      request.url === `${apiBaseUrl}/inventory/stock/item-1` &&
      request.params.get('outletId') === 'outlet-1',
    ).flush({ data: {
      id: 'balance-1', inventoryItemId: 'item-1', outletId: 'outlet-1',
      quantityOnHand: '10', quantityReserved: '2', quantityAvailable: '8',
      averageCost: '4', lastMovementAt: null, version: 3,
    } });

    expect(service.state()).toBe('ready');
    expect(service.inventory()[0]).toEqual(jasmine.objectContaining({
      id: 'item-1',
      name: 'Rice',
      categoryName: 'Grains',
      unit: 'kg',
      quantityOnHand: 10,
      quantityReserved: 2,
      quantityAvailable: 8,
      averageCost: 4,
      reorderLevel: 5,
    }));
    const movementRequest = http.expectOne((request) =>
      request.url === `${apiBaseUrl}/inventory/movements` &&
      request.params.get('outletId') === 'outlet-1' &&
      request.params.get('pageSize') === '100' &&
      request.params.get('sortOrder') === 'desc',
    );
    movementRequest.flush({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 0 } });
    expect(service.movementState()).toBe('empty');
  });

  it('loads immutable order-consumption history through the authenticated outlet context', () => {
    service.loadConsumptions();
    const request = http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/inventory/consumptions` &&
      candidate.params.get('page') === '1' &&
      candidate.params.get('pageSize') === '100',
    );
    expect(request.request.params.has('outletId')).toBeFalse();
    request.flush({ data: [{
      id: 'consumption-1',
      orderId: 'order-1',
      status: 'COMPLETED',
      createdAt: '2026-10-01T00:00:00.000Z',
      reversal: null,
      lines: [{
        id: 'line-1',
        orderItemId: 'order-item-1',
        menuItemName: 'Rice bowl',
        recipeName: 'Rice bowl recipe',
        recipeVersion: 2,
        inventoryItemName: 'Rice',
        sku: 'RICE',
        consumedQuantity: '0.55',
        consumedUnitCode: 'kg',
      }],
    }], pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 } });

    expect(service.consumptionState()).toBe('ready');
    expect(service.consumptions()[0].lines[0].recipeVersion).toBe(2);
  });

  it('does not issue requests without a selected outlet and exposes the access state', () => {
    tenant.selectOutlet(null);
    service.load();

    expect(service.state()).toBe('unauthorized');
    expect(service.inventory()).toEqual([]);
    http.expectNone((request) => request.url.startsWith(`${apiBaseUrl}/inventory/`));
  });

  it('keeps server search and category filters when paging and rejects pages outside the result range', () => {
    service.setInventoryFilters({ search: 'rice', categoryId: 'category-1' });
    http.expectOne((request) =>
      request.url === `${apiBaseUrl}/inventory/items` &&
      request.params.get('page') === '1' &&
      request.params.get('pageSize') === '20' &&
      request.params.get('search') === 'rice' &&
      request.params.get('categoryId') === 'category-1',
    ).flush({ data: [], pagination: { page: 1, pageSize: 20, total: 41, totalPages: 3 } });
    http.expectOne((request) => request.url === `${apiBaseUrl}/inventory/movements`)
      .flush({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 0 } });
    expect(service.inventoryTotal()).toBe(41);
    expect(service.inventoryTotalPages()).toBe(3);

    service.loadInventoryPage(2);
    http.expectOne((request) =>
      request.url === `${apiBaseUrl}/inventory/items` &&
      request.params.get('page') === '2' &&
      request.params.get('search') === 'rice' &&
      request.params.get('categoryId') === 'category-1',
    ).flush({ data: [{
      id: 'item-2', restaurantId: 'restaurant-1', outletId: null, categoryId: 'category-1',
      unitId: 'unit-1', sku: 'SKU-2', name: 'Rice flour', status: 'ACTIVE',
      reorderLevel: '4', trackBatch: false, trackExpiry: false, updatedAt: '2026-10-02T00:00:00.000Z',
    }], pagination: { page: 2, pageSize: 20, total: 41, totalPages: 3 } });
    http.expectOne(`${apiBaseUrl}/inventory/categories/category-1`)
      .flush({ data: { id: 'category-1', name: 'Grains' } });
    http.expectOne(`${apiBaseUrl}/inventory/units/unit-1`)
      .flush({ data: { id: 'unit-1', code: 'KG', symbol: 'kg' } });
    http.expectOne((request) => request.url === `${apiBaseUrl}/inventory/stock/item-2`).flush({ data: {
      id: 'balance-2', inventoryItemId: 'item-2', outletId: 'outlet-1',
      quantityOnHand: '6', quantityReserved: '1', quantityAvailable: '5',
      averageCost: '2.5', lastMovementAt: null, version: 4,
    } });
    http.expectOne((request) => request.url === `${apiBaseUrl}/inventory/movements`)
      .flush({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 0 } });
    expect(service.inventoryPage()).toBe(2);
    expect(service.inventory()[0]?.name).toBe('Rice flour');
    service.loadInventoryPage(4);
    http.expectNone((request) => request.url === `${apiBaseUrl}/inventory/items`);
  });

  it('loads persisted stock and movement detail with explicit not-found and forbidden states', () => {
    const item = {
      id: 'item-1', restaurantId: 'restaurant-1', outletId: null, categoryId: 'category-1',
      categoryName: 'Grains', sku: 'SKU-1', name: 'Rice', quantityOnHand: 10,
      quantityReserved: 2, quantityAvailable: 8, unit: 'kg', averageCost: 4,
      reorderLevel: 5, status: 'ACTIVE' as const, lastUpdated: '',
    };
    service.selectItem(item);
    http.expectOne((request) => request.url === `${apiBaseUrl}/inventory/stock/item-1`)
      .flush({ error: { code: 'NOT_FOUND', message: 'No balance.' } }, { status: 404, statusText: 'Not Found' });
    expect(service.stockDetailState()).toBe('not-found');

    const movement = {
      id: 'movement-1', itemId: 'item-1', itemName: 'Rice', type: 'PURCHASE_RECEIPT' as const,
      quantity: 2, unit: 'kg', balanceBefore: 8, balanceAfter: 10, unitCost: 4, totalCost: 8,
      outletId: 'outlet-1', reason: 'Receipt', timestamp: '2026-10-01T00:00:00.000Z',
    };
    service.selectMovement(movement);
    http.expectOne(`${apiBaseUrl}/inventory/movements/movement-1`)
      .flush({ error: { code: 'FORBIDDEN', message: 'Denied.' } }, { status: 403, statusText: 'Forbidden' });
    expect(service.movementDetailState()).toBe('unauthorized');
    expect(service.movementDetailError()).toBe("You don't have permission to perform this action.");
  });

  it('posts explicit manual consumption using the selected outlet and an idempotency key', () => {
    service.load();
    http.expectOne((request) => request.url === `${apiBaseUrl}/inventory/items`).flush({ data: [{
      id: 'item-1', restaurantId: 'restaurant-1', outletId: null, categoryId: 'category-1',
      unitId: 'unit-1', sku: 'SKU-1', name: 'Rice', status: 'ACTIVE',
      reorderLevel: '5', trackBatch: false, trackExpiry: false,
      updatedAt: '2026-10-01T00:00:00.000Z',
    }], pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 } });
    http.expectOne(`${apiBaseUrl}/inventory/categories/category-1`)
      .flush({ data: { id: 'category-1', name: 'Grains' } });
    http.expectOne(`${apiBaseUrl}/inventory/units/unit-1`)
      .flush({ data: { id: 'unit-1', code: 'KG', symbol: 'kg' } });
    http.expectOne((request) => request.url === `${apiBaseUrl}/inventory/stock/item-1`)
      .flush({ data: {
        id: 'balance-1', inventoryItemId: 'item-1', outletId: 'outlet-1',
        quantityOnHand: '10', quantityReserved: '0', quantityAvailable: '10',
        averageCost: '4', lastMovementAt: null, version: 1,
      } });
    http.expectOne((candidate) => candidate.url === `${apiBaseUrl}/inventory/movements`)
      .flush({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 0 } });

    let completed = false;
    service.consume(service.inventory()[0]!, '2', 'manual-17').subscribe(() => completed = true);
    const request = http.expectOne(`${apiBaseUrl}/inventory/stock/consume`);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Idempotency-Key')).toBeTruthy();
    expect(request.request.body).toEqual({
      inventoryItemId: 'item-1',
      outletId: 'outlet-1',
      quantity: '2',
      referenceType: 'MANUAL',
      referenceId: 'manual-17',
    });
    request.flush({ data: { movementIds: ['movement-1'] }, message: 'Stock consumed' });
    expect(completed).toBeTrue();

    const refreshRequests = http.match((candidate) =>
      candidate.url.startsWith(`${apiBaseUrl}/inventory/`) &&
      candidate.url !== `${apiBaseUrl}/inventory/stock/consume` &&
      !candidate.url.includes('/movements'),
    );
    expect(refreshRequests.length).toBe(1);
    for (const refresh of refreshRequests) refresh.flush({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 1 } });
    http.expectOne((candidate) => candidate.url === `${apiBaseUrl}/inventory/movements`)
      .flush({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 0 } });
  });

  it('applies supported movement filters and maps persisted traceability fields', () => {
    service.loadMovements({
      inventoryItemId: 'item-1',
      movementType: 'PURCHASE_RECEIPT',
      referenceType: 'GOODS_RECEIPT',
      referenceId: 'receipt-1',
      fromDate: '2026-01-01',
      toDate: '2026-01-31',
      batchNumber: 'B-1',
      lotNumber: 'L-1',
      actorUserId: 'user-1',
    });
    const request = http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/inventory/movements` &&
      candidate.params.get('inventoryItemId') === 'item-1' &&
      candidate.params.get('movementType') === 'PURCHASE_RECEIPT' &&
      candidate.params.get('referenceType') === 'GOODS_RECEIPT' &&
      candidate.params.get('referenceId') === 'receipt-1' &&
      candidate.params.get('fromDate') === '2026-01-01' &&
      candidate.params.get('toDate') === '2026-01-31' &&
      candidate.params.get('batchNumber') === 'B-1' &&
      candidate.params.get('lotNumber') === 'L-1' &&
      candidate.params.get('actorUserId') === 'user-1',
    );
    request.flush({ data: [{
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
      notes: 'Received in good condition',
      referenceType: 'GOODS_RECEIPT',
      referenceId: 'receipt-1',
      batchNumber: 'B-1',
      lotNumber: 'L-1',
      expiryDate: '2026-12-31T00:00:00.000Z',
      actorUserId: 'user-1',
    }], pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 } });
    expect(service.movements()[0]).toEqual(jasmine.objectContaining({
      balanceBefore: 10,
      balanceAfter: 15,
      unitCost: 10,
      totalCost: 50,
      referenceType: 'GOODS_RECEIPT',
      referenceId: 'receipt-1',
      batchNumber: 'B-1',
      lotNumber: 'L-1',
      actorUserId: 'user-1',
    }));
  });

  it('paginates movement history without dropping active filters', () => {
    service.loadMovements({ referenceType: 'GOODS_RECEIPT' });
    http.expectOne((request) =>
      request.url === `${apiBaseUrl}/inventory/movements` &&
      request.params.get('referenceType') === 'GOODS_RECEIPT' &&
      request.params.get('page') === '1',
    ).flush({ data: [], pagination: { page: 1, pageSize: 100, total: 101, totalPages: 2 } });
    expect(service.movementTotalPages()).toBe(2);

    service.loadMovements(undefined, 2);
    http.expectOne((request) =>
      request.url === `${apiBaseUrl}/inventory/movements` &&
      request.params.get('referenceType') === 'GOODS_RECEIPT' &&
      request.params.get('page') === '2',
    ).flush({ data: [], pagination: { page: 2, pageSize: 100, total: 101, totalPages: 2 } });
    expect(service.movementPage()).toBe(2);
  });

  it('posts stock adjustments with context outlet and an idempotency key', () => {
    const item = {
      id: 'item-1', restaurantId: 'restaurant-1', outletId: null, categoryId: 'category-1',
      categoryName: 'Grains', sku: 'SKU-1', name: 'Rice', quantityOnHand: 10,
      quantityReserved: 2, quantityAvailable: 8, unit: 'kg', averageCost: 4,
      reorderLevel: 5, status: 'ACTIVE' as const, lastUpdated: '',
    };
    service.adjust(item, { quantity: '3', direction: 'IN', reason: 'Count correction', unitCost: '10' }).subscribe();
    const request = http.expectOne(`${apiBaseUrl}/inventory/stock/adjust`);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Idempotency-Key')).toBeTruthy();
    expect(request.request.body).toEqual({
      inventoryItemId: 'item-1', outletId: 'outlet-1', quantity: '3',
      direction: 'IN', reason: 'Count correction', unitCost: '10',
    });
    request.flush({ data: { movementIds: ['movement-1'] }, message: 'Stock adjusted' });
    const refreshRequests = http.match((candidate) =>
      candidate.url.startsWith(`${apiBaseUrl}/inventory/`) && !candidate.url.includes('/movements'),
    );
    expect(refreshRequests.length).toBe(1);
    for (const refresh of refreshRequests) refresh.flush({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 0 } });
    http.expectOne((candidate) => candidate.url === `${apiBaseUrl}/inventory/movements`)
      .flush({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 0 } });
  });
});
