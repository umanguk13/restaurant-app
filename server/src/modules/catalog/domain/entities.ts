export type UUID = string;

export type CatalogStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
export type ItemType = 'FOOD' | 'BEVERAGE' | 'COMBO' | 'ADDON' | 'OTHER';
export type SelectionType = 'SINGLE' | 'MULTIPLE';
export type AvailabilityState = 'AVAILABLE' | 'UNAVAILABLE' | 'OUT_OF_STOCK';

export interface BaseCatalogEntity {
  id: UUID;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date | null;
}

export interface Menu extends BaseCatalogEntity {
  restaurantId: UUID;
  name: string;
  code: string;
  description?: string | null;
  status: CatalogStatus;
  isDefault: boolean;
  displayOrder: number;
  validFrom?: Date | null;
  validTo?: Date | null;
}

export interface MenuCategory extends BaseCatalogEntity {
  restaurantId: UUID;
  menuId: UUID;
  parentCategoryId?: UUID | null;
  name: string;
  code: string;
  description?: string | null;
  imageUrl?: string | null;
  displayOrder: number;
  status: CatalogStatus;
}

export interface MenuItem extends BaseCatalogEntity {
  restaurantId: UUID;
  menuId: UUID;
  categoryId: UUID;
  sku: string;
  name: string;
  shortName?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  status: CatalogStatus;
  itemType: ItemType;
  isVegetarian: boolean;
  isVegan: boolean;
  isAvailable: boolean;
  displayOrder: number;
  preparationTimeMinutes?: number | null;
  calorieInfo?: string | null;
  taxCategoryId?: UUID | null;
}

export interface MenuItemVariant extends BaseCatalogEntity {
  menuItemId: UUID;
  name: string;
  sku: string;
  status: CatalogStatus;
  displayOrder: number;
}

export interface MenuItemPrice extends BaseCatalogEntity {
  menuItemId: UUID;
  variantId?: UUID | null;
  outletId?: UUID | null;
  price: string;
  compareAtPrice?: string | null;
  currency: string;
  effectiveFrom?: Date | null;
  effectiveTo?: Date | null;
  isDefault: boolean;
  status: CatalogStatus;
}

export interface TaxCategory extends BaseCatalogEntity {
  restaurantId: UUID;
  name: string;
  code: string;
  description?: string | null;
  rate: string;
  isInclusive: boolean;
  status: CatalogStatus;
}

export interface ModifierGroup extends BaseCatalogEntity {
  restaurantId: UUID;
  name: string;
  code: string;
  description?: string | null;
  selectionType: SelectionType;
  minSelections: number;
  maxSelections: number;
  isRequired: boolean;
  displayOrder: number;
  status: CatalogStatus;
}

export interface Modifier extends BaseCatalogEntity {
  modifierGroupId: UUID;
  name: string;
  code: string;
  description?: string | null;
  priceAdjustment: string;
  displayOrder: number;
  status: CatalogStatus;
}

export interface MenuItemModifierGroup {
  menuItemId: UUID;
  modifierGroupId: UUID;
  displayOrder: number;
}

export interface MenuItemAvailability extends BaseCatalogEntity {
  menuItemId: UUID;
  outletId?: UUID | null;
  isAvailable: boolean;
  reason?: string | null;
  availableFrom?: Date | null;
  availableTo?: Date | null;
}

export interface PaginationQuery {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  status?: CatalogStatus | string;
  restaurantId?: UUID;
  outletId?: UUID;
  availableAtOutletId?: UUID;
  menuId?: UUID;
  categoryId?: UUID;
  menuItemId?: UUID;
  menuItemIds?: UUID[];
  variantId?: UUID;
  taxCategoryId?: UUID;
  modifierGroupId?: UUID;
  isAvailable?: boolean;
  itemType?: ItemType | string;
  search?: string;
}

export interface MenuCreateInput {
  restaurantId: UUID;
  name: string;
  code: string;
  description?: string | null;
  status?: CatalogStatus;
  isDefault?: boolean;
  displayOrder?: number;
  validFrom?: Date | null;
  validTo?: Date | null;
}

export interface MenuUpdateInput {
  name?: string;
  code?: string;
  description?: string | null;
  status?: CatalogStatus;
  isDefault?: boolean;
  displayOrder?: number;
  validFrom?: Date | null;
  validTo?: Date | null;
}

