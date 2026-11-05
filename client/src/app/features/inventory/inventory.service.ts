import { HttpHeaders } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { catchError, forkJoin, Observable, of, tap, throwError } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import { normalizeApiError } from '../../core/api/api-error';
import { ApiResponse, PagedResponse } from '../../core/api/api.types';
import { TenantContextService } from '../../core/services/tenant-context.service';

export type InventoryStatus = 'HEALTHY' | 'LOW_STOCK' | 'OUT_OF_STOCK';
export type InventoryDataState = 'idle' | 'loading' | 'ready' | 'empty' | 'error' | 'unauthorized';
export type InventoryDetailState = 'idle' | 'loading' | 'ready' | 'not-found' | 'error' | 'unauthorized';
export type StockMovementType =
  | 'OPENING_BALANCE' | 'PURCHASE_RECEIPT' | 'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT'
  | 'TRANSFER_OUT' | 'TRANSFER_IN' | 'SALE_CONSUMPTION' | 'SALE_CONSUMPTION_REVERSAL' | 'WASTE' | 'DAMAGE'
  | 'RETURN_IN' | 'RETURN_OUT' | 'RESERVATION' | 'RELEASE' | 'CORRECTION';

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  categoryId: string;
  categoryName: string;
  restaurantId: string;
  outletId: string | null;
  quantityOnHand: number;
  quantityReserved: number;
  quantityAvailable: number;
  unit: string;
  averageCost: number;
  reorderLevel: number;
  status: 'ACTIVE' | 'INACTIVE';
  lastUpdated: string;
}

export interface InventoryMovement {
  id: string;
  itemId: string;
  itemName: string;
  type: StockMovementType;
  quantity: number;
  unit: string;
  balanceBefore: number;
  balanceAfter: number;
  unitCost: number | null;
  totalCost: number | null;
  outletId: string;
  reason: string;
  timestamp: string;
  notes?: string | null;
  referenceType?: string | null;
  referenceId?: string | null;
  batchNumber?: string | null;
  lotNumber?: string | null;
  expiryDate?: string | null;
  actorUserId?: string | null;
}

export interface InventoryStockDetail {
  inventoryItemId: string;
  outletId: string;
  quantityOnHand: string;
  quantityReserved: string;
  quantityAvailable: string;
  averageCost: string;
  lastMovementAt: string | null;
  version: number;
}

export interface InventoryCategoryOption {
  id: string;
  name: string;
}

export interface MovementFilters {
  inventoryItemId?: string;
  movementType?: StockMovementType;
  referenceType?: string;
  referenceId?: string;
  fromDate?: string;
  toDate?: string;
  batchNumber?: string;
  lotNumber?: string;
  actorUserId?: string;
}

export interface InventoryConsumptionLine {
  id: string;
  orderItemId: string;
  menuItemName: string;
  recipeName: string;
  recipeVersion: number;
  inventoryItemName: string;
  sku: string;
  consumedQuantity: string;
  consumedUnitCode: string;
}

export interface InventoryConsumption {
  id: string;
  orderId: string;
  status: 'COMPLETED';
  createdAt: string;
  lines: InventoryConsumptionLine[];
  reversal: InventoryConsumptionReversal | null;
}

export interface InventoryConsumptionReversalLine {
  id: string;
  consumptionLineId: string;
  inventoryItemId: string;
  reversedQuantity: string;
  unitCode: string;
}

export interface InventoryConsumptionReversal {
  id: string;
  status: 'REVERSED';
  createdAt: string;
  createdBy: string | null;
  lines: InventoryConsumptionReversalLine[];
}

interface InventoryItemRecord {
  id: string;
  restaurantId: string;
  outletId: string | null;
  categoryId: string;
  unitId: string;
  sku: string;
  name: string;
  status: 'ACTIVE' | 'INACTIVE';
  reorderLevel: string;
  trackBatch: boolean;
  trackExpiry: boolean;
  updatedAt: string;
}

