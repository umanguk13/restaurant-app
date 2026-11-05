import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../../core/tokens/api-base-url.token';
import { ProcurementApiService } from './procurement-api.service';

describe('ProcurementApiService purchase-order update', () => {
  const base = 'https://api.example.test/api/v1';
  let service: ProcurementApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: base },
      ],
    });
    service = TestBed.inject(ProcurementApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('uses the existing PATCH contract and returns canonical server totals without client calculation', async () => {
    const input = {
      notes: 'Supported edit', shippingAmount: '2.5',
      items: [{ inventoryItemId: 'item-1', unitId: 'unit-1', orderedQuantity: '6', unitCost: '4' }],
    };
    const result = firstValueFrom(service.updatePurchaseOrder('po-1', input));
    const patch = http.expectOne(`${base}/procurement/purchase-orders/po-1`);
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual(input);
    patch.flush({ data: { id: 'po-1', totalAmount: '26.5', status: 'DRAFT' }, message: 'Purchase order updated' });
    expect((await result).data.totalAmount).toBe('26.5');
  });

  it('propagates authorization errors instead of returning a success-shaped response', async () => {
    const result = firstValueFrom(service.updatePurchaseOrder('po-1', { notes: 'Denied' }));
    const failure = expectAsync(result).toBeRejected();
    http.expectOne(`${base}/procurement/purchase-orders/po-1`)
      .flush({ error: { code: 'FORBIDDEN', message: 'Permission revoked' } }, { status: 403, statusText: 'Forbidden' });
    await failure;
  });

  it('loads paginated purchase-order history for a supplier', async () => {
    const result = firstValueFrom(service.listSupplierPurchaseOrders('supplier-1', {
      page: 2,
      pageSize: 20,
      status: 'PARTIALLY_RECEIVED',
    }));
    const request = http.expectOne((req) =>
      req.url === `${base}/procurement/suppliers/supplier-1/purchase-orders` &&
      req.method === 'GET' &&
      req.params.get('page') === '2' &&
      req.params.get('pageSize') === '20' &&
      req.params.get('status') === 'PARTIALLY_RECEIVED',
    );
    request.flush({
      data: [{
        id: 'po-1',
        restaurantId: 'restaurant-1',
        outletId: 'outlet-1',
        supplierId: 'supplier-1',
        poNumber: 'PO-1001',
        status: 'PARTIALLY_RECEIVED',
        orderDate: '2026-11-01',
        expectedDeliveryDate: null,
        currencyCode: 'USD',
        subtotal: '100',
        discountAmount: '0',
        taxAmount: '0',
        shippingAmount: '0',
        totalAmount: '100',
      }],
      pagination: { page: 2, pageSize: 20, total: 21, totalPages: 2 },
    });

    expect((await result).data[0].poNumber).toBe('PO-1001');
  });
});
