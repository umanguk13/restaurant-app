import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import { ApiResponse, PagedResponse } from '../../core/api/api.types';
import { TenantContextService } from '../../core/services/tenant-context.service';

export type CustomerStatus = 'ACTIVE' | 'INACTIVE';

export interface Customer {
  id: string;
  organizationId: string;
  workspaceId: string;
  restaurantId: string;
  customerNumber: string;
  firstName: string;
  lastName: string;
  displayName: string | null;
  phone: string | null;
  email: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  notes: string | null;
  status: CustomerStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerAddress {
  id: string;
  customerId: string;
  label: string | null;
  recipientName: string | null;
  phone: string | null;
  addressLine1: string;
  addressLine2: string | null;
  landmark: string | null;
  city: string;
  state: string | null;
  postalCode: string | null;
  country: string;
  latitude: string | null;
  longitude: string | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerOrder {
  id: string;
  orderNumber: string;
  orderType: string;
  status: string;
  currency: string;
  grandTotal: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface CustomerListQuery {
  page: number;
  pageSize: number;
  search?: string;
  status?: CustomerStatus;
  sortBy?: 'createdAt' | 'updatedAt' | 'firstName' | 'lastName' | 'customerNumber';
  sortOrder?: 'asc' | 'desc';
}

export interface CustomerInput {
  firstName: string;
  lastName: string;
  displayName?: string | null;
  phone?: string | null;
  email?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  notes?: string | null;
  status?: CustomerStatus;
}

export interface CustomerAddressInput {
  label?: string | null;
  recipientName?: string | null;
  phone?: string | null;
  addressLine1: string;
  addressLine2?: string | null;
  landmark?: string | null;
  city: string;
  state?: string | null;
  postalCode?: string | null;
  country: string;
  latitude?: string | null;
  longitude?: string | null;
  isDefault?: boolean;
}

export interface CustomerOrderListQuery {
  page: number;
  pageSize: number;
  sortBy?: 'createdAt' | 'updatedAt' | 'orderNumber';
  sortOrder?: 'asc' | 'desc';
}

@Injectable({ providedIn: 'root' })
export class CustomersApiService {
  private readonly api = inject(ApiClientService);
  private readonly tenant = inject(TenantContextService);

  list(query: CustomerListQuery): Observable<PagedResponse<Customer>> {
    this.requireRestaurantContext();
    return this.api.getPage<Customer>('customers', {
      ...query,
      sortBy: query.sortBy ?? 'createdAt',
      sortOrder: query.sortOrder ?? 'desc',
    });
  }

  get(id: string): Observable<ApiResponse<Customer>> {
    this.requireRestaurantContext();
    return this.api.get<Customer>(`customers/${encodeURIComponent(id)}`);
  }

  create(input: CustomerInput): Observable<ApiResponse<Customer>> {
    this.requireRestaurantContext();
    return this.api.post<Customer>('customers', input);
  }

  update(id: string, input: CustomerInput): Observable<ApiResponse<Customer>> {
    this.requireRestaurantContext();
    return this.api.patch<Customer>(`customers/${encodeURIComponent(id)}`, input);
  }

  deactivate(id: string): Observable<ApiResponse<Customer>> {
    this.requireRestaurantContext();
    return this.api.delete<Customer>(`customers/${encodeURIComponent(id)}`);
  }

  listAddresses(customerId: string): Observable<PagedResponse<CustomerAddress>> {
    this.requireRestaurantContext();
    return this.api.getPage<CustomerAddress>(`customers/${encodeURIComponent(customerId)}/addresses`);
  }

  createAddress(customerId: string, input: CustomerAddressInput): Observable<ApiResponse<CustomerAddress>> {
    this.requireRestaurantContext();
    return this.api.post<CustomerAddress>(`customers/${encodeURIComponent(customerId)}/addresses`, input);
  }

  updateAddress(customerId: string, addressId: string, input: CustomerAddressInput): Observable<ApiResponse<CustomerAddress>> {
    this.requireRestaurantContext();
    return this.api.patch<CustomerAddress>(
      `customers/${encodeURIComponent(customerId)}/addresses/${encodeURIComponent(addressId)}`,
      input,
    );
  }

  deleteAddress(customerId: string, addressId: string): Observable<ApiResponse<{ ok: boolean }>> {
    this.requireRestaurantContext();
    return this.api.delete<{ ok: boolean }>(
      `customers/${encodeURIComponent(customerId)}/addresses/${encodeURIComponent(addressId)}`,
    );
  }

  listOrders(customerId: string, query: CustomerOrderListQuery): Observable<PagedResponse<CustomerOrder>> {
    this.requireRestaurantContext();
    return this.api.getPage<CustomerOrder>(`customers/${encodeURIComponent(customerId)}/orders`, {
      ...query,
      sortBy: query.sortBy ?? 'createdAt',
      sortOrder: query.sortOrder ?? 'desc',
    });
  }

  private requireRestaurantContext(): void {
    if (!this.tenant.context().restaurantId) {
      throw new Error('Select an authorized restaurant before viewing customers.');
    }
  }
}