interface CategoryRecord { id: string; name: string; }
interface UnitRecord { id: string; code: string; symbol: string | null; }
interface StockRecord {
  inventoryItem: { id: string };
  balance: {
    quantityOnHand: string;
    quantityReserved: string;
    quantityAvailable: string;
    averageCost: string;
  };
}
interface MovementRecord {
  id: string;
  inventoryItemId: string;
  outletId: string;
  movementType: StockMovementType;
  quantity: string;
  balanceBefore: string;
  balanceAfter: string;
  unitCost: string | null;
  totalCost: string | null;
  reason: string | null;
  createdAt: string;
  notes: string | null;
  referenceType: string | null;
  referenceId: string | null;
  batchNumber: string | null;
  lotNumber: string | null;
  expiryDate: string | null;
  actorUserId: string | null;
}

interface StockBalanceRecord {
  id: string;
  inventoryItemId: string;
  outletId: string;
  quantityOnHand: string;
  quantityReserved: string;
  quantityAvailable: string;
  averageCost: string;
  lastMovementAt: string | null;
  version: number;
}

interface InventoryListFilters {
  search?: string;
  categoryId?: string;
}

interface ConsumeStockInput {
  inventoryItemId: string;
  outletId: string;
  quantity: string;
  referenceType: 'MANUAL';
  referenceId?: string;
}

interface AdjustStockInput {
  inventoryItemId: string;
  outletId: string;
  quantity: string;
  direction: 'IN' | 'OUT';
  reason: string;
  notes?: string;
  batchNumber?: string;
  lotNumber?: string;
  expiryDate?: string;
  unitCost?: string;
}

interface TransferStockInput {
  inventoryItemId: string;
  fromOutletId: string;
  toOutletId: string;
  quantity: string;
  reason?: string;
  notes?: string;
}

@Injectable({ providedIn: 'root' })
export class InventoryService {
  private readonly api = inject(ApiClientService);
  private readonly tenant = inject(TenantContextService);
  private generation = 0;
  private movementGeneration = 0;
  private itemDetailGeneration = 0;
  private movementDetailGeneration = 0;
  private consumptionGeneration = 0;
  private activeInventoryFilters: InventoryListFilters = {};
  private categoryGeneration = 0;

  readonly inventory = signal<InventoryItem[]>([]);
  readonly movements = signal<InventoryMovement[]>([]);
  readonly selectedMovementId = signal<string | null>(null);
  readonly state = signal<InventoryDataState>('idle');
  readonly error = signal<string | null>(null);
  readonly inventoryPage = signal(1);
  readonly inventoryTotal = signal(0);
  readonly inventoryTotalPages = signal(1);
  readonly categories = signal<InventoryCategoryOption[]>([]);
  readonly categoriesError = signal<string | null>(null);
  readonly stockDetail = signal<InventoryStockDetail | null>(null);
  readonly stockDetailState = signal<InventoryDetailState>('idle');
  readonly stockDetailError = signal<string | null>(null);
  readonly movementError = signal<string | null>(null);
  readonly selectedItemId = signal<string | null>(null);
  readonly selectedMovementDetail = signal<InventoryMovement | null>(null);
  readonly movementDetailState = signal<InventoryDetailState>('idle');
  readonly movementDetailError = signal<string | null>(null);
  readonly movementState = signal<InventoryDataState>('idle');
  readonly movementPage = signal(1);
  readonly movementTotalPages = signal(1);
  readonly consumptions = signal<InventoryConsumption[]>([]);
  readonly consumptionState = signal<InventoryDataState>('idle');
  readonly consumptionError = signal<string | null>(null);
  private activeMovementFilters: MovementFilters = {};

  resetContext(): void {
    this.activeInventoryFilters = {};
    this.activeMovementFilters = {};
    this.categories.set([]);
    this.categoriesError.set(null);
    this.inventoryPage.set(1);
    this.inventoryTotal.set(0);
    this.inventoryTotalPages.set(1);
    this.loadCategories();
  }

  setInventoryFilters(filters: InventoryListFilters): void {
    this.activeInventoryFilters = filters;
    this.load(false, 1);
  }

