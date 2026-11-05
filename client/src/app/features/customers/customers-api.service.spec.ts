import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../../core/tokens/api-base-url.token';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { CustomersApiService } from './customers-api.service';

describe('CustomersApiService', () => {
  const apiBaseUrl = 'https://api.example.test/api/v1';
  const context = signal({
    organizationId: 'organization-1',
    workspaceId: 'workspace-1',
    restaurantId: 'restaurant-1',
    outletId: 'outlet-1',
  });
  let service: CustomersApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: apiBaseUrl },
        { provide: TenantContextService, useValue: { context } },
      ],
    });
    service = TestBed.inject(CustomersApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses server-side customer search, status filtering, and pagination', async () => {
    const result = firstValueFrom(service.list({
      page: 2,
      pageSize: 20,
      search: 'Ada',
      status: 'ACTIVE',
    }));
    const request = http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/customers` &&
      candidate.params.get('page') === '2' &&
      candidate.params.get('pageSize') === '20' &&
      candidate.params.get('search') === 'Ada' &&
      candidate.params.get('status') === 'ACTIVE' &&
      candidate.params.get('sortBy') === 'createdAt' &&
      candidate.params.get('sortOrder') === 'desc' &&
      !candidate.params.has('restaurantId') &&
      !candidate.params.has('outletId'));
    request.flush({
      data: [{ id: 'customer-1', customerNumber: 'CUS-000001' }],
      pagination: { page: 2, pageSize: 20, total: 21, totalPages: 2 },
    });
    expect((await result).pagination.totalPages).toBe(2);
  });

  it('uses the supported customer CRUD routes and maps API envelopes', async () => {
    const customer = firstValueFrom(service.create({ firstName: 'Ada', lastName: 'Lovelace' }));
    const createRequest = http.expectOne(`${apiBaseUrl}/customers`);
    expect(createRequest.request.method).toBe('POST');
    expect(createRequest.request.body).toEqual({ firstName: 'Ada', lastName: 'Lovelace' });
    createRequest.flush({ data: { id: 'customer/1', firstName: 'Ada', lastName: 'Lovelace' } });
    expect((await customer).data.id).toBe('customer/1');

    const detail = firstValueFrom(service.get('customer/1'));
    http.expectOne(`${apiBaseUrl}/customers/customer%2F1`).flush({
      data: { id: 'customer/1', customerNumber: 'CUS-000001' },
    });
    expect((await detail).data.customerNumber).toBe('CUS-000001');

    const update = firstValueFrom(service.update('customer-1', { firstName: 'Augusta', lastName: 'King' }));
    const updateRequest = http.expectOne(`${apiBaseUrl}/customers/customer-1`);
    expect(updateRequest.request.method).toBe('PATCH');
    updateRequest.flush({ data: { id: 'customer-1', firstName: 'Augusta', lastName: 'King' } });
    expect((await update).data.firstName).toBe('Augusta');

    const deactivate = firstValueFrom(service.deactivate('customer-1'));
    const deactivateRequest = http.expectOne(`${apiBaseUrl}/customers/customer-1`);
    expect(deactivateRequest.request.method).toBe('DELETE');
    deactivateRequest.flush({ data: { id: 'customer-1', status: 'INACTIVE' } });
    expect((await deactivate).data.status).toBe('INACTIVE');
  });

  it('uses separate address and customer-order API paths', async () => {
    const addressList = firstValueFrom(service.listAddresses('customer-1'));
    http.expectOne(`${apiBaseUrl}/customers/customer-1/addresses`).flush({
      data: [{ id: 'address-1', addressLine1: '1 Main St' }],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });
    expect((await addressList).data[0].id).toBe('address-1');

    const orders = firstValueFrom(service.listOrders('customer-1', { page: 2, pageSize: 10 }));
    const request = http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/customers/customer-1/orders` &&
      candidate.params.get('page') === '2' &&
      candidate.params.get('pageSize') === '10' &&
      candidate.params.get('sortBy') === 'createdAt' &&
      candidate.params.get('sortOrder') === 'desc');
    request.flush({
      data: [{ id: 'order-1', orderNumber: 'ORD-000001' }],
      pagination: { page: 2, pageSize: 10, total: 11, totalPages: 2 },
    });
    expect((await orders).data[0].orderNumber).toBe('ORD-000001');
  });
});
