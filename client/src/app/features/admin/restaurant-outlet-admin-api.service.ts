import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import { ApiResponse, PagedResponse } from '../../core/api/api.types';
import { TenantContextService } from '../../core/services/tenant-context.service';

export type AdministrationStatus = 'ACTIVE' | 'INACTIVE';

export interface RestaurantRecord {
  id: string;
  workspaceId: string;
  name: string;
  code: string;
  legalName: string | null;
  status: AdministrationStatus;
  timezone: string;
  currency: string;
  locale: string;
  createdAt: string;
  updatedAt: string;
}

export interface RestaurantInput {
  name: string;
  code: string;
  legalName?: string | null;
  status?: AdministrationStatus;
  timezone: string;
  currency: string;
  locale: string;
}

export interface RestaurantCreateInput extends RestaurantInput {
  workspaceId: string;
}

export interface OutletRecord {
  id: string;
  restaurantId: string;
  name: string;
  code: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string | null;
  country: string;
  postalCode: string | null;
  phone: string | null;
  email: string | null;
  status: AdministrationStatus;
  timezone: string;
  currency: string;
  createdAt: string;
  updatedAt: string;
}

export interface OutletInput {
  name: string;
  code: string;
  addressLine1: string;
  addressLine2?: string | null;
  city: string;
  state?: string | null;
  country: string;
  postalCode?: string | null;
  phone?: string | null;
  email?: string | null;
  status?: AdministrationStatus;
  timezone: string;
  currency: string;
}

export interface OutletCreateInput extends OutletInput {
  restaurantId: string;
}

export interface AdministrationListQuery {
  page: number;
  pageSize: number;
  sortBy: 'name' | 'createdAt';
  sortOrder: 'asc' | 'desc';
  organizationId?: string;
  workspaceId?: string;
  restaurantId?: string;
}

@Injectable({ providedIn: 'root' })
export class RestaurantOutletAdminApiService {
  private readonly api = inject(ApiClientService);
  private readonly tenant = inject(TenantContextService);

  listRestaurants(query: Omit<AdministrationListQuery, 'restaurantId'>): Observable<PagedResponse<RestaurantRecord>> {
    const context = this.requireOrganizationContext();
    if (query.organizationId !== context.organizationId ||
        (context.workspaceId && query.workspaceId !== context.workspaceId)) {
      throw new Error('Restaurant listing must use the authenticated organization and selected workspace.');
    }
    return this.api.getPage<RestaurantRecord>('restaurants', query);
  }

  getRestaurant(id: string): Observable<ApiResponse<RestaurantRecord>> {
    this.requireOrganizationContext();
    return this.api.get<RestaurantRecord>(`restaurants/${encodeURIComponent(id)}`);
  }

  createRestaurant(input: RestaurantCreateInput): Observable<ApiResponse<RestaurantRecord>> {
    const context = this.requireOrganizationContext();
    if (!context.workspaceId || input.workspaceId !== context.workspaceId) {
      throw new Error('Select the authorized parent workspace before creating a restaurant.');
    }
    return this.api.post<RestaurantRecord>('restaurants', input);
  }

  updateRestaurant(id: string, input: RestaurantInput): Observable<ApiResponse<RestaurantRecord>> {
    this.requireOrganizationContext();
    return this.api.patch<RestaurantRecord>(`restaurants/${encodeURIComponent(id)}`, input);
  }

  listOutlets(query: Omit<AdministrationListQuery, 'organizationId' | 'workspaceId'>): Observable<PagedResponse<OutletRecord>> {
    const context = this.requireRestaurantContext();
    if (query.restaurantId !== context.restaurantId) {
      throw new Error('Outlet listing must use the selected restaurant.');
    }
    return this.api.getPage<OutletRecord>('outlets', query);
  }

  listOutletsForRestaurant(restaurantId: string, query: Pick<AdministrationListQuery, 'page' | 'pageSize'>): Observable<PagedResponse<OutletRecord>> {
    this.requireOrganizationContext();
    if (!restaurantId) {
      throw new Error('A restaurant identifier is required to list its outlets.');
    }
    return this.api.getPage<OutletRecord>('outlets', {
      page: query.page,
      pageSize: query.pageSize,
      sortBy: 'name',
      sortOrder: 'asc',
      restaurantId,
    });
  }

  getOutlet(id: string): Observable<ApiResponse<OutletRecord>> {
    this.requireRestaurantContext();
    return this.api.get<OutletRecord>(`outlets/${encodeURIComponent(id)}`);
  }

  createOutlet(input: OutletCreateInput): Observable<ApiResponse<OutletRecord>> {
    const context = this.requireRestaurantContext();
    if (input.restaurantId !== context.restaurantId) {
      throw new Error('An outlet must belong to the selected restaurant.');
    }
    return this.api.post<OutletRecord>('outlets', input);
  }

  updateOutlet(id: string, input: OutletInput): Observable<ApiResponse<OutletRecord>> {
    this.requireRestaurantContext();
    return this.api.patch<OutletRecord>(`outlets/${encodeURIComponent(id)}`, input);
  }

  private requireOrganizationContext(): { organizationId: string; workspaceId: string | null } {
    const { organizationId, workspaceId } = this.tenant.context();
    if (!organizationId) throw new Error('An authenticated organization context is required.');
    return { organizationId, workspaceId };
  }

  private requireRestaurantContext(): { organizationId: string; restaurantId: string } {
    const context = this.requireOrganizationContext();
    const restaurantId = this.tenant.context().restaurantId;
    if (!context.workspaceId || !restaurantId) {
      throw new Error('Select an authorized restaurant before managing outlets.');
    }
    return { organizationId: context.organizationId, restaurantId };
  }
}