  loadInventoryPage(page: number): void {
    if (page < 1 || page > this.inventoryTotalPages()) return;
    this.load(true, page);
  }

  load(preserveSelection = false, page = 1, filters?: InventoryListFilters): void {
    if (filters) this.activeInventoryFilters = filters;
    const generation = ++this.generation;
    ++this.movementGeneration;
    const { restaurantId, outletId } = this.tenant.context();
    this.clearData(preserveSelection);

    if (!restaurantId || !outletId) {
      this.state.set('unauthorized');
      this.error.set('Select an authorized restaurant and outlet to view inventory.');
      return;
    }

    this.state.set('loading');
    this.inventoryPage.set(page);
    this.api.getPage<InventoryItemRecord>('inventory/items', {
      restaurantId,
      outletId,
      status: 'ACTIVE',
      page,
      pageSize: 20,
      sortBy: 'name',
      sortOrder: 'asc',
      ...(this.activeInventoryFilters.search ? { search: this.activeInventoryFilters.search } : {}),
      ...(this.activeInventoryFilters.categoryId ? { categoryId: this.activeInventoryFilters.categoryId } : {}),
    }).subscribe({
      next: (items) => {
        if (generation !== this.generation) return;
        this.inventoryPage.set(items.pagination.page);
        this.inventoryTotal.set(items.pagination.total);
        this.inventoryTotalPages.set(Math.max(1, items.pagination.totalPages));
        if (!items.data.length) {
          this.inventory.set([]);
          this.selectedItemId.set(null);
          this.inventoryTotal.set(items.pagination.total);
          this.inventoryTotalPages.set(Math.max(1, items.pagination.totalPages));
          this.state.set('empty');
          this.loadMovements();
          return;
        }

        const itemDetails = items.data.map((item) => forkJoin({
          category: this.api.get<CategoryRecord>(`inventory/categories/${item.categoryId}`),
          unit: this.api.get<UnitRecord>(`inventory/units/${item.unitId}`),
          balance: this.api.get<StockBalanceRecord>(`inventory/stock/${item.id}`, { outletId }).pipe(
            catchError((error: unknown) => normalizeApiError(error).status === 404
              ? of(null)
              : throwError(() => error)),
          ),
        }));
        forkJoin(itemDetails).subscribe({
          next: (details) => {
            if (generation !== this.generation) return;
            const categoryById = new Map(this.categories().map((category) => [category.id, category.name]));
            this.inventory.set(items.data.map((item, index) => {
              const detail = details[index]!;
              categoryById.set(item.categoryId, detail.category.data.name);
              const balance = detail.balance?.data;
              return {
                id: item.id,
                sku: item.sku,
                name: item.name,
                categoryId: item.categoryId,
                categoryName: categoryById.get(item.categoryId)!,
                restaurantId: item.restaurantId,
                outletId: item.outletId,
                quantityOnHand: Number(balance?.quantityOnHand ?? 0),
                quantityReserved: Number(balance?.quantityReserved ?? 0),
                quantityAvailable: Number(balance?.quantityAvailable ?? 0),
                unit: detail.unit.data.symbol || detail.unit.data.code,
                averageCost: Number(balance?.averageCost ?? 0),
                reorderLevel: Number(item.reorderLevel),
                status: item.status,
                lastUpdated: item.updatedAt,
              };
            }));
            this.state.set('ready');
            const selected = this.selectedItemId();
            if (selected) {
              const selectedItem = this.inventory().find((item) => item.id === selected);
              if (selectedItem) this.loadStockDetail(selectedItem);
              else this.selectedItemId.set(null);
            }
            this.loadMovements();
          },
          error: (error: unknown) => {
            if (generation !== this.generation) return;
            this.setError(error);
          },
        });
      },
      error: (error: unknown) => {
        if (generation !== this.generation) return;
        this.setError(error);
      },
    });
  }

