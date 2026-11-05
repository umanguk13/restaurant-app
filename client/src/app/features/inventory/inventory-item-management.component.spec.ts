import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of, Subject } from 'rxjs';
import { CapabilityService } from '../../core/auth/capability.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { InventoryItemManagementApiService, InventoryMasterItem } from './inventory-item-management-api.service';
import { InventoryItemManagementComponent } from './inventory-item-management.component';

describe('InventoryItemManagementComponent', () => {
  let fixture: ComponentFixture<InventoryItemManagementComponent>;
  let api: jasmine.SpyObj<InventoryItemManagementApiService>;
  const context = signal({ restaurantId: 'restaurant-1', outletId: 'outlet-1' });
  const outlets = signal([
    { id: 'outlet-1', name: 'Outlet One' },
    { id: 'outlet-2', name: 'Outlet Two' },
  ]);
  const capabilityService = {
    canForScope: () => true,
    loadForScope: () => of(true),
    refreshForScope: () => of(true),
  };
  const item: InventoryMasterItem = {
    id: 'item-1',
    restaurantId: 'restaurant-1',
    outletId: null,
    categoryId: 'category-1',
    unitId: 'unit-1',
    sku: 'RICE',
    name: 'Rice',
    description: 'Long grain rice',
    itemType: 'RAW_MATERIAL',
    status: 'ACTIVE',
    minimumStockLevel: '1',
    reorderLevel: '5',
    reorderQuantity: '10',
    maximumStockLevel: '50',
    trackBatch: true,
    trackExpiry: false,
    isPerishable: false,
    defaultCost: '2.5',
    barcode: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  beforeEach(async () => {
    context.set({ restaurantId: 'restaurant-1', outletId: 'outlet-1' });
    api = jasmine.createSpyObj<InventoryItemManagementApiService>(
      'InventoryItemManagementApiService',
      ['list', 'get', 'listCategories', 'listUnits', 'create', 'update'],
    );
    api.list.and.returnValue(of({ data: [item], pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 } }));
    api.listCategories.and.returnValue(of([{ id: 'category-1', code: 'GRAIN', name: 'Grains', status: 'ACTIVE' }]));
    api.listUnits.and.returnValue(of([{
      id: 'unit-1', code: 'KG', name: 'Kilogram', symbol: 'kg', unitType: 'WEIGHT',
      baseUnitCode: null, conversionFactor: '1', precision: 3, status: 'ACTIVE',
    }]));
    api.get.and.returnValue(of({ data: item }));

    await TestBed.configureTestingModule({
      imports: [InventoryItemManagementComponent],
      providers: [
        { provide: InventoryItemManagementApiService, useValue: api },
        { provide: TenantContextService, useValue: { context, outlets: outlets.asReadonly() } },
        { provide: CapabilityService, useValue: capabilityService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(InventoryItemManagementComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('loads API-backed item pages and fetches canonical item details', () => {
    expect(api.list).toHaveBeenCalledWith('restaurant-1', 'outlet-1', jasmine.objectContaining({
      page: 1,
      pageSize: 20,
      status: 'ACTIVE',
    }));
    expect(fixture.nativeElement.textContent).toContain('Rice');
    fixture.componentInstance.select(item);
    fixture.detectChanges();
    expect(api.get).toHaveBeenCalledWith('item-1');
    expect(fixture.componentInstance.selectedItem()).toEqual(item);
    expect(fixture.nativeElement.textContent).toContain('Long grain rice');
  });

  it('creates an item through the API without including stock quantity fields', () => {
    api.create.and.returnValue(of({ data: { ...item, id: 'item-2', name: 'New Rice' } }));
    const component = fixture.componentInstance;
    component.create();
    component.form.patchValue({
      sku: 'NEW-RICE',
      name: 'New Rice',
      categoryId: 'category-1',
      unitId: 'unit-1',
      description: '',
      minimumStockLevel: '0',
      reorderLevel: '2',
      reorderQuantity: '5',
      defaultCost: '3.25',
    });

    component.save();

    expect(api.create).toHaveBeenCalledWith('restaurant-1', null, jasmine.objectContaining({
      sku: 'NEW-RICE',
      name: 'New Rice',
      defaultCost: '3.25',
      maximumStockLevel: null,
    }));
    const input = api.create.calls.mostRecent().args[2];
    expect('quantityOnHand' in input).toBeFalse();
    expect(component.success()).toBe('Inventory item created.');
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('filters item listings by search, category, and item status', () => {
    const component = fixture.componentInstance;
    component.search.set('rice');
    component.categoryFilter.set('category-1');
    component.statusFilter.set('INACTIVE');
    component.applyFilters();

    expect(api.list).toHaveBeenCalledWith('restaurant-1', 'outlet-1', {
      page: 1,
      pageSize: 20,
      search: 'rice',
      categoryId: 'category-1',
      status: 'INACTIVE',
    });
  });

  it('ignores a prior outlet response after the selected context changes', () => {
    const previousPage = new Subject<{
      data: InventoryMasterItem[];
      pagination: { page: number; pageSize: number; total: number; totalPages: number };
    }>();
    api.list.and.returnValues(
      previousPage,
      of({ data: [{ ...item, id: 'item-2', outletId: 'outlet-2', name: 'Other outlet item' }],
        pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 } }),
    );

    context.set({ restaurantId: 'restaurant-1', outletId: 'outlet-2' });
    fixture.detectChanges();
    context.set({ restaurantId: 'restaurant-2', outletId: 'outlet-3' });
    fixture.detectChanges();
    previousPage.next({ data: [item], pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 } });
    fixture.detectChanges();

    expect(fixture.componentInstance.items().map(({ name }) => name)).toEqual(['Other outlet item']);
  });

  it('surfaces API failures instead of retaining a success-shaped empty state', () => {
    api.list.and.returnValue(of({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } }));
    api.listCategories.and.returnValue(of([]));
    api.listUnits.and.returnValue(of([]));
    api.get.and.returnValue(of({ data: item }));
    api.create.and.returnValue(of({ data: item }));
    const component = fixture.componentInstance;
    component.create();
    component.form.patchValue({ sku: '', name: '' });
    component.save();

    expect(component.error()).toContain('Complete the required fields');
    expect(api.create).not.toHaveBeenCalled();
  });
});
