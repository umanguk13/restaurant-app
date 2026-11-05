import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiResponse, PagedResponse } from '../../core/api/api.types';
import { API_BASE_URL } from '../../core/tokens/api-base-url.token';

export interface RecipeUnit {
  id: string;
  code: string;
  name: string;
  symbol: string | null;
  unitType: string;
}

export interface RecipeComponent {
  id: string;
  inventoryItemId: string;
  itemName: string;
  sku: string;
  quantity: string;
  unit: RecipeUnit;
  wastePercent: string;
  convertedBaseQuantity: string;
  baseUnit: string;
  notes: string | null;
}

export interface Recipe {
  id: string;
  menuItemId: string;
  menuItemName: string;
  name: string;
  description: string | null;
  version: number;
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  yieldQuantity: string;
  yieldUnit: RecipeUnit;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  componentCount: number;
  components?: RecipeComponent[];
  updatedAt: string;
}

export interface RecipeInput {
  menuItemId: string;
  name: string;
  description: string | null;
  yieldQuantity: string;
  yieldUnitId: string;
  components: Array<{
    inventoryItemId: string;
    quantity: string;
    unitId: string;
    wastePercent: string;
    notes: string | null;
  }>;
}

export interface RecipePreview {
  recipeId: string;
  soldQuantity: string;
  lines: Array<{
    inventoryItemId: string;
    itemName: string;
    sku: string;
    requiredQuantity: string;
    unit: RecipeUnit;
    requiredBaseQuantity: string;
    baseUnit: string;
    wastePercent: string;
  }>;
  theoreticalOnly: true;
  stockMutated: false;
}

export interface RecipeListResult {
  data: Recipe[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

@Injectable({ providedIn: 'root' })
export class InventoryRecipesService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);
  private readonly root = `${this.apiBaseUrl}/inventory/recipes`;

  list(query: { page: number; pageSize: number; search?: string; status?: Recipe['status'] }): Observable<PagedResponse<Recipe>> {
    let params = new HttpParams()
      .set('page', query.page)
      .set('pageSize', query.pageSize)
      .set('sortBy', 'updatedAt')
      .set('sortOrder', 'desc');
    if (query.search) params = params.set('search', query.search);
    if (query.status) params = params.set('status', query.status);
    return this.http.get<PagedResponse<Recipe>>(this.root, { params });
  }

  get(id: string): Observable<ApiResponse<Recipe>> {
    return this.http.get<ApiResponse<Recipe>>(`${this.root}/${encodeURIComponent(id)}`);
  }

  units(): Observable<PagedResponse<RecipeUnit>> {
    return this.http.get<PagedResponse<RecipeUnit>>(`${this.apiBaseUrl}/inventory/units`, {
      params: new HttpParams().set('page', 1).set('pageSize', 100),
    });
  }

  create(input: RecipeInput): Observable<ApiResponse<Recipe>> {
    return this.http.post<ApiResponse<Recipe>>(this.root, input);
  }

  update(id: string, input: RecipeInput): Observable<ApiResponse<Recipe>> {
    return this.http.put<ApiResponse<Recipe>>(`${this.root}/${encodeURIComponent(id)}`, input);
  }

  activate(id: string): Observable<ApiResponse<Recipe>> {
    return this.http.post<ApiResponse<Recipe>>(`${this.root}/${encodeURIComponent(id)}/activate`, {});
  }

  archive(id: string): Observable<ApiResponse<Recipe>> {
    return this.http.post<ApiResponse<Recipe>>(`${this.root}/${encodeURIComponent(id)}/archive`, {});
  }

  preview(id: string, quantity: string): Observable<ApiResponse<RecipePreview>> {
    return this.http.post<ApiResponse<RecipePreview>>(`${this.root}/${encodeURIComponent(id)}/preview`, { quantity });
  }
}