  private loadCategories(): void {
    const { restaurantId } = this.tenant.context();
    const generation = ++this.categoryGeneration;
    if (!restaurantId) return;
    const loadPage = (page: number, categories: InventoryCategoryOption[]): void => {
      this.api.getPage<CategoryRecord>('inventory/categories', {
        restaurantId,
        page,
        pageSize: 100,
        sortBy: 'name',
        sortOrder: 'asc',
      }).subscribe({
        next: (response) => {
          if (generation !== this.categoryGeneration) return;
          const accumulated = [...categories, ...response.data.map(({ id, name }) => ({ id, name }))];
          if (page < response.pagination.totalPages) {
            loadPage(page + 1, accumulated);
            return;
          }
          this.categories.set(accumulated);
          this.categoriesError.set(null);
        },
        error: (error: unknown) => {
          if (generation !== this.categoryGeneration) return;
          this.categoriesError.set(normalizeApiError(error).userMessage);
        },
      });
    };
    loadPage(1, []);
  }

  selectItem(item: InventoryItem): void {
    this.selectedItemId.set(item.id);
    this.loadStockDetail(item);
  }

  selectMovement(movement: InventoryMovement | null): void {
    this.selectedMovementId.set(movement?.id ?? null);
    this.selectedMovementDetail.set(null);
    this.movementDetailError.set(null);
    if (!movement) {
      this.movementDetailState.set('idle');
      return;
    }
    const generation = ++this.movementDetailGeneration;
    this.movementDetailState.set('loading');
    this.api.get<MovementRecord>(`inventory/movements/${movement.id}`).subscribe({
      next: ({ data }) => {
        if (generation !== this.movementDetailGeneration || this.selectedMovementId() !== movement.id) return;
        const item = this.inventory().find((candidate) => candidate.id === data.inventoryItemId);
        this.selectedMovementDetail.set(this.mapMovement(data, item?.name ?? movement.itemName, item?.unit ?? movement.unit));
        this.movementDetailState.set('ready');
      },
      error: (error: unknown) => {
        if (generation !== this.movementDetailGeneration || this.selectedMovementId() !== movement.id) return;
        const normalized = normalizeApiError(error);
        this.movementDetailState.set(normalized.status === 401 || normalized.status === 403
          ? 'unauthorized'
          : normalized.status === 404 ? 'not-found' : 'error');
        this.movementDetailError.set(normalized.userMessage);
      },
    });
  }

  private mapMovement(data: MovementRecord, itemName: string, unit: string): InventoryMovement {
    return {
      id: data.id,
      itemId: data.inventoryItemId,
      itemName,
      type: data.movementType,
      quantity: Number(data.quantity),
      unit,
      balanceBefore: Number(data.balanceBefore),
      balanceAfter: Number(data.balanceAfter),
      unitCost: data.unitCost === null ? null : Number(data.unitCost),
      totalCost: data.totalCost === null ? null : Number(data.totalCost),
      outletId: data.outletId,
      reason: data.reason ?? data.movementType,
      timestamp: data.createdAt,
      notes: data.notes,
      referenceType: data.referenceType,
      referenceId: data.referenceId,
      batchNumber: data.batchNumber,
      lotNumber: data.lotNumber,
      expiryDate: data.expiryDate,
      actorUserId: data.actorUserId,
    };
  }

  private loadStockDetail(item: InventoryItem): void {
    const { outletId } = this.tenant.context();
    const generation = ++this.itemDetailGeneration;
    this.stockDetail.set(null);
    this.stockDetailError.set(null);
    if (!outletId || (item.outletId && item.outletId !== outletId)) {
      this.stockDetailState.set('unauthorized');
      this.stockDetailError.set('The selected inventory item is not available in the current outlet context.');
      return;
    }
    this.stockDetailState.set('loading');
    this.api.get<StockBalanceRecord>(`inventory/stock/${item.id}`, { outletId }).subscribe({
      next: ({ data }) => {
        if (generation !== this.itemDetailGeneration || this.selectedItemId() !== item.id) return;
        this.stockDetail.set({
          inventoryItemId: data.inventoryItemId,
          outletId: data.outletId,
          quantityOnHand: data.quantityOnHand,
          quantityReserved: data.quantityReserved,
          quantityAvailable: data.quantityAvailable,
          averageCost: data.averageCost,
          lastMovementAt: data.lastMovementAt,
          version: data.version,
        });
        this.stockDetailState.set('ready');
      },
      error: (error: unknown) => {
        if (generation !== this.itemDetailGeneration || this.selectedItemId() !== item.id) return;
        const normalized = normalizeApiError(error);
        this.stockDetailState.set(normalized.status === 401 || normalized.status === 403
          ? 'unauthorized'
          : normalized.status === 404 ? 'not-found' : 'error');
        this.stockDetailError.set(normalized.userMessage);
      },
    });
  }

  consume(item: InventoryItem, quantity: string, referenceId?: string): Observable<ApiResponse<unknown>> {
    const { outletId } = this.tenant.context();
    if (!outletId || (item.outletId && item.outletId !== outletId)) {
      throw new Error('The selected inventory item is not available in the current outlet context.');
    }

    const headers = new HttpHeaders({ 'Idempotency-Key': globalThis.crypto.randomUUID() });
    const input: ConsumeStockInput = {
      inventoryItemId: item.id,
      outletId,
      quantity,
      referenceType: 'MANUAL',
      ...(referenceId?.trim() ? { referenceId: referenceId.trim() } : {}),
    };
    const generation = this.generation;
    return this.api.post<unknown>('inventory/stock/consume', input, headers).pipe(
      tap(() => {
        if (generation === this.generation) this.load(true);
      }),
    );
  }

  adjust(item: InventoryItem, input: Omit<AdjustStockInput, 'inventoryItemId' | 'outletId'>): Observable<ApiResponse<unknown>> {
    const { outletId } = this.tenant.context();
    if (!outletId || (item.outletId && item.outletId !== outletId)) {
      throw new Error('The selected inventory item is not available in the current outlet context.');
    }
    const headers = new HttpHeaders({ 'Idempotency-Key': globalThis.crypto.randomUUID() });
    const generation = this.generation;
    return this.api.post<unknown>('inventory/stock/adjust', {
      inventoryItemId: item.id,
      outletId,
      ...input,
    }, headers).pipe(
      tap(() => {
        if (generation === this.generation) this.load(true);
      }),
    );
  }

  transfer(item: InventoryItem, toOutletId: string, quantity: string, reason: string): Observable<ApiResponse<unknown>> {
    const { restaurantId, outletId } = this.tenant.context();
    const destination = this.tenant.outlets().find((outlet) => outlet.id === toOutletId);
    if (!restaurantId || !outletId || !destination || destination.restaurantId !== restaurantId ||
        toOutletId === outletId || (item.outletId && item.outletId !== outletId)) {
      throw new Error('Choose a different authorized outlet in the selected restaurant.');
    }
    const headers = new HttpHeaders({ 'Idempotency-Key': globalThis.crypto.randomUUID() });
    const input: TransferStockInput = {
      inventoryItemId: item.id,
      fromOutletId: outletId,
      toOutletId,
      quantity,
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    };
    const generation = this.generation;
    return this.api.post<unknown>('inventory/stock/transfers', input, headers).pipe(
      tap(() => {
        if (generation === this.generation) this.load(true);
      }),
    );
  }

  getStockStatus(quantityAvailable: number, reorderLevel: number): InventoryStatus {
    if (quantityAvailable <= 0) return 'OUT_OF_STOCK';
    return quantityAvailable <= reorderLevel ? 'LOW_STOCK' : 'HEALTHY';
  }

  getFilteredInventory(search: string, category: string, status: string, outlet: string): InventoryItem[] {
    const query = search.trim().toLowerCase();
    return this.inventory().filter((item) => {
      const itemStatus = this.getStockStatus(item.quantityAvailable, item.reorderLevel);
      return (!query || [item.name, item.sku, item.categoryName].join(' ').toLowerCase().includes(query)) &&
        (category === 'All' || item.categoryName === category) &&
        (status === 'All' || itemStatus === status) &&
        (outlet === 'All' || item.outletId === outlet);
    });
  }

