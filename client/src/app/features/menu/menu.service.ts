import { Injectable, inject, signal } from '@angular/core';
import { EMPTY, Observable, catchError, expand, finalize, forkJoin, map, of, switchMap, tap, throwError, toArray } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import { ApiResponse, PagedResponse } from '../../core/api/api.types';
import { TenantContextService } from '../../core/services/tenant-context.service';

export type CatalogStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
export type CatalogItemType = 'FOOD' | 'BEVERAGE' | 'COMBO' | 'ADDON' | 'OTHER';

export interface CatalogMenu {
  id: string;
  restaurantId: string;
  name: string;
  code: string;
  description: string | null;
  status: CatalogStatus;
  isDefault: boolean;
  displayOrder: number;
}

export interface MenuCategory {
  id: string;
  restaurantId: string;
  menuId: string;
  parentCategoryId: string | null;
  name: string;
  code: string;
  description: string | null;
  imageUrl: string | null;
  displayOrder: number;
  status: CatalogStatus;
}

export interface CatalogMenuItem {
  id: string;
  restaurantId: string;
  menuId: string;
  categoryId: string;
  sku: string;
  name: string;
  shortName: string | null;
  description: string | null;
  imageUrl: string | null;
  status: CatalogStatus;
  itemType: CatalogItemType;
  isVegetarian: boolean;
  isVegan: boolean;
  isAvailable: boolean;
  displayOrder: number;
  preparationTimeMinutes: number | null;
  calorieInfo: string | null;
  taxCategoryId: string | null;
}

export interface MenuItemPrice {
  id: string;
  menuItemId: string;
  variantId: string | null;
  outletId: string | null;
  price: string;
  currency: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  isDefault: boolean;
  status: CatalogStatus;
}

export interface MenuItemVariant {
  id: string;
  menuItemId: string;
  name: string;
  sku: string;
  status: CatalogStatus;
  displayOrder: number;
}

export interface MenuItemAvailability {
  id: string;
  menuItemId: string;
  outletId: string | null;
  isAvailable: boolean;
}

export interface MenuItemModifierGroup {
  menuItemId: string;
  modifierGroupId: string;
  displayOrder: number;
}

export interface CatalogModifierGroup {
  id: string;
  restaurantId: string;
  name: string;
  code: string;
  selectionType: 'SINGLE' | 'MULTIPLE';
  minSelections: number;
  maxSelections: number;
  isRequired: boolean;
  status: CatalogStatus;
  modifiers?: CatalogModifier[];
}

export interface CatalogModifier {
  id: string;
  modifierGroupId: string;
  name: string;
  code: string;
  priceAdjustment: string;
  status: CatalogStatus;
}

export type CatalogPricingMode = 'COMMON_WITH_OVERRIDES' | 'INDEPENDENT_OUTLET';

export interface MenuItemAdministration {
  variants: MenuItemVariant[];
  modifierGroups: CatalogModifierGroup[];
  attachedGroups: MenuItemModifierGroup[];
  prices: MenuItemPrice[];
  availability: MenuItemAvailability[];
}

export interface TaxCategory {
  id: string;
  restaurantId: string;
  name: string;
  code: string;
  rate: string;
  isInclusive: boolean;
  status: CatalogStatus;
}

export interface MenuItemView extends CatalogMenuItem {
  categoryName: string;
  basePrice: string | null;
  currency: string | null;
}

export interface CatalogItemInput {
  menuId: string;
  categoryId: string;
  sku: string;
  name: string;
  description: string | null;
  status: CatalogStatus;
  itemType: CatalogItemType;
  isVegetarian: boolean;
  isVegan: boolean;
  isAvailable: boolean;
  taxCategoryId: string | null;
}

@Injectable({ providedIn: 'root' })
export class MenuService {
  private readonly api = inject(ApiClientService);
  private readonly tenant = inject(TenantContextService);

