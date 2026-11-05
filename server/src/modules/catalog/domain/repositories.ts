import { UUID, Menu, MenuCategory, MenuItem, MenuItemAvailability, MenuItemAvailabilityUpdateInput, MenuItemCreateInput, MenuItemModifierGroup, MenuItemModifierGroupCreateInput, MenuItemPrice, MenuItemPriceCreateInput, MenuItemPriceUpdateInput, MenuItemUpdateInput, MenuCategoryCreateInput, MenuCategoryUpdateInput, MenuCreateInput, MenuUpdateInput, Modifier, ModifierCreateInput, ModifierGroup, ModifierGroupCreateInput, ModifierGroupUpdateInput, ModifierUpdateInput, PagedResult, TaxCategory, TaxCategoryCreateInput, TaxCategoryUpdateInput, PaginationQuery, MenuItemVariant, CatalogPricingMode } from './entities';

export interface MenuRepository {
  findById(id: UUID): Promise<Menu | null>;
  findByCode(restaurantId: UUID, code: string): Promise<Menu | null>;
  findDefaultByRestaurant(restaurantId: UUID): Promise<Menu | null>;
  list(query: PaginationQuery): Promise<PagedResult<Menu>>;
  create(input: MenuCreateInput): Promise<Menu>;
  update(id: UUID, input: MenuUpdateInput): Promise<Menu | null>;
}

export interface MenuCategoryRepository {
  findById(id: UUID): Promise<MenuCategory | null>;
  findByCode(menuId: UUID, code: string): Promise<MenuCategory | null>;
  list(query: PaginationQuery): Promise<PagedResult<MenuCategory>>;
  create(input: MenuCategoryCreateInput): Promise<MenuCategory>;
  update(id: UUID, input: MenuCategoryUpdateInput): Promise<MenuCategory | null>;
}

export interface MenuItemRepository {
  findById(id: UUID): Promise<MenuItem | null>;
  findBySku(restaurantId: UUID, sku: string): Promise<MenuItem | null>;
  list(query: PaginationQuery): Promise<PagedResult<MenuItem>>;
  create(input: MenuItemCreateInput): Promise<MenuItem>;
  update(id: UUID, input: MenuItemUpdateInput): Promise<MenuItem | null>;
}

export interface MenuItemVariantRepository {
  findById(id: UUID): Promise<MenuItemVariant | null>;
  listByMenuItem(menuItemId: UUID): Promise<MenuItemVariant[]>;
  create(input: Omit<MenuItemVariant, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>): Promise<MenuItemVariant>;
  update(id: UUID, input: Partial<Pick<MenuItemVariant, 'name' | 'sku' | 'status' | 'displayOrder'>>): Promise<MenuItemVariant | null>;
}

export interface RestaurantCatalogPricingRepository {
  findByRestaurant(restaurantId: UUID): Promise<CatalogPricingMode>;
  setForRestaurant(restaurantId: UUID, pricingMode: CatalogPricingMode): Promise<CatalogPricingMode>;
}

export interface MenuItemPriceRepository {
  findById(id: UUID): Promise<MenuItemPrice | null>;
  list(query: PaginationQuery): Promise<PagedResult<MenuItemPrice>>;
  create(input: MenuItemPriceCreateInput): Promise<MenuItemPrice>;
  update(id: UUID, input: MenuItemPriceUpdateInput): Promise<MenuItemPrice | null>;
}

export interface TaxCategoryRepository {
  findById(id: UUID): Promise<TaxCategory | null>;
  findByCode(restaurantId: UUID, code: string): Promise<TaxCategory | null>;
  list(query: PaginationQuery): Promise<PagedResult<TaxCategory>>;
  create(input: TaxCategoryCreateInput): Promise<TaxCategory>;
  update(id: UUID, input: TaxCategoryUpdateInput): Promise<TaxCategory | null>;
}

export interface ModifierGroupRepository {
  findById(id: UUID): Promise<ModifierGroup | null>;
  findByCode(restaurantId: UUID, code: string): Promise<ModifierGroup | null>;
  list(query: PaginationQuery): Promise<PagedResult<ModifierGroup>>;
  create(input: ModifierGroupCreateInput): Promise<ModifierGroup>;
  update(id: UUID, input: ModifierGroupUpdateInput): Promise<ModifierGroup | null>;
}

export interface ModifierRepository {
  findById(id: UUID): Promise<Modifier | null>;
  findByCode(modifierGroupId: UUID, code: string): Promise<Modifier | null>;
  list(query: PaginationQuery): Promise<PagedResult<Modifier>>;
  create(input: ModifierCreateInput): Promise<Modifier>;
  update(id: UUID, input: ModifierUpdateInput): Promise<Modifier | null>;
}

export interface MenuItemModifierGroupRepository {
  listByMenuItem(menuItemId: UUID): Promise<MenuItemModifierGroup[]>;
  attach(input: MenuItemModifierGroupCreateInput): Promise<MenuItemModifierGroup>;
  detach(menuItemId: UUID, modifierGroupId: UUID): Promise<void>;
}

export interface MenuItemAvailabilityRepository {
  findByMenuItemAndOutlet(menuItemId: UUID, outletId?: UUID | null): Promise<MenuItemAvailability | null>;
  list(query: PaginationQuery): Promise<PagedResult<MenuItemAvailability>>;
  upsert(input: MenuItemAvailabilityUpdateInput): Promise<MenuItemAvailability>;
  upsertMany(inputs: MenuItemAvailabilityUpdateInput[]): Promise<MenuItemAvailability[]>;
  remove(menuItemId: UUID, outletId: UUID): Promise<void>;
}