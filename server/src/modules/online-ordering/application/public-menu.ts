import { AppError } from '../../../shared/errors/app-error';
import { MenuCategory, MenuItem, MenuItemAvailability, MenuItemPrice, Modifier, ModifierGroup } from '../../catalog/domain/entities';
import { MenuCategoryRepository, MenuItemAvailabilityRepository, MenuItemModifierGroupRepository, MenuItemPriceRepository, MenuItemRepository, MenuRepository, ModifierGroupRepository, ModifierRepository } from '../../catalog/domain/repositories';
import { OrderingSessionContext } from '../domain/entities';

export interface PublicMenuDependencies {
  menus: MenuRepository;
  categories: MenuCategoryRepository;
  items: MenuItemRepository;
  prices: MenuItemPriceRepository;
  modifierGroups: ModifierGroupRepository;
  modifiers: ModifierRepository;
  itemModifierGroups: MenuItemModifierGroupRepository;
  availability: MenuItemAvailabilityRepository;
}

export interface PublicMenuResponse {
  menu: {
    id: string;
    name: string;
    code: string;
    description?: string | null;
  };
  categories: Array<{
    id: string;
    menuId: string;
    name: string;
    description?: string | null;
    displayOrder: number;
  }>;
  items: Array<{
    id: string;
    menuId: string;
    categoryId: string;
    sku: string;
    name: string;
    shortName?: string | null;
    description?: string | null;
    imageUrl?: string | null;
    itemType: MenuItem['itemType'];
    isVegetarian: boolean;
    isVegan: boolean;
    displayOrder: number;
    preparationTimeMinutes?: number | null;
    calorieInfo?: string | null;
    price: string;
    currency: string;
    availability: { isAvailable: true };
    modifierGroups: Array<{
      id: string;
      name: string;
      selectionType: ModifierGroup['selectionType'];
      minSelections: number;
      maxSelections: number;
      isRequired: boolean;
      displayOrder: number;
      modifiers: Array<{
        id: string;
        name: string;
        description?: string | null;
        priceAdjustment: string;
        displayOrder: number;
      }>;
    }>;
  }>;
}

function isCurrentWindow(start: Date | null | undefined, end: Date | null | undefined, now: number): boolean {
  return (!start || start.getTime() <= now) && (!end || end.getTime() >= now);
}

function isCurrentAvailability(availability: MenuItemAvailability | null, now: number): boolean {
  return !availability || (availability.isAvailable && isCurrentWindow(availability.availableFrom, availability.availableTo, now));
}

function isCurrentPrice(price: MenuItemPrice, now: number): boolean {
  return price.status === 'ACTIVE' && isCurrentWindow(price.effectiveFrom, price.effectiveTo, now);
}

function selectPrice(prices: MenuItemPrice[], outletId: string | null, now: number): MenuItemPrice | null {
  const valid = prices.filter((price) => isCurrentPrice(price, now));
  const scoped = valid.filter((price) => (price.outletId ?? null) === outletId);
  const global = valid.filter((price) => price.outletId === null);
  return (scoped.find((price) => price.isDefault) ?? scoped[0] ?? global.find((price) => price.isDefault) ?? global[0] ?? null);
}

function publicCategory(category: MenuCategory) {
  return {
    id: category.id,
    menuId: category.menuId,
    name: category.name,
    description: category.description ?? null,
    displayOrder: category.displayOrder,
  };
}

export function createPublicMenuUseCase(dependencies: PublicMenuDependencies) {
  return async function getPublicMenu(context: OrderingSessionContext): Promise<PublicMenuResponse> {
    const now = Date.now();
    const defaultMenu = await dependencies.menus.findDefaultByRestaurant(context.session.restaurantId);
    const menu = defaultMenu && defaultMenu.status === 'ACTIVE' && isCurrentWindow(defaultMenu.validFrom, defaultMenu.validTo, now)
      ? defaultMenu
      : (await dependencies.menus.list({ restaurantId: context.session.restaurantId, status: 'ACTIVE', page: 1, pageSize: 100, sortBy: 'displayOrder', sortOrder: 'asc' })).data.find((candidate) => isCurrentWindow(candidate.validFrom, candidate.validTo, now));
    if (!menu) {
      throw new AppError('NOT_FOUND', 'Active menu not found.', 404);
    }
    if (menu.restaurantId !== context.session.restaurantId) {
      throw new AppError('NOT_FOUND', 'Active menu not found.', 404);
    }

    const categoryResult = await dependencies.categories.list({ menuId: menu.id, restaurantId: context.session.restaurantId, status: 'ACTIVE', page: 1, pageSize: 100 });
    const categories = categoryResult.data.filter((category) => category.menuId === menu.id && category.restaurantId === menu.restaurantId);
    const categoryIds = new Set(categories.map((category) => category.id));

    const itemResult = await dependencies.items.list({ menuId: menu.id, restaurantId: context.session.restaurantId, status: 'ACTIVE', isAvailable: true, page: 1, pageSize: 100 });
    const items = itemResult.data.filter((item) => item.menuId === menu.id && item.restaurantId === menu.restaurantId && categoryIds.has(item.categoryId) && item.status === 'ACTIVE' && item.isAvailable);
    const publicItems: PublicMenuResponse['items'] = [];

    for (const item of items) {
      const availability = await dependencies.availability.findByMenuItemAndOutlet(item.id, context.session.outletId ?? null);
      if (!isCurrentAvailability(availability, now)) continue;

      const scopedPrices = await dependencies.prices.list({ menuItemId: item.id, outletId: context.session.outletId ?? undefined, status: 'ACTIVE', page: 1, pageSize: 100 });
      const globalPrices = context.session.outletId ? await dependencies.prices.list({ menuItemId: item.id, status: 'ACTIVE', page: 1, pageSize: 100 }) : scopedPrices;
      const price = selectPrice([...scopedPrices.data, ...globalPrices.data], context.session.outletId ?? null, now);
      if (!price) continue;

      const attached = await dependencies.itemModifierGroups.listByMenuItem(item.id);
      const modifierGroups: PublicMenuResponse['items'][number]['modifierGroups'] = [];
      for (const attachment of attached) {
        const group = await dependencies.modifierGroups.findById(attachment.modifierGroupId);
        if (!group || group.status !== 'ACTIVE' || group.restaurantId !== menu.restaurantId) continue;
        const modifierResult = await dependencies.modifiers.list({ modifierGroupId: group.id, status: 'ACTIVE', page: 1, pageSize: 100 });
        const modifiers = modifierResult.data.filter((modifier) => modifier.modifierGroupId === group.id && modifier.status === 'ACTIVE');
        modifierGroups.push({
          id: group.id,
          name: group.name,
          selectionType: group.selectionType,
          minSelections: group.minSelections,
          maxSelections: group.maxSelections,
          isRequired: group.isRequired,
          displayOrder: attachment.displayOrder,
          modifiers: modifiers.map((modifier: Modifier) => ({ id: modifier.id, name: modifier.name, description: modifier.description ?? null, priceAdjustment: modifier.priceAdjustment, displayOrder: modifier.displayOrder })),
        });
      }

      publicItems.push({
        id: item.id,
        menuId: item.menuId,
        categoryId: item.categoryId,
        sku: item.sku,
        name: item.name,
        shortName: item.shortName ?? null,
        description: item.description ?? null,
        imageUrl: item.imageUrl ?? null,
        itemType: item.itemType,
        isVegetarian: item.isVegetarian,
        isVegan: item.isVegan,
        displayOrder: item.displayOrder,
        preparationTimeMinutes: item.preparationTimeMinutes ?? null,
        calorieInfo: item.calorieInfo ?? null,
        price: price.price,
        currency: price.currency,
        availability: { isAvailable: true },
        modifierGroups,
      });
    }

    return { menu: { id: menu.id, name: menu.name, code: menu.code, description: menu.description ?? null }, categories: categories.map(publicCategory), items: publicItems };
  };
}