  loadMovements(filters?: MovementFilters, page = 1): void {
    if (filters) this.activeMovementFilters = filters;
    const { restaurantId, outletId } = this.tenant.context();
    const generation = ++this.movementGeneration;
    if (!restaurantId || !outletId) {
      this.movements.set([]);
      this.movementError.set(null);
      this.movementState.set('unauthorized');
      return;
    }

    this.movements.set([]);
    this.selectedMovementId.set(null);
    this.movementPage.set(page);
    this.movementState.set('loading');
    this.api.getPage<MovementRecord>('inventory/movements', {
      restaurantId,
      outletId,
      ...Object.fromEntries(Object.entries(this.activeMovementFilters).filter(([, value]) => value)),
      page,
      pageSize: 100,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    }).subscribe({
      next: (response: PagedResponse<MovementRecord>) => {
        if (generation !== this.movementGeneration) return;
        this.movementPage.set(response.pagination.page);
        this.movementTotalPages.set(Math.max(response.pagination.totalPages, 1));
        const itemById = new Map(this.inventory().map((candidate) => [candidate.id, candidate]));
        this.movements.set(response.data.map((movement) => this.mapMovement(
          movement,
          itemById.get(movement.inventoryItemId)?.name ?? 'Inventory item',
          itemById.get(movement.inventoryItemId)?.unit ?? '',
        )));
        this.selectMovement(null);
        this.movementError.set(null);
        this.movementState.set(response.data.length ? 'ready' : 'empty');
      },
      error: (error: unknown) => {
        if (generation !== this.movementGeneration) return;
        this.movementState.set('error');
        this.movementError.set(normalizeApiError(error).userMessage);
      },
    });
  }

  loadConsumptions(): void {
    const { restaurantId, outletId } = this.tenant.context();
    const generation = ++this.consumptionGeneration;
    if (!restaurantId || !outletId) {
      this.consumptions.set([]);
      this.consumptionError.set('Select an authorized restaurant and outlet to view sale consumption history.');
      this.consumptionState.set('unauthorized');
      return;
    }
    this.consumptions.set([]);
    this.consumptionState.set('loading');
    this.consumptionError.set(null);
    this.api.getPage<InventoryConsumption>('inventory/consumptions', {
      page: 1,
      pageSize: 100,
    }).subscribe({
      next: (response: PagedResponse<InventoryConsumption>) => {
        if (generation !== this.consumptionGeneration) return;
        this.consumptions.set(response.data);
        this.consumptionState.set(response.data.length ? 'ready' : 'empty');
      },
      error: (error: unknown) => {
        if (generation !== this.consumptionGeneration) return;
        this.consumptionError.set(normalizeApiError(error).userMessage);
        this.consumptionState.set('error');
      },
    });
  }

  private clearData(preserveSelection: boolean): void {
    ++this.consumptionGeneration;
    const selectedItemId = preserveSelection ? this.selectedItemId() : null;
    this.inventory.set([]);
    this.movements.set([]);
    this.selectedMovementId.set(null);
    this.selectedItemId.set(selectedItemId);
    this.error.set(null);
    this.movementError.set(null);
    this.movementState.set('idle');
    this.consumptions.set([]);
    this.consumptionError.set(null);
    this.consumptionState.set('idle');
    this.movementPage.set(1);
    this.movementTotalPages.set(1);
    this.stockDetail.set(null);
    this.stockDetailState.set('idle');
    this.stockDetailError.set(null);
    this.selectedMovementDetail.set(null);
    this.movementDetailState.set('idle');
    this.movementDetailError.set(null);
    ++this.itemDetailGeneration;
    ++this.movementDetailGeneration;
  }

  private setError(error: unknown): void {
    const normalized = normalizeApiError(error);
    this.error.set(normalized.userMessage);
    this.state.set(normalized.status === 401 || normalized.status === 403 ? 'unauthorized' : 'error');
  }
}
