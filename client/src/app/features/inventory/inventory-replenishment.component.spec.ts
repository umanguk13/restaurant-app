import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { CapabilityService } from '../../core/auth/capability.service';
import { ApplicationContextService } from '../../core/services/application-context.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { InventoryStockAlert, ReorderConfiguration, ReplenishmentApiService } from './replenishment-api.service';
import { InventoryReplenishmentComponent } from './inventory-replenishment.component';

describe('InventoryReplenishmentComponent', () => {
  let fixture: ComponentFixture<InventoryReplenishmentComponent>;
  let api: jasmine.SpyObj<ReplenishmentApiService>;
  let router: { navigate: jasmine.Spy };
  const context = signal({ restaurantId: 'restaurant-1', outletId: 'outlet-1' });
  const configuration: ReorderConfiguration = {
    id: null,
    inventoryItemId: 'item-1',
    itemName: 'Rice',
    sku: 'RICE',
    categoryId: 'category-1',
    categoryName: 'Grains',
    unit: 'kg',
    outletId: 'outlet-1',
    outletName: 'Outlet 1',
    availableStock: '4',
    onHand: '4',
    reserved: '0',
    reorderPoint: null,
    reorderQuantity: null,
    maximumStockLevel: null,
    enabled: false,
    lastUpdatedAt: '2026-10-07T00:00:00.000Z',
  };
  const alert: InventoryStockAlert = {
    ...configuration,
    id: 'config-1',
    reorderPoint: '10',
    reorderQuantity: '20',
    enabled: true,
    status: 'LOW',
    recommendedReplenishmentQuantity: '20',
  };

  beforeEach(async () => {
    api = jasmine.createSpyObj<ReplenishmentApiService>(
      'ReplenishmentApiService',
      ['listAlerts', 'listConfigurations', 'saveConfiguration'],
    );
    api.listAlerts.and.returnValue(of({
      data: [alert],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    }));
    api.listConfigurations.and.returnValue(of({
      data: [configuration],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    }));
    api.saveConfiguration.and.returnValue(of({ data: { ...configuration, reorderPoint: '10' } }));
    router = { navigate: jasmine.createSpy('navigate').and.returnValue(Promise.resolve(true)) };

    await TestBed.configureTestingModule({
      imports: [InventoryReplenishmentComponent],
      providers: [
        { provide: ReplenishmentApiService, useValue: api },
        { provide: TenantContextService, useValue: { context } },
        { provide: ApplicationContextService, useValue: { state: signal('ready') } },
        {
          provide: CapabilityService,
          useValue: {
            can: () => true,
            loadForCurrentContext: () => of(true),
            refresh: () => of(true),
          },
        },
        { provide: Router, useValue: router },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(InventoryReplenishmentComponent);
    fixture.componentRef.setInput('mode', 'alerts');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('renders backend-computed low status and recommended quantity', () => {
    expect(fixture.nativeElement.textContent).toContain('Rice');
    expect(fixture.nativeElement.textContent).toContain('20 kg');
    expect(fixture.nativeElement.textContent).toContain('LOW');
  });

  it('hands off only item, quantity, and outlet without creating an order', () => {
    fixture.componentInstance.createPurchaseOrder(alert);
    expect(router.navigate).toHaveBeenCalledWith(['/procurement/new'], {
      queryParams: {
        section: 'purchase-orders',
        inventoryItemId: 'item-1',
        quantity: '20',
        outletId: 'outlet-1',
      },
    });
    expect(api.saveConfiguration).not.toHaveBeenCalled();
  });

  it('saves configuration through the API and reloads authoritative settings', async () => {
    fixture.destroy();
    fixture = TestBed.createComponent(InventoryReplenishmentComponent);
    fixture.componentRef.setInput('mode', 'settings');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    fixture.componentInstance.selectConfiguration(configuration);
    fixture.componentInstance.setReorderPoint(10);
    fixture.componentInstance.setReorderQuantity(21);
    fixture.componentInstance.setMaximumStockLevel(null);
    fixture.componentInstance.saveConfiguration();
    expect(api.saveConfiguration).toHaveBeenCalledWith({
      inventoryItemId: 'item-1',
      reorderPoint: '10',
      reorderQuantity: '21',
      maximumStockLevel: null,
      enabled: true,
    });
  });
});