  readonly menus = signal<CatalogMenu[]>([]);
  readonly categories = signal<MenuCategory[]>([]);
  readonly menuItems = signal<MenuItemView[]>([]);
  readonly taxCategories = signal<TaxCategory[]>([]);
  readonly pricingMode = signal<CatalogPricingMode>('COMMON_WITH_OVERRIDES');
  readonly pagination = signal({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  private catalogLoadGeneration = 0;

  clear(): void {
    this.catalogLoadGeneration += 1;
    this.menus.set([]);
    this.categories.set([]);
    this.menuItems.set([]);
    this.taxCategories.set([]);
    this.pricingMode.set('COMMON_WITH_OVERRIDES');
    this.pagination.set({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
    this.loading.set(false);
    this.error.set(null);
  }

  listMenus(): Observable<PagedResponse<CatalogMenu>> {
    this.requireRestaurantContext();
    return this.api.getPage<CatalogMenu>('menus', {
      page: 1,
      pageSize: 100,
      sortBy: 'displayOrder',
      sortOrder: 'asc',
    });
  }

  createDefaultMenu(): Observable<ApiResponse<CatalogMenu>> {
    const restaurantId = this.requireCentralContext();
    return this.api.post<CatalogMenu>('menus', {
      restaurantId,
      name: 'Main Menu',
      code: 'main',
      status: 'ACTIVE',
      isDefault: true,
    });
  }

  loadCatalog(menuId: string, page = 1, search = ''): Observable<void> {
    this.requireCentralContext();
    const generation = ++this.catalogLoadGeneration;
    this.loading.set(true);
    this.error.set(null);
    const query = { page, pageSize: 20, menuId, sortBy: 'name', sortOrder: 'asc' as const };

    return forkJoin({
      categories: this.api.getPage<MenuCategory>('menu-categories', {
        page: 1,
        pageSize: 100,
        menuId,
        sortBy: 'displayOrder',
        sortOrder: 'asc',
      }),
      items: this.api.getPage<CatalogMenuItem>('menu-items', {
        ...query,
        ...(search.trim() ? { search: search.trim() } : {}),
      }),
      taxCategories: this.api.getPage<TaxCategory>('tax-categories', { page: 1, pageSize: 100 }),
      pricingMode: this.api.get<{ restaurantId: string; pricingMode: CatalogPricingMode }>('catalog/pricing-mode'),
    }).pipe(
      switchMap((result) => this.listPricesForItemIds(result.items.data.map((item) => item.id)).pipe(
        map((prices) => ({ ...result, prices })),
      )),
      tap(({ categories, items, taxCategories, prices, pricingMode }) => {
        if (generation !== this.catalogLoadGeneration) return;
        this.categories.set(categories.data);
        this.taxCategories.set(taxCategories.data);
        this.pricingMode.set(pricingMode.data.pricingMode);
        this.pagination.set(items.pagination);
        this.menuItems.set(this.toItemViews(items.data, categories.data, prices));
      }),
      map(() => undefined),
      catchError((error: unknown) => {
        if (generation === this.catalogLoadGeneration) this.error.set(errorMessage(error));
        return throwError(() => error);
      }),
      finalize(() => {
        if (generation === this.catalogLoadGeneration) this.loading.set(false);
      }),
    );
  }

  getItem(id: string): Observable<MenuItemView> {
    this.requireCentralContext();
    return this.api.get<CatalogMenuItem>(`menu-items/${encodeURIComponent(id)}`).pipe(
      switchMap(({ data }) => this.listPricesForItemIds([data.id]).pipe(
        map((prices) => this.toItemViews([data], this.categories(), prices)[0]),
      )),
    );
  }

  createCategory(input: {
    menuId: string;
    name: string;
    code: string;
    description: string | null;
    status: CatalogStatus;
  }): Observable<ApiResponse<MenuCategory>> {
    this.requireCentralContext();
    return this.api.post<MenuCategory>('menu-categories', input);
  }

  updateCategory(id: string, input: Partial<Pick<MenuCategory, 'name' | 'code' | 'description' | 'status'>>): Observable<ApiResponse<MenuCategory>> {
    this.requireCentralContext();
    return this.api.patch<MenuCategory>(`menu-categories/${encodeURIComponent(id)}`, input);
  }

  createItem(input: CatalogItemInput): Observable<ApiResponse<CatalogMenuItem>> {
    const restaurantId = this.requireCentralContext();
    return this.api.post<CatalogMenuItem>('menu-items', { ...input, restaurantId });
  }

  updateItem(id: string, input: Partial<Omit<CatalogItemInput, 'menuId'>>): Observable<ApiResponse<CatalogMenuItem>> {
    this.requireCentralContext();
    return this.api.patch<CatalogMenuItem>(`menu-items/${encodeURIComponent(id)}`, input);
  }

  saveCommonPrice(menuItemId: string, amount: string): Observable<MenuItemPrice> {
    return this.savePrice(menuItemId, null, null, amount);
  }

  savePrice(menuItemId: string, variantId: string | null, outletId: string | null, amount: string): Observable<MenuItemPrice> {
    const restaurantId = this.requireCentralContext();
    const currency = this.tenant.restaurants().find((restaurant) => restaurant.id === restaurantId)?.currency;
    if (!currency) return throwError(() => new Error('The selected restaurant has no configured currency; a catalog price cannot be saved.'));

    if (this.pricingMode() === 'INDEPENDENT_OUTLET' && !outletId) {
      return throwError(() => new Error('Select an outlet when saving prices in independent outlet pricing mode.'));
    }
    return this.listPricesForItemIds([menuItemId]).pipe(
      switchMap((prices) => {
        const commonPrice = prices.find((price) =>
          price.variantId === variantId && price.outletId === outletId && price.status === 'ACTIVE' && price.isDefault);
        const input = {
          ...(variantId ? { variantId } : {}),
          ...(outletId ? { outletId } : {}),
          price: amount,
          currency,
          status: 'ACTIVE' as const,
          isDefault: true,
        };
        if (commonPrice) {
          return this.api.patch<MenuItemPrice>(`menu-item-prices/${encodeURIComponent(commonPrice.id)}`, input)
            .pipe(map((response) => response.data));
        }
        return this.api.post<MenuItemPrice>('menu-item-prices', {
          menuItemId,
          ...input,
        }).pipe(map((response) => response.data));
      }),
    );
  }

  updatePricingMode(pricingMode: CatalogPricingMode): Observable<CatalogPricingMode> {
    this.requireCentralContext();
    return this.api.patch<{ restaurantId: string; pricingMode: CatalogPricingMode }>('catalog/pricing-mode', { pricingMode })
      .pipe(map(({ data }) => {
        this.pricingMode.set(data.pricingMode);
        return data.pricingMode;
      }));
  }

  getItemAdministration(itemId: string): Observable<MenuItemAdministration> {
    const restaurantId = this.requireCentralContext();
    return forkJoin({
      variants: this.api.get<MenuItemVariant[]>(`menu-items/${encodeURIComponent(itemId)}/variants`),
      attachedGroups: this.api.get<MenuItemModifierGroup[]>(`menu-items/${encodeURIComponent(itemId)}/modifier-groups`),
      availability: this.api.getPage<MenuItemAvailability>(`menu-items/${encodeURIComponent(itemId)}/availability`, { page: 1, pageSize: 100 }),
      prices: this.api.getPage<MenuItemPrice>('menu-item-prices', { menuItemId: itemId, page: 1, pageSize: 100 }),
      modifierGroups: this.api.getPage<CatalogModifierGroup>('modifier-groups', { restaurantId, page: 1, pageSize: 100 }),
    }).pipe(
      switchMap((result) => (result.modifierGroups.data.length
        ? forkJoin(result.modifierGroups.data.map((group) =>
          this.api.getPage<CatalogModifier>('modifiers', { modifierGroupId: group.id, page: 1, pageSize: 100 }).pipe(
            map((modifiers) => ({ ...group, modifiers: modifiers.data })),
          ),
        ))
        : of([])).pipe(map((modifierGroups) => ({
        variants: result.variants.data,
        modifierGroups,
        attachedGroups: result.attachedGroups.data,
          prices: result.prices.data,
          availability: result.availability.data,
        })))),
    );
  }

  createVariant(itemId: string, input: { name: string; sku: string }): Observable<MenuItemVariant> {
    this.requireCentralContext();
    return this.api.post<MenuItemVariant>(`menu-items/${encodeURIComponent(itemId)}/variants`, input)
      .pipe(map(({ data }) => data));
  }

  updateVariant(id: string, input: Partial<Pick<MenuItemVariant, 'name' | 'sku' | 'status' | 'displayOrder'>>): Observable<MenuItemVariant> {
    this.requireCentralContext();
    return this.api.patch<MenuItemVariant>(`menu-item-variants/${encodeURIComponent(id)}`, input)
      .pipe(map(({ data }) => data));
  }

  createModifierGroup(input: {
    name: string;
    code: string;
    selectionType: 'SINGLE' | 'MULTIPLE';
    minSelections: number;
    maxSelections: number;
    isRequired: boolean;
  }): Observable<CatalogModifierGroup> {
    const restaurantId = this.requireCentralContext();
    return this.api.post<CatalogModifierGroup>('modifier-groups', { restaurantId, ...input, status: 'ACTIVE' })
      .pipe(map(({ data }) => data));
  }

  updateModifierGroup(id: string, input: Partial<Pick<CatalogModifierGroup, 'name' | 'code' | 'selectionType' | 'minSelections' | 'maxSelections' | 'isRequired' | 'status'>>): Observable<CatalogModifierGroup> {
    this.requireCentralContext();
    return this.api.patch<CatalogModifierGroup>(`modifier-groups/${encodeURIComponent(id)}`, input)
      .pipe(map(({ data }) => data));
  }

  createModifier(input: { modifierGroupId: string; name: string; code: string; priceAdjustment: string }): Observable<CatalogModifier> {
    this.requireCentralContext();
    return this.api.post<CatalogModifier>('modifiers', { ...input, status: 'ACTIVE' })
      .pipe(map(({ data }) => data));
  }

  updateModifier(id: string, input: Partial<Pick<CatalogModifier, 'name' | 'code' | 'priceAdjustment' | 'status'>>): Observable<CatalogModifier> {
    this.requireCentralContext();
    return this.api.patch<CatalogModifier>(`modifiers/${encodeURIComponent(id)}`, input)
      .pipe(map(({ data }) => data));
  }

  attachModifierGroup(itemId: string, modifierGroupId: string): Observable<void> {
    this.requireCentralContext();
    return this.api.post<MenuItemModifierGroup>(`menu-items/${encodeURIComponent(itemId)}/modifier-groups`, { modifierGroupId })
      .pipe(map(() => undefined));
  }

  detachModifierGroup(itemId: string, modifierGroupId: string): Observable<void> {
    this.requireCentralContext();
    return this.api.delete<{ ok: boolean }>(`menu-items/${encodeURIComponent(itemId)}/modifier-groups/${encodeURIComponent(modifierGroupId)}`)
      .pipe(map(() => undefined));
  }

  assignOutlets(itemId: string, outletIds: string[]): Observable<void> {
    this.requireCentralContext();
    return this.api.put<{ assignments: MenuItemAvailability[] }>(`menu-items/${encodeURIComponent(itemId)}/availability/bulk`, {
      outletIds,
      isAvailable: true,
    }).pipe(map(() => undefined));
  }

  removeOutletAssignment(itemId: string, outletId: string): Observable<void> {
    this.requireCentralContext();
    return this.api.delete<{ ok: boolean }>(`menu-items/${encodeURIComponent(itemId)}/availability/${encodeURIComponent(outletId)}`)
      .pipe(map(() => undefined));
  }

  getItemStatus(item: MenuItemView): string {
    return item.status === 'ACTIVE' ? 'Active' : item.status.toLowerCase();
  }

  getAvailabilityLabel(item: MenuItemView): string {
    return item.isAvailable ? 'Available' : 'Unavailable';
  }

  getSummary() {
    const items = this.menuItems();
    return {
      totalItems: this.pagination().total,
      activeItems: items.filter((item) => item.status === 'ACTIVE').length,
      categories: this.categories().length,
    };
  }

  private listPricesForItemIds(ids: string[]): Observable<MenuItemPrice[]> {
    if (ids.length === 0) return of([]);
    const query = { menuItemIds: ids.join(','), pageSize: 100, sortBy: 'createdAt', sortOrder: 'desc' as const };
    return this.api.getPage<MenuItemPrice>('menu-item-prices', { ...query, page: 1 }).pipe(
      expand((result) => result.pagination.page < result.pagination.totalPages
        ? this.api.getPage<MenuItemPrice>('menu-item-prices', { ...query, page: result.pagination.page + 1 })
        : EMPTY),
      toArray(),
      map((pages) => pages.reduce<MenuItemPrice[]>((all, page) => all.concat(page.data), [])),
    );
  }

  private toItemViews(items: CatalogMenuItem[], categories: MenuCategory[], prices: MenuItemPrice[]): MenuItemView[] {
    const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
    const outletId = this.tenant.context().outletId;
    const now = Date.now();
    return items.map((item) => {
      const currentPrices = prices.filter((price) => price.menuItemId === item.id && isEffective(price, now));
      const effectivePrice = (outletId
        ? currentPrices.find((price) => price.outletId === outletId)
        : undefined) ?? (this.pricingMode() === 'COMMON_WITH_OVERRIDES'
          ? currentPrices.find((price) => price.outletId === null && price.variantId === null)
          : undefined);
      return {
        ...item,
        categoryName: categoryNames.get(item.categoryId) ?? 'Unknown category',
        basePrice: effectivePrice?.price ?? null,
        currency: effectivePrice?.currency ?? null,
      };
    });
  }

  private requireRestaurantContext(): string {
    const restaurantId = this.tenant.context().restaurantId;
    if (!restaurantId) throw new Error('Select an authorized restaurant before managing the catalog.');
    return restaurantId;
  }

  private requireCentralContext(): string {
    const restaurantId = this.requireRestaurantContext();
    if (this.tenant.context().outletId) {
      throw new Error('Switch to restaurant-wide context to manage the central catalog.');
    }
    return restaurantId;
  }
}

function isEffective(price: MenuItemPrice, now: number): boolean {
  if (price.status !== 'ACTIVE') return false;
  const startsAt = price.effectiveFrom ? Date.parse(price.effectiveFrom) : Number.NEGATIVE_INFINITY;
  const endsAt = price.effectiveTo ? Date.parse(price.effectiveTo) : Number.POSITIVE_INFINITY;
  return startsAt <= now && endsAt >= now;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'The catalog request failed. Please try again.';
}
