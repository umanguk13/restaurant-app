import { Injectable, inject } from '@angular/core';
import { Observable, of, switchMap } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import { ApiResponse, PagedResponse } from '../../core/api/api.types';

export type InventoryItemType = 'RAW_MATERIAL' | 'PACKAGING' | 'CONSUMABLE' | 'OTHER';
export type InventoryItemStatus = 'ACTIVE' | 'INACTIVE';

export interface InventoryMasterItem {
  id: string;
  restaurantId: string;
  outletId: string | null;
  categoryId: string;
  unitId: string;
  sku: string;
  name: string;
  description: string | null;
  itemType: InventoryItemType;
  status: InventoryItemStatus;
  minimumStockLevel: string;
  reorderLevel: string;
  reorderQuantity: string;
  maximumStockLevel: string | null;
  trackBatch: boolean;
  trackExpiry: boolean;
  isPerishable: boolean;
  defaultCost: string;
  barcode: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryMasterCategory {
  id: string;
  code: string;
  name: string;
  status: InventoryItemStatus;
}

export interface InventoryMasterUnit {
  id: string;
  code: string;
  name: string;
  symbol: string | null;
  unitType: 'WEIGHT' | 'VOLUME' | 'COUNT' | 'LENGTH' | 'OTHER';
  baseUnitCode: string | null;
  conversionFactor: string;
  precision: number;
  status: InventoryItemStatus;
}

export interface InventoryMasterItemInput {
  categoryId: string;
  unitId: string;
  sku: string;
  name: string;
  description: string | null;
  itemType: InventoryItemType;
  status: InventoryItemStatus;
  minimumStockLevel: string;
  reorderLevel: string;
  reorderQuantity: string;
  maximumStockLevel: string | null;
  trackBatch: boolean;
  trackExpiry: boolean;
  isPerishable: boolean;
  defaultCost: string;
  barcode: string | null;
}

@Injectable({ providedIn: 'root' })
export class InventoryItemManagementApiService {
  private readonly api = inject(ApiClientService);

  list(
    restaurantId: string,
    outletId: string | null,
    query: { page: number; pageSize: number; search?: string; categoryId?: string; status?: InventoryItemStatus },
  ): Observable<PagedResponse<InventoryMasterItem>> {
    return this.api.getPage<InventoryMasterItem>('inventory/items', {
      restaurantId,
      ...(outletId ? { outletId } : {}),
      ...query,
    });
  }

  get(id: string): Observable<ApiResponse<InventoryMasterItem>> {
    return this.api.get<InventoryMasterItem>(`inventory/items/${encodeURIComponent(id)}`);
  }

  listCategories(restaurantId: string): Observable<InventoryMasterCategory[]> {
    return this.listAllPages<InventoryMasterCategory>('inventory/categories', restaurantId, 1, []);
  }

  listUnits(restaurantId: string): Observable<InventoryMasterUnit[]> {
    return this.listAllPages<InventoryMasterUnit>('inventory/units', restaurantId, 1, []);
  }

  create(restaurantId: string, outletId: string | null, input: InventoryMasterItemInput): Observable<ApiResponse<InventoryMasterItem>> {
    return this.api.post<InventoryMasterItem>('inventory/items', { restaurantId, outletId, ...input });
  }

  update(id: string, outletId: string | null, input: InventoryMasterItemInput): Observable<ApiResponse<InventoryMasterItem>> {
    return this.api.patch<InventoryMasterItem>(`inventory/items/${encodeURIComponent(id)}`, { outletId, ...input });
  }

  private listAllPages<T>(path: string, restaurantId: string, page: number, accumulated: T[]): Observable<T[]> {
    return this.api.getPage<T>(path, { restaurantId, status: 'ACTIVE', page, pageSize: 100, sortBy: 'name', sortOrder: 'asc' }).pipe(
      switchMap((response) => {
        const values = [...accumulated, ...response.data];
        return response.pagination.page < response.pagination.totalPages
          ? this.listAllPages<T>(path, restaurantId, page + 1, values)
          : of(values);
      }),
    );
  }
}
