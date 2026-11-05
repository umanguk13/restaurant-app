import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import { ApiResponse, PagedResponse } from '../../core/api/api.types';

export interface ReorderConfiguration {
  id: string | null;
  inventoryItemId: string;
  itemName: string;
  sku: string;
  categoryId: string;
  categoryName: string;
  unit: string;
  outletId: string;
  outletName: string;
  availableStock: string;
  onHand: string;
  reserved: string;
  reorderPoint: string | null;
  reorderQuantity: string | null;
  maximumStockLevel: string | null;
  enabled: boolean;
  lastUpdatedAt: string;
}

export interface InventoryStockAlert extends ReorderConfiguration {
  id: string;
  reorderPoint: string;
  reorderQuantity: string;
  status: 'LOW' | 'NORMAL';
  recommendedReplenishmentQuantity: string | null;
}

export interface ReorderConfigurationInput {
  inventoryItemId: string;
  reorderPoint: string;
  reorderQuantity: string;
  maximumStockLevel: string | null;
  enabled: boolean;
}

export interface ReplenishmentFilters {
  page?: number;
  pageSize?: number;
  inventoryItemId?: string;
  categoryId?: string;
  search?: string;
  status?: 'LOW' | 'NORMAL' | 'ALL';
}

@Injectable({ providedIn: 'root' })
export class ReplenishmentApiService {
  private readonly api = inject(ApiClientService);

  listConfigurations(filters: ReplenishmentFilters): Observable<PagedResponse<ReorderConfiguration>> {
    return this.api.getPage<ReorderConfiguration>('inventory/reorder-config', { ...filters });
  }

  listAlerts(filters: ReplenishmentFilters): Observable<PagedResponse<InventoryStockAlert>> {
    return this.api.getPage<InventoryStockAlert>('inventory/stock-alerts', { ...filters });
  }

  saveConfiguration(input: ReorderConfigurationInput): Observable<ApiResponse<ReorderConfiguration>> {
    return this.api.put<ReorderConfiguration>('inventory/reorder-config', input);
  }
}
