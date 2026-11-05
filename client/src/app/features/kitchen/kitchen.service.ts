import { HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, expand, forkJoin, from, map, mergeMap, of, reduce, toArray } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import { PagedResponse } from '../../core/api/api.types';
import { TenantContextService } from '../../core/services/tenant-context.service';

export type KnownKotStatus = 'DRAFT' | 'QUEUED' | 'IN_PROGRESS' | 'READY' | 'COMPLETED' | 'CANCELLED' | 'VOIDED';
export type KotStatus = KnownKotStatus | (string & {});
export type KnownKotItemStatus = 'QUEUED' | 'IN_PROGRESS' | 'READY' | 'COMPLETED' | 'CANCELLED' | 'VOIDED';
export type KotItemStatus = KnownKotItemStatus | (string & {});
export type KotPriority = 'NORMAL' | 'HIGH' | 'URGENT';

export interface Kitchen {
  id: string;
  outletId: string;
  name: string;
  status: 'ACTIVE' | 'INACTIVE';
  isDefault: boolean;
}

export interface KitchenStation {
  id: string;
  kitchenId: string;
  name: string;
  stationType: string;
  status: 'ACTIVE' | 'INACTIVE';
  displayOrder: number;
}

export interface KotItem {
  id: string;
  kotId: string;
  orderItemId: string;
  stationId: string;
  itemNameSnapshot: string;
  quantity: number;
  modifierSnapshot: Array<{ name: string; quantity: number }>;
  specialInstructions: string | null;
  status: KotItemStatus;
  priority: KotPriority;
}

export interface Kot {
  id: string;
  outletId: string;
  orderId: string;
  kitchenId: string;
  kotNumber: string;
  status: KotStatus;
  priority: KotPriority;
  orderType: string;
  source: string;
  tableReference: string | null;
  customerName: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  items?: KotItem[];
}

export interface CreateKotInput {
  orderId: string;
  kitchenId: string;
  items: Array<{
    orderItemId: string;
    stationId: string;
    specialInstructions?: string | null;
  }>;
}

@Injectable({ providedIn: 'root' })
export class KitchenService {
  private readonly api = inject(ApiClientService);
  private readonly tenant = inject(TenantContextService);

  listKots(stationId?: string): Observable<Kot[]> {
    const context = this.tenant.context();
    if (!context.restaurantId || !context.outletId) {
      throw new Error('Select an authorized outlet before viewing the kitchen queue.');
    }
    const query = { restaurantId: context.restaurantId, outletId: context.outletId, pageSize: 100,
      sortBy: 'createdAt', sortOrder: 'asc', stationId };
    return this.listPages<Kot>('kots', query).pipe(
      map((kots) => kots.sort((left, right) =>
        left.createdAt.localeCompare(right.createdAt),
      )),
      mergeMap((kots) => kots.length
        ? from(kots).pipe(
          mergeMap((kot) => this.getKot(kot.id), 8),
          toArray(),
        )
        : of([] as Kot[])),
    );
  }

  listActiveKitchens(): Observable<Kitchen[]> {
    const context = this.tenant.context();
    if (!context.restaurantId || !context.outletId) {
      throw new Error('Select an authorized outlet before viewing kitchens.');
    }
    return this.listPages<Kitchen>('kitchens', {
      restaurantId: context.restaurantId,
      outletId: context.outletId,
      status: 'ACTIVE',
      pageSize: 100,
    });
  }

  listActiveStations(kitchenId: string): Observable<KitchenStation[]> {
    const context = this.tenant.context();
    if (!context.restaurantId || !context.outletId) {
      throw new Error('Select an authorized outlet before viewing kitchen stations.');
    }
    return this.listPages<KitchenStation>(`kitchens/${encodeURIComponent(kitchenId)}/stations`, {
      restaurantId: context.restaurantId,
      outletId: context.outletId,
      status: 'ACTIVE',
      pageSize: 100,
    });
  }

  listKotsForOrder(orderId: string): Observable<Kot[]> {
    const context = this.tenant.context();
    if (!context.restaurantId || !context.outletId) {
      throw new Error('Select an authorized outlet before viewing order KOTs.');
    }
    return this.listPages<Kot>('kots', {
      restaurantId: context.restaurantId,
      outletId: context.outletId,
      orderId,
      pageSize: 100,
    });
  }

  getKot(id: string): Observable<Kot> {
    return this.api.get<Kot>(`kots/${encodeURIComponent(id)}`).pipe(map(({ data }) => data));
  }

  createKot(input: CreateKotInput, idempotencyKey: string): Observable<Kot> {
    return this.api.post<Kot>(
      'kots',
      input,
      new HttpHeaders({ 'Idempotency-Key': idempotencyKey }),
    ).pipe(map(({ data }) => data));
  }

  transitionItem(itemId: string, toStatus: KotItemStatus): Observable<KotItem> {
    return this.api.post<KotItem>(`kot-items/${encodeURIComponent(itemId)}/transition`, { toStatus })
      .pipe(map(({ data }) => data));
  }

  transitionKot(kotId: string, toStatus: KotStatus, idempotencyKey: string): Observable<Kot> {
    return this.api.post<Kot>(
      `kots/${encodeURIComponent(kotId)}/transition`,
      { toStatus },
      new HttpHeaders({ 'Idempotency-Key': idempotencyKey }),
    ).pipe(map(({ data }) => data));
  }

  voidKot(kotId: string, reason: string, idempotencyKey: string): Observable<Kot> {
    return this.api.post<Kot>(
      `kots/${encodeURIComponent(kotId)}/void`,
      { reason },
      new HttpHeaders({ 'Idempotency-Key': idempotencyKey }),
    ).pipe(map(({ data }) => data));
  }

  private listPages<T>(
    path: string,
    query: Record<string, string | number | boolean | undefined>,
  ): Observable<T[]> {
    const firstPage = this.api.getPage<T>(path, { ...query, page: 1 });
    return firstPage.pipe(
      expand((page: PagedResponse<T>) => page.pagination.page < page.pagination.totalPages
        ? this.api.getPage<T>(path, { ...query, page: page.pagination.page + 1 })
        : EMPTY),
      reduce((items, page) => [...items, ...page.data], [] as T[]),
    );
  }
}