export interface MenuCategoryCreateInput {
  restaurantId?: UUID;
  menuId: UUID;
  parentCategoryId?: UUID | null;
  name: string;
  code: string;
  description?: string | null;
  imageUrl?: string | null;
  displayOrder?: number;
  status?: CatalogStatus;
}

export interface MenuCategoryUpdateInput {
  parentCategoryId?: UUID | null;
  name?: string;
  code?: string;
  description?: string | null;
  imageUrl?: string | null;
  displayOrder?: number;
  status?: CatalogStatus;
}

export interface MenuItemCreateInput {
  restaurantId: UUID;
  menuId: UUID;
  categoryId: UUID;
  sku: string;
  name: string;
  shortName?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  status?: CatalogStatus;
  itemType: ItemType;
  isVegetarian?: boolean;
  isVegan?: boolean;
  isAvailable?: boolean;
  displayOrder?: number;
  preparationTimeMinutes?: number | null;
  calorieInfo?: string | null;
  taxCategoryId?: UUID | null;
}

export interface MenuItemUpdateInput {
  menuId?: UUID;
  categoryId?: UUID;
  sku?: string;
  name?: string;
  shortName?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  status?: CatalogStatus;
  itemType?: ItemType;
  isVegetarian?: boolean;
  isVegan?: boolean;
  isAvailable?: boolean;
  displayOrder?: number;
  preparationTimeMinutes?: number | null;
  calorieInfo?: string | null;
  taxCategoryId?: UUID | null;
}

export interface MenuItemPriceCreateInput {
  menuItemId: UUID;
  variantId?: UUID | null;
  outletId?: UUID | null;
  price: string;
  compareAtPrice?: string | null;
  currency: string;
  effectiveFrom?: Date | null;
  effectiveTo?: Date | null;
  isDefault?: boolean;
  status?: CatalogStatus;
}

export interface MenuItemPriceUpdateInput {
  variantId?: UUID | null;
  outletId?: UUID | null;
  price?: string;
  compareAtPrice?: string | null;
  currency?: string;
  effectiveFrom?: Date | null;
  effectiveTo?: Date | null;
  isDefault?: boolean;
  status?: CatalogStatus;
}

export interface TaxCategoryCreateInput {
  restaurantId: UUID;
  name: string;
  code: string;
  description?: string | null;
  rate: string;
  isInclusive?: boolean;
  status?: CatalogStatus;
}

export interface TaxCategoryUpdateInput {
  name?: string;
  code?: string;
  description?: string | null;
  rate?: string;
  isInclusive?: boolean;
  status?: CatalogStatus;
}

export interface ModifierGroupCreateInput {
  restaurantId: UUID;
  name: string;
  code: string;
  description?: string | null;
  selectionType: SelectionType;
  minSelections?: number;
  maxSelections?: number;
  isRequired?: boolean;
  displayOrder?: number;
  status?: CatalogStatus;
}

export interface ModifierGroupUpdateInput {
  name?: string;
  code?: string;
  description?: string | null;
  selectionType?: SelectionType;
  minSelections?: number;
  maxSelections?: number;
  isRequired?: boolean;
  displayOrder?: number;
  status?: CatalogStatus;
}

export interface ModifierCreateInput {
  modifierGroupId: UUID;
  name: string;
  code: string;
  description?: string | null;
  priceAdjustment: string;
  displayOrder?: number;
  status?: CatalogStatus;
}

export interface ModifierUpdateInput {
  name?: string;
  code?: string;
  description?: string | null;
  priceAdjustment?: string;
  displayOrder?: number;
  status?: CatalogStatus;
}

export interface MenuItemModifierGroupCreateInput {
  menuItemId: UUID;
  modifierGroupId: UUID;
  displayOrder?: number;
}

export interface MenuItemAvailabilityUpdateInput {
  menuItemId: UUID;
  outletId?: UUID | null;
  isAvailable: boolean;
  reason?: string | null;
  availableFrom?: Date | null;
  availableTo?: Date | null;
}

export type CatalogPricingMode = 'COMMON_WITH_OVERRIDES' | 'INDEPENDENT_OUTLET';

export interface RestaurantCatalogPricing {
  restaurantId: UUID;
  pricingMode: CatalogPricingMode;
  createdAt: Date;
  updatedAt: Date;
}

export interface PagedResult<T> {
  data: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}