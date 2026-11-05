import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../../core/tokens/api-base-url.token';
import { InventoryItemManagementApiService } from './inventory-item-management-api.service';

describe('InventoryItemManagementApiService', () => {
  const apiBaseUrl = 'https://api.example.test/api/v1';
  let service: InventoryItemManagementApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: apiBaseUrl },
      ],
    });
    service = TestBed.inject(InventoryItemManagementApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends creates with the selected restaurant and outlet ownership', () => {
    service.create('restaurant-1', 'outlet-1', {
      categoryId: 'category-1',
      unitId: 'unit-1',
      sku: 'RICE',
      name: 'Rice',
      description: null,
      itemType: 'RAW_MATERIAL',
      status: 'ACTIVE',
      minimumStockLevel: '0',
      reorderLevel: '5',
      reorderQuantity: '10',
      maximumStockLevel: null,
      trackBatch: false,
      trackExpiry: false,
      isPerishable: false,
      defaultCost: '2.5',
      barcode: null,
    }).subscribe();

    const request = http.expectOne(`${apiBaseUrl}/inventory/items`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(jasmine.objectContaining({
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      sku: 'RICE',
      maximumStockLevel: null,
    }));
    request.flush({ data: { id: 'item-1' }, message: 'created' });
  });

  it('loads every page of category and unit choices', () => {
    let categories: unknown[] = [];
    service.listCategories('restaurant-1').subscribe((response) => categories = response);
    http.expectOne((request) =>
      request.url === `${apiBaseUrl}/inventory/categories` && request.params.get('page') === '1',
    ).flush({ data: [{ id: 'category-1' }], pagination: { page: 1, pageSize: 100, total: 101, totalPages: 2 } });
    http.expectOne((request) =>
      request.url === `${apiBaseUrl}/inventory/categories` && request.params.get('page') === '2',
    ).flush({ data: [{ id: 'category-2' }], pagination: { page: 2, pageSize: 100, total: 101, totalPages: 2 } });
    expect(categories).toHaveSize(2);
  });
});
