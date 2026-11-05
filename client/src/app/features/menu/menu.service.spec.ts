import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../../core/tokens/api-base-url.token';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { MenuService } from './menu.service';

describe('MenuService', () => {
  const apiBaseUrl = 'https://api.example.test/api/v1';
  const context = signal({
    organizationId: 'organization-1',
    workspaceId: 'workspace-1',
    restaurantId: 'restaurant-1',
    outletId: null as string | null,
  });
  const restaurants = signal([{ id: 'restaurant-1', currency: 'INR' }]);
  let service: MenuService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: apiBaseUrl },
        { provide: TenantContextService, useValue: { context, restaurants } },
      ],
    });
    service = TestBed.inject(MenuService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    context.set({
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: null,
    });
    http.verify();
  });

  it('loads persisted category, item, tax, and common-price records with pagination', async () => {
    const result = firstValueFrom(service.loadCatalog('menu-1', 2, 'cake'));
    const categoriesRequest = http.expectOne((request) =>
      request.url === `${apiBaseUrl}/menu-categories` &&
      request.params.get('menuId') === 'menu-1' &&
      request.params.get('pageSize') === '100');
    const itemsRequest = http.expectOne((request) =>
      request.url === `${apiBaseUrl}/menu-items` &&
      request.params.get('menuId') === 'menu-1' &&
      request.params.get('page') === '2' &&
      request.params.get('search') === 'cake');
    const taxRequest = http.expectOne(`${apiBaseUrl}/tax-categories?page=1&pageSize=100`);
    const pricingModeRequest = http.expectOne(`${apiBaseUrl}/catalog/pricing-mode`);
    pricingModeRequest.flush({ data: { restaurantId: 'restaurant-1', pricingMode: 'COMMON_WITH_OVERRIDES' } });

    categoriesRequest.flush({
      data: [{
        id: 'category-1',
        restaurantId: 'restaurant-1',
        menuId: 'menu-1',
        parentCategoryId: null,
        name: 'Bakery',
        code: 'bakery',
        description: null,
        imageUrl: null,
        displayOrder: 1,
        status: 'ACTIVE',
      }],
      pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
    });
    itemsRequest.flush({
      data: [{
        id: 'item-1',
        restaurantId: 'restaurant-1',
        menuId: 'menu-1',
        categoryId: 'category-1',
        sku: 'CAKE-1',
        name: 'Chocolate Cake',
        status: 'ACTIVE',
        itemType: 'OTHER',
        isVegetarian: true,
        isVegan: false,
        isAvailable: true,
        description: null,
        imageUrl: null,
        shortName: null,
        displayOrder: 1,
        preparationTimeMinutes: null,
        calorieInfo: null,
        taxCategoryId: null,
      }],
      pagination: { page: 2, pageSize: 20, total: 21, totalPages: 2 },
    });
    taxRequest.flush({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 0 } });

    const priceRequest = http.expectOne((request) =>
      request.url === `${apiBaseUrl}/menu-item-prices` &&
      request.params.get('menuItemIds') === 'item-1' &&
      request.params.get('pageSize') === '100');
    priceRequest.flush({
      data: [{
        id: 'price-1',
        menuItemId: 'item-1',
        variantId: null,
        outletId: null,
        price: '125.00',
        currency: 'INR',
        effectiveFrom: null,
        effectiveTo: null,
        isDefault: true,
        status: 'ACTIVE',
      }],
      pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
    });

    await result;
    expect(service.pagination()).toEqual({ page: 2, pageSize: 20, total: 21, totalPages: 2 });
    expect(service.menuItems()[0]?.id).toBe('item-1');
    expect(service.menuItems()[0]?.categoryName).toBe('Bakery');
    expect(service.menuItems()[0]?.basePrice).toBe('125.00');
    expect(service.menuItems()[0]?.currency).toBe('INR');
  });

  it('updates the active restaurant-wide common price instead of creating another record', async () => {
    const result = firstValueFrom(service.saveCommonPrice('item-1', '140.00'));
    const list = http.expectOne((request) =>
      request.url === `${apiBaseUrl}/menu-item-prices` &&
      request.params.get('menuItemIds') === 'item-1');
    list.flush({
      data: [{
        id: 'price-1',
        menuItemId: 'item-1',
        variantId: null,
        outletId: null,
        price: '125.00',
        currency: 'INR',
        effectiveFrom: null,
        effectiveTo: null,
        isDefault: true,
        status: 'ACTIVE',
      }],
      pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
    });
    const update = http.expectOne(`${apiBaseUrl}/menu-item-prices/price-1`);
    expect(update.request.method).toBe('PATCH');
    expect(update.request.body).toEqual({ price: '140.00', currency: 'INR', status: 'ACTIVE', isDefault: true });
    update.flush({ data: { id: 'price-1', menuItemId: 'item-1', price: '140.00' } });

    expect((await result).id).toBe('price-1');
  });

  it('updates the selected variant and outlet price independently', async () => {
    service.pricingMode.set('INDEPENDENT_OUTLET');
    const result = firstValueFrom(service.savePrice('item-1', 'variant-1', 'outlet-1', '180.00'));
    const list = http.expectOne((request) =>
      request.url === `${apiBaseUrl}/menu-item-prices` &&
      request.params.get('menuItemIds') === 'item-1');
    list.flush({
      data: [{
        id: 'price-variant-outlet',
        menuItemId: 'item-1',
        variantId: 'variant-1',
        outletId: 'outlet-1',
        price: '175.00',
        currency: 'INR',
        effectiveFrom: null,
        effectiveTo: null,
        isDefault: true,
        status: 'ACTIVE',
      }],
      pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
    });
    const update = http.expectOne(`${apiBaseUrl}/menu-item-prices/price-variant-outlet`);
    expect(update.request.method).toBe('PATCH');
    expect(update.request.body).toEqual({
      variantId: 'variant-1',
      outletId: 'outlet-1',
      price: '180.00',
      currency: 'INR',
      status: 'ACTIVE',
      isDefault: true,
    });
    update.flush({ data: { id: 'price-variant-outlet', menuItemId: 'item-1', variantId: 'variant-1', outletId: 'outlet-1', price: '180.00' } });

    expect((await result).price).toBe('180.00');
  });

  it('persists and updates the restaurant pricing mode', async () => {
    const result = firstValueFrom(service.updatePricingMode('INDEPENDENT_OUTLET'));
    const request = http.expectOne(`${apiBaseUrl}/catalog/pricing-mode`);
    expect(request.request.method).toBe('PATCH');
    request.flush({ data: { restaurantId: 'restaurant-1', pricingMode: 'INDEPENDENT_OUTLET' } });

    await expectAsync(result).toBeResolvedTo('INDEPENDENT_OUTLET');
    expect(service.pricingMode()).toBe('INDEPENDENT_OUTLET');
  });

  it('loads variants, assignments, prices, and modifier administration for an item', async () => {
    const result = firstValueFrom(service.getItemAdministration('item-1'));
    const variants = http.expectOne(`${apiBaseUrl}/menu-items/item-1/variants`);
    const attachedGroups = http.expectOne(`${apiBaseUrl}/menu-items/item-1/modifier-groups`);
    const availability = http.expectOne((request) =>
      request.url === `${apiBaseUrl}/menu-items/item-1/availability` &&
      request.params.get('pageSize') === '100');
    const prices = http.expectOne((request) =>
      request.url === `${apiBaseUrl}/menu-item-prices` &&
      request.params.get('menuItemId') === 'item-1');
    const modifierGroups = http.expectOne((request) =>
      request.url === `${apiBaseUrl}/modifier-groups` &&
      request.params.get('restaurantId') === 'restaurant-1');

    variants.flush({ data: [] });
    attachedGroups.flush({ data: [] });
    availability.flush({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 0 } });
    prices.flush({
      data: [{
        id: 'price-1',
        menuItemId: 'item-1',
        variantId: null,
        outletId: null,
        price: '125.00',
        currency: 'INR',
        effectiveFrom: null,
        effectiveTo: null,
        isDefault: true,
        status: 'ACTIVE',
      }],
      pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
    });
    modifierGroups.flush({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 0 } });

    await expectAsync(result).toBeResolvedTo(jasmine.objectContaining({
      variants: [],
      modifierGroups: [],
      attachedGroups: [],
      prices: [jasmine.objectContaining({ id: 'price-1' })],
      availability: [],
    }));
  });

  it('does not make central catalog requests from an outlet context', () => {
    context.update((value) => ({ ...value, outletId: 'outlet-1' }));

    expect(() => service.loadCatalog('menu-1')).toThrowError(/restaurant-wide context/);
    http.expectNone(`${apiBaseUrl}/menu-items`);
  });

  it('does not repopulate catalog signals when a pending load is cleared', async () => {
    const result = firstValueFrom(service.loadCatalog('menu-1'));
    const categoriesRequest = http.expectOne((request) => request.url === `${apiBaseUrl}/menu-categories`);
    const itemsRequest = http.expectOne((request) => request.url === `${apiBaseUrl}/menu-items`);
    const taxRequest = http.expectOne((request) => request.url === `${apiBaseUrl}/tax-categories`);
    const pricingModeRequest = http.expectOne(`${apiBaseUrl}/catalog/pricing-mode`);

    service.clear();
    categoriesRequest.flush({
      data: [{
        id: 'category-1',
        restaurantId: 'restaurant-1',
        menuId: 'menu-1',
        parentCategoryId: null,
        name: 'Bakery',
        code: 'bakery',
        description: null,
        imageUrl: null,
        displayOrder: 1,
        status: 'ACTIVE',
      }],
      pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
    });
    itemsRequest.flush({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } });
    taxRequest.flush({
      data: [{
        id: 'tax-1',
        restaurantId: 'restaurant-1',
        name: 'VAT',
        code: 'vat',
        rate: '5.00',
        isInclusive: false,
        status: 'ACTIVE',
      }],
      pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
    });
    pricingModeRequest.flush({ data: { restaurantId: 'restaurant-1', pricingMode: 'COMMON_WITH_OVERRIDES' } });
    await result;

    expect(service.categories()).toEqual([]);
    expect(service.menuItems()).toEqual([]);
    expect(service.taxCategories()).toEqual([]);
    expect(service.loading()).toBeFalse();
  });
});
