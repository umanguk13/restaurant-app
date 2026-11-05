import { AppError } from '../../../shared/errors/app-error';
import { OutletRepository, RestaurantRepository } from '../../tenancy/domain/repositories';
import {
  Menu,
  MenuCategory,
  MenuCategoryCreateInput,
  MenuCategoryUpdateInput,
  MenuCreateInput,
  MenuItem,
  MenuItemVariant,
  MenuItemAvailability,
  MenuItemAvailabilityUpdateInput,
  MenuItemCreateInput,
  MenuItemModifierGroup,
  MenuItemModifierGroupCreateInput,
  MenuItemPrice,
  MenuItemPriceCreateInput,
  MenuItemPriceUpdateInput,
  MenuItemUpdateInput,
  MenuUpdateInput,
  Modifier,
  ModifierCreateInput,
  ModifierGroup,
  ModifierGroupCreateInput,
  ModifierGroupUpdateInput,
  ModifierUpdateInput,
  TaxCategory,
  TaxCategoryCreateInput,
  TaxCategoryUpdateInput,
} from '../domain/entities';
import {
  MenuCategoryRepository,
  MenuItemAvailabilityRepository,
  MenuItemModifierGroupRepository,
  MenuItemPriceRepository,
  MenuItemRepository,
  MenuItemVariantRepository,
  MenuRepository,
  RestaurantCatalogPricingRepository,
  ModifierGroupRepository,
  ModifierRepository,
  TaxCategoryRepository,
} from '../domain/repositories';

export interface CatalogUseCaseDependencies {
  menus: MenuRepository;
  categories: MenuCategoryRepository;
  items: MenuItemRepository;
  variants?: MenuItemVariantRepository;
  catalogPricing?: RestaurantCatalogPricingRepository;
  prices: MenuItemPriceRepository;
  taxCategories: TaxCategoryRepository;
  modifierGroups: ModifierGroupRepository;
  modifiers: ModifierRepository;
  itemModifierGroups: MenuItemModifierGroupRepository;
  availability: MenuItemAvailabilityRepository;
  restaurants: RestaurantRepository;
  outlets: OutletRepository;
}

async function restaurantOrThrow(restaurants: RestaurantRepository, restaurantId: string): Promise<void> {
  const restaurant = await restaurants.findById(restaurantId);
  if (!restaurant) throw new AppError('NOT_FOUND', 'Restaurant not found', 404);
}

async function outletOrThrow(outlets: OutletRepository, outletId: string): Promise<void> {
  const outlet = await outlets.findById(outletId);
  if (!outlet) throw new AppError('NOT_FOUND', 'Outlet not found', 404);
}

async function menuOrThrow(menus: MenuRepository, menuId: string): Promise<Menu> {
  const menu = await menus.findById(menuId);
  if (!menu) throw new AppError('NOT_FOUND', 'Menu not found', 404);
  return menu;
}

async function categoryOrThrow(categories: MenuCategoryRepository, categoryId: string): Promise<MenuCategory> {
  const category = await categories.findById(categoryId);
  if (!category) throw new AppError('NOT_FOUND', 'Menu category not found', 404);
  return category;
}

async function itemOrThrow(items: MenuItemRepository, itemId: string): Promise<MenuItem> {
  const item = await items.findById(itemId);
  if (!item) throw new AppError('NOT_FOUND', 'Menu item not found', 404);
  return item;
}

async function taxCategoryOrThrow(taxCategories: TaxCategoryRepository, taxCategoryId: string): Promise<TaxCategory> {
  const category = await taxCategories.findById(taxCategoryId);
  if (!category) throw new AppError('NOT_FOUND', 'Tax category not found', 404);
  return category;
}

async function modifierGroupOrThrow(modifierGroups: ModifierGroupRepository, modifierGroupId: string): Promise<ModifierGroup> {
  const modifierGroup = await modifierGroups.findById(modifierGroupId);
  if (!modifierGroup) throw new AppError('NOT_FOUND', 'Modifier group not found', 404);
  return modifierGroup;
}

async function modifierOrThrow(modifiers: ModifierRepository, modifierId: string): Promise<Modifier> {
  const modifier = await modifiers.findById(modifierId);
  if (!modifier) throw new AppError('NOT_FOUND', 'Modifier not found', 404);
  return modifier;
}

async function assertDefaultMenuAllowed(menus: MenuRepository, input: { restaurantId: string; isDefault?: boolean }, currentId?: string): Promise<void> {
  if (!input.isDefault) return;
  const defaultMenu = await menus.findDefaultByRestaurant(input.restaurantId);
  if (defaultMenu && defaultMenu.id !== currentId) {
    throw new AppError('RESOURCE_CONFLICT', 'A default menu already exists for this restaurant.', 409);
  }
}

async function assertCategoryParentLineage(categories: MenuCategoryRepository, menuId: string, parentCategoryId: string | null | undefined, currentCategoryId?: string): Promise<void> {
  if (!parentCategoryId) return;
  if (currentCategoryId && parentCategoryId === currentCategoryId) {
    throw new AppError('VALIDATION_ERROR', 'A category cannot be its own parent.', 400, { parentCategoryId: ['A category cannot be its own parent.'] });
  }

  const parent = await categoryOrThrow(categories, parentCategoryId);
  if (parent.menuId !== menuId) {
    throw new AppError('VALIDATION_ERROR', 'Parent category must belong to the same menu.', 400, { parentCategoryId: ['Parent category must belong to the same menu.'] });
  }

  const seen = new Set<string>(currentCategoryId ? [currentCategoryId] : []);
  let currentParentId = parent.parentCategoryId ?? null;
  while (currentParentId) {
    if (seen.has(currentParentId)) {
      throw new AppError('VALIDATION_ERROR', 'Category hierarchy cannot contain cycles.', 400, { parentCategoryId: ['Category hierarchy cannot contain cycles.'] });
    }
    seen.add(currentParentId);
    const ancestor = await categories.findById(currentParentId);
    if (!ancestor) break;
    if (ancestor.menuId !== menuId) {
      throw new AppError('VALIDATION_ERROR', 'Category hierarchy must stay within the same menu.', 400, { parentCategoryId: ['Category hierarchy must stay within the same menu.'] });
    }
    currentParentId = ancestor.parentCategoryId ?? null;
  }
}

function normalizeDate(value?: Date | string | null): Date | null {
  if (!value) return null;
  return value instanceof Date ? value : new Date(value);
}

function priceWindowOverlaps(existing: MenuItemPrice, candidate: { effectiveFrom?: Date | null; effectiveTo?: Date | null }): boolean {
  const existingFrom = existing.effectiveFrom ? existing.effectiveFrom.getTime() : Number.NEGATIVE_INFINITY;
  const existingTo = existing.effectiveTo ? existing.effectiveTo.getTime() : Number.POSITIVE_INFINITY;
  const candidateFrom = candidate.effectiveFrom ? candidate.effectiveFrom.getTime() : Number.NEGATIVE_INFINITY;
  const candidateTo = candidate.effectiveTo ? candidate.effectiveTo.getTime() : Number.POSITIVE_INFINITY;
  return candidateFrom <= existingTo && existingFrom <= candidateTo;
}

async function assertItemOwnership(dependencies: CatalogUseCaseDependencies, item: MenuItem): Promise<void> {
  const menu = await menuOrThrow(dependencies.menus, item.menuId);
  const category = await categoryOrThrow(dependencies.categories, item.categoryId);
  if (category.menuId !== menu.id || item.restaurantId !== menu.restaurantId || category.restaurantId !== menu.restaurantId) {
    throw new AppError('VALIDATION_ERROR', 'Menu item relationships must belong to the same restaurant and menu.', 400);
  }
}

function assertPriceWindow(input: { effectiveFrom?: Date | null; effectiveTo?: Date | null }): void {
  const effectiveFrom = normalizeDate(input.effectiveFrom);
  const effectiveTo = normalizeDate(input.effectiveTo);
  if (effectiveFrom && effectiveTo && effectiveTo.getTime() < effectiveFrom.getTime()) {
    throw new AppError('VALIDATION_ERROR', 'Price effectiveTo must be on or after effectiveFrom.', 400, { effectiveTo: ['Effective end must be on or after the start.'] });
  }
}

function assertAvailabilityWindow(input: { availableFrom?: Date | null; availableTo?: Date | null }): void {
  const availableFrom = normalizeDate(input.availableFrom);
  const availableTo = normalizeDate(input.availableTo);
  if (availableFrom && availableTo && availableTo.getTime() < availableFrom.getTime()) {
    throw new AppError('VALIDATION_ERROR', 'Availability availableTo must be on or after availableFrom.', 400, { availableTo: ['Availability end must be on or after the start.'] });
  }
}

async function assertPriceConflicts(
  prices: MenuItemPriceRepository,
  input: { menuItemId: string; variantId?: string | null; outletId?: string | null; isDefault?: boolean; effectiveFrom?: Date | null; effectiveTo?: Date | null },
  currentId?: string,
): Promise<void> {
  const page = await prices.list({ menuItemId: input.menuItemId, variantId: input.variantId ?? undefined, outletId: input.outletId ?? undefined, page: 1, pageSize: 100, sortBy: 'createdAt', sortOrder: 'desc' });
  const candidate = {
    effectiveFrom: normalizeDate(input.effectiveFrom),
    effectiveTo: normalizeDate(input.effectiveTo),
  };

  if (input.isDefault && page.data.some((price) => price.id !== currentId && (price.outletId ?? null) === (input.outletId ?? null) && price.isDefault)) {
    throw new AppError('RESOURCE_CONFLICT', 'A default price already exists for this item scope.', 409);
  }

  const conflicts = page.data.filter((price) => {
    if (price.id === currentId) return false;
    if ((price.variantId ?? null) !== (input.variantId ?? null)) return false;
    if ((price.outletId ?? null) !== (input.outletId ?? null)) return false;
    return priceWindowOverlaps(price, candidate);
  });

  if (conflicts.length > 0) {
    throw new AppError('RESOURCE_CONFLICT', 'Price effective periods overlap for this item scope.', 409);
  }
}

function normalizeModifierGroupCounts(input: ModifierGroupCreateInput | ModifierGroupUpdateInput): void {
  const minSelections = input.minSelections ?? 0;
  const maxSelections = input.maxSelections ?? 1;
  if (minSelections < 0 || maxSelections < 1 || minSelections > maxSelections) {
    throw new AppError('VALIDATION_ERROR', 'Modifier group selection bounds are invalid.', 400, {
      minSelections: ['Minimum selections must be zero or greater and cannot exceed the maximum.'],
      maxSelections: ['Maximum selections must be at least one and not smaller than the minimum.'],
    });
  }
  if ((input.isRequired ?? false) && minSelections < 1) {
    throw new AppError('VALIDATION_ERROR', 'Required modifier groups must allow at least one selection.', 400);
  }
  if ((input.selectionType ?? 'MULTIPLE') === 'SINGLE' && maxSelections > 1) {
    throw new AppError('VALIDATION_ERROR', 'Single-selection groups cannot allow more than one choice.', 400);
  }
}

export function createCatalogUseCases(dependencies: CatalogUseCaseDependencies) {
  return {
    listMenus: (query: { page?: number; pageSize?: number; sortBy?: string; sortOrder?: 'asc' | 'desc'; status?: string; restaurantId?: string }) => dependencies.menus.list(query),
    getMenu: (id: string) => menuOrThrow(dependencies.menus, id),
    createMenu: async (input: MenuCreateInput) => {
      await restaurantOrThrow(dependencies.restaurants, input.restaurantId);
      await assertDefaultMenuAllowed(dependencies.menus, input);
      return dependencies.menus.create(input);
    },
    updateMenu: async (id: string, input: MenuUpdateInput) => {
      const current = await menuOrThrow(dependencies.menus, id);
      const next = { restaurantId: current.restaurantId, isDefault: input.isDefault ?? current.isDefault };
      await assertDefaultMenuAllowed(dependencies.menus, next, id);
      return dependencies.menus.update(id, input);
    },

    listCategories: (query: { page?: number; pageSize?: number; sortBy?: string; sortOrder?: 'asc' | 'desc'; status?: string; menuId?: string; restaurantId?: string; search?: string }) => dependencies.categories.list(query),
    getCategory: (id: string) => categoryOrThrow(dependencies.categories, id),
    createCategory: async (input: MenuCategoryCreateInput) => {
      const menu = await menuOrThrow(dependencies.menus, input.menuId);
      await assertCategoryParentLineage(dependencies.categories, menu.id, input.parentCategoryId ?? null);
      return dependencies.categories.create({ ...input, menuId: menu.id, restaurantId: menu.restaurantId });
    },
    updateCategory: async (id: string, input: MenuCategoryUpdateInput) => {
      const current = await categoryOrThrow(dependencies.categories, id);
      await assertCategoryParentLineage(dependencies.categories, current.menuId, input.parentCategoryId ?? null, current.id);
      return dependencies.categories.update(id, input);
    },

    listItems: (query: { page?: number; pageSize?: number; sortBy?: string; sortOrder?: 'asc' | 'desc'; status?: string; menuId?: string; categoryId?: string; restaurantId?: string; itemType?: string; isAvailable?: boolean; availableAtOutletId?: string; search?: string }) => dependencies.items.list(query),
    getItem: (id: string) => itemOrThrow(dependencies.items, id),
    getPosOptions: async (menuItemId: string) => {
      const item = await itemOrThrow(dependencies.items, menuItemId);
      if (!dependencies.variants) throw new AppError('DATABASE_ERROR', 'Catalog variant repository is unavailable.', 503);
      if (!dependencies.catalogPricing) throw new AppError('DATABASE_ERROR', 'Catalog pricing repository is unavailable.', 503);
      const variants = (await dependencies.variants.listByMenuItem(menuItemId)).filter((variant) => variant.status === 'ACTIVE');
      const attached = await dependencies.itemModifierGroups.listByMenuItem(menuItemId);
      const modifierGroups = [];
      for (const reference of attached) {
        const group = await dependencies.modifierGroups.findById(reference.modifierGroupId);
        if (!group || group.restaurantId !== item.restaurantId || group.status !== 'ACTIVE') continue;
        const modifiers = await dependencies.modifiers.list({ modifierGroupId: group.id, restaurantId: item.restaurantId, status: 'ACTIVE', page: 1, pageSize: 100, sortBy: 'displayOrder', sortOrder: 'asc' });
        modifierGroups.push({ ...group, modifiers: modifiers.data });
      }
      const prices = await dependencies.prices.list({ menuItemId, restaurantId: item.restaurantId, status: 'ACTIVE', page: 1, pageSize: 100 });
      return {
        variants,
        modifierGroups,
        prices: prices.data,
        pricingMode: await dependencies.catalogPricing.findByRestaurant(item.restaurantId),
      };
    },
    listVariants: async (menuItemId: string) => {
      await itemOrThrow(dependencies.items, menuItemId);
      if (!dependencies.variants) throw new AppError('DATABASE_ERROR', 'Catalog variant repository is unavailable.', 503);
      return dependencies.variants.listByMenuItem(menuItemId);
    },
    createVariant: async (menuItemId: string, input: { name: string; sku: string; status?: string; displayOrder?: number }) => {
      await itemOrThrow(dependencies.items, menuItemId);
      if (!dependencies.variants) throw new AppError('DATABASE_ERROR', 'Catalog variant repository is unavailable.', 503);
      return dependencies.variants.create({
        menuItemId,
        name: input.name,
        sku: input.sku,
        status: (input.status ?? 'ACTIVE') as MenuItemVariant['status'],
        displayOrder: input.displayOrder ?? 0,
      });
    },
    updateVariant: async (id: string, input: { name?: string; sku?: string; status?: string; displayOrder?: number }) => {
      if (!dependencies.variants) throw new AppError('DATABASE_ERROR', 'Catalog variant repository is unavailable.', 503);
      const current = await dependencies.variants.findById(id);
      if (!current) throw new AppError('NOT_FOUND', 'Menu item variant not found', 404);
      const updated = await dependencies.variants.update(id, input as Partial<Pick<MenuItemVariant, 'name' | 'sku' | 'status' | 'displayOrder'>>);
      if (!updated) throw new AppError('NOT_FOUND', 'Menu item variant not found', 404);
      return updated;
    },
    getPricingMode: async (restaurantId: string) => {
      await restaurantOrThrow(dependencies.restaurants, restaurantId);
      if (!dependencies.catalogPricing) throw new AppError('DATABASE_ERROR', 'Catalog pricing repository is unavailable.', 503);
      return dependencies.catalogPricing.findByRestaurant(restaurantId);
    },
    setPricingMode: async (restaurantId: string, pricingMode: 'COMMON_WITH_OVERRIDES' | 'INDEPENDENT_OUTLET') => {
      await restaurantOrThrow(dependencies.restaurants, restaurantId);
      if (!dependencies.catalogPricing) throw new AppError('DATABASE_ERROR', 'Catalog pricing repository is unavailable.', 503);
      return dependencies.catalogPricing.setForRestaurant(restaurantId, pricingMode);
    },
    createItem: async (input: MenuItemCreateInput) => {
      const menu = await menuOrThrow(dependencies.menus, input.menuId);
      const category = await categoryOrThrow(dependencies.categories, input.categoryId);
      if (input.restaurantId !== menu.restaurantId) throw new AppError('VALIDATION_ERROR', 'Menu item restaurant must match the selected menu.', 400);
      if (category.menuId !== menu.id) throw new AppError('VALIDATION_ERROR', 'Category must belong to the same menu.', 400);
      if (input.taxCategoryId) {
        const taxCategory = await taxCategoryOrThrow(dependencies.taxCategories, input.taxCategoryId);
        if (taxCategory.restaurantId !== menu.restaurantId) throw new AppError('VALIDATION_ERROR', 'Tax category must belong to the same restaurant.', 400);
      }
      const duplicate = await dependencies.items.findBySku(menu.restaurantId, input.sku);
      if (duplicate) throw new AppError('RESOURCE_CONFLICT', 'A menu item with the same SKU already exists for this restaurant.', 409);
      return dependencies.items.create({ ...input, restaurantId: menu.restaurantId, menuId: menu.id });
    },
    updateItem: async (id: string, input: MenuItemUpdateInput) => {
      const current = await itemOrThrow(dependencies.items, id);
      const menuId = input.menuId ?? current.menuId;
      const categoryId = input.categoryId ?? current.categoryId;
      const menu = await menuOrThrow(dependencies.menus, menuId);
      const category = await categoryOrThrow(dependencies.categories, categoryId);
      if (category.menuId !== menu.id) throw new AppError('VALIDATION_ERROR', 'Category must belong to the same menu.', 400);
      if (input.taxCategoryId) {
        const taxCategory = await taxCategoryOrThrow(dependencies.taxCategories, input.taxCategoryId);
        if (taxCategory.restaurantId !== menu.restaurantId) throw new AppError('VALIDATION_ERROR', 'Tax category must belong to the same restaurant.', 400);
      }
      return dependencies.items.update(id, input);
    },

    listPrices: (query: { page?: number; pageSize?: number; sortBy?: string; sortOrder?: 'asc' | 'desc'; status?: string; menuItemId?: string; menuItemIds?: string[]; variantId?: string; outletId?: string; restaurantId?: string }) => dependencies.prices.list(query),
    getPrice: (id: string) => dependencies.prices.findById(id).then((price) => { if (!price) throw new AppError('NOT_FOUND', 'Menu item price not found', 404); return price; }),
    createPrice: async (input: MenuItemPriceCreateInput) => {
      const item = await itemOrThrow(dependencies.items, input.menuItemId);
      if (input.variantId) {
        if (!dependencies.variants) throw new AppError('DATABASE_ERROR', 'Catalog variant repository is unavailable.', 503);
        const variant = await dependencies.variants.findById(input.variantId);
        if (!variant || variant.menuItemId !== item.id) throw new AppError('VALIDATION_ERROR', 'Variant must belong to the selected menu item.', 400);
      }
      if (input.outletId) {
        const outlet = await dependencies.outlets.findById(input.outletId);
        if (!outlet) throw new AppError('NOT_FOUND', 'Outlet not found', 404);
        if (outlet.restaurantId !== item.restaurantId) throw new AppError('VALIDATION_ERROR', 'Outlet must belong to the same restaurant.', 400);
      }
      assertPriceWindow(input);
      await assertPriceConflicts(dependencies.prices, input);
      return dependencies.prices.create(input);
    },
    updatePrice: async (id: string, input: MenuItemPriceUpdateInput) => {
      const current = await dependencies.prices.findById(id);
      if (!current) throw new AppError('NOT_FOUND', 'Menu item price not found', 404);
      const item = await itemOrThrow(dependencies.items, current.menuItemId);
      const variantId = input.variantId === undefined ? current.variantId ?? null : input.variantId;
      if (variantId) {
        if (!dependencies.variants) throw new AppError('DATABASE_ERROR', 'Catalog variant repository is unavailable.', 503);
        const variant = await dependencies.variants.findById(variantId);
        if (!variant || variant.menuItemId !== item.id) throw new AppError('VALIDATION_ERROR', 'Variant must belong to the selected menu item.', 400);
      }
      if (input.outletId) {
        const outlet = await dependencies.outlets.findById(input.outletId);
        if (!outlet) throw new AppError('NOT_FOUND', 'Outlet not found', 404);
        if (outlet.restaurantId !== item.restaurantId) throw new AppError('VALIDATION_ERROR', 'Outlet must belong to the same restaurant.', 400);
      }
      const candidate = {
        menuItemId: current.menuItemId,
        variantId,
        outletId: input.outletId ?? current.outletId ?? null,
        isDefault: input.isDefault ?? current.isDefault,
        effectiveFrom: input.effectiveFrom ?? current.effectiveFrom,
        effectiveTo: input.effectiveTo ?? current.effectiveTo,
      };
      assertPriceWindow(candidate);
      await assertPriceConflicts(dependencies.prices, candidate, current.id);
      return dependencies.prices.update(id, input);
    },

    listTaxCategories: (query: { page?: number; pageSize?: number; sortBy?: string; sortOrder?: 'asc' | 'desc'; status?: string; restaurantId?: string }) => dependencies.taxCategories.list(query),
    getTaxCategory: (id: string) => taxCategoryOrThrow(dependencies.taxCategories, id),
    createTaxCategory: async (input: TaxCategoryCreateInput) => { await restaurantOrThrow(dependencies.restaurants, input.restaurantId); return dependencies.taxCategories.create(input); },
    updateTaxCategory: (id: string, input: TaxCategoryUpdateInput) => dependencies.taxCategories.update(id, input),

    listModifierGroups: (query: { page?: number; pageSize?: number; sortBy?: string; sortOrder?: 'asc' | 'desc'; status?: string; restaurantId?: string }) => dependencies.modifierGroups.list(query),
    getModifierGroup: (id: string) => modifierGroupOrThrow(dependencies.modifierGroups, id),
    createModifierGroup: async (input: ModifierGroupCreateInput) => { await restaurantOrThrow(dependencies.restaurants, input.restaurantId); normalizeModifierGroupCounts(input); return dependencies.modifierGroups.create(input); },
    updateModifierGroup: async (id: string, input: ModifierGroupUpdateInput) => { const current = await modifierGroupOrThrow(dependencies.modifierGroups, id); normalizeModifierGroupCounts({ ...current, ...input }); return dependencies.modifierGroups.update(id, input); },

    listModifiers: (query: { page?: number; pageSize?: number; sortBy?: string; sortOrder?: 'asc' | 'desc'; status?: string; modifierGroupId?: string; restaurantId?: string }) => dependencies.modifiers.list(query),
    getModifier: (id: string) => modifierOrThrow(dependencies.modifiers, id),
    createModifier: async (input: ModifierCreateInput) => { const group = await modifierGroupOrThrow(dependencies.modifierGroups, input.modifierGroupId); return dependencies.modifiers.create(input); },
    updateModifier: (id: string, input: ModifierUpdateInput) => dependencies.modifiers.update(id, input),

    listItemModifierGroups: (menuItemId: string) => dependencies.itemModifierGroups.listByMenuItem(menuItemId),
    attachModifierGroup: async (input: MenuItemModifierGroupCreateInput) => {
      const item = await itemOrThrow(dependencies.items, input.menuItemId);
      const group = await modifierGroupOrThrow(dependencies.modifierGroups, input.modifierGroupId);
      if (item.restaurantId !== group.restaurantId) throw new AppError('VALIDATION_ERROR', 'Modifier group must belong to the same restaurant.', 400);
      const current = await dependencies.itemModifierGroups.listByMenuItem(item.id);
      if (current.some((entry) => entry.modifierGroupId === group.id)) throw new AppError('RESOURCE_CONFLICT', 'Modifier group already attached to this menu item.', 409);
      return dependencies.itemModifierGroups.attach(input);
    },
    detachModifierGroup: (menuItemId: string, modifierGroupId: string) => dependencies.itemModifierGroups.detach(menuItemId, modifierGroupId),

    listAvailability: (query: { page?: number; pageSize?: number; sortBy?: string; sortOrder?: 'asc' | 'desc'; menuItemId?: string; outletId?: string }) => dependencies.availability.list(query),
    getAvailability: (menuItemId: string, outletId?: string | null) => dependencies.availability.findByMenuItemAndOutlet(menuItemId, outletId ?? null),
    upsertAvailability: async (input: MenuItemAvailabilityUpdateInput) => {
      const item = await itemOrThrow(dependencies.items, input.menuItemId);
      if (input.outletId) {
        const outlet = await dependencies.outlets.findById(input.outletId);
        if (!outlet) throw new AppError('NOT_FOUND', 'Outlet not found', 404);
        if (outlet.restaurantId !== item.restaurantId) throw new AppError('VALIDATION_ERROR', 'Outlet must belong to the same restaurant.', 400);
      }
      assertAvailabilityWindow(input);
      return dependencies.availability.upsert(input);
    },
    bulkAssignAvailability: async (menuItemId: string, outletIds: string[], input: Omit<MenuItemAvailabilityUpdateInput, 'menuItemId' | 'outletId'>) => {
      const item = await itemOrThrow(dependencies.items, menuItemId);
      const outlets = await Promise.all(outletIds.map(async (outletId) => {
        const outlet = await dependencies.outlets.findById(outletId);
        if (!outlet) throw new AppError('NOT_FOUND', 'Outlet not found', 404);
        if (outlet.restaurantId !== item.restaurantId) throw new AppError('VALIDATION_ERROR', 'Every outlet must belong to the same restaurant as the menu item.', 400);
        return outlet.id;
      }));
      assertAvailabilityWindow(input);
      return dependencies.availability.upsertMany(outlets.map((outletId) => ({ ...input, menuItemId, outletId })));
    },
    removeAvailability: async (menuItemId: string, outletId: string) => {
      const item = await itemOrThrow(dependencies.items, menuItemId);
      const outlet = await dependencies.outlets.findById(outletId);
      if (!outlet) throw new AppError('NOT_FOUND', 'Outlet not found', 404);
      if (outlet.restaurantId !== item.restaurantId) throw new AppError('VALIDATION_ERROR', 'Outlet must belong to the same restaurant.', 400);
      await dependencies.availability.remove(menuItemId, outletId);
    },

    itemOrThrow,
    menuOrThrow,
    categoryOrThrow,
    modifierGroupOrThrow,
    modifierOrThrow,
  };
}