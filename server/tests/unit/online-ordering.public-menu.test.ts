import { createPublicMenuUseCase } from '../../src/modules/online-ordering/application/public-menu';

function page<T>(data: T[]) {
  return { data, pagination: { page: 1, pageSize: 100, total: data.length, totalPages: 1 } };
}

describe('public online ordering menu', () => {
  it('resolves the active menu and filters by the session outlet', async () => {
    const dependencies = {
      menus: { findDefaultByRestaurant: jest.fn().mockResolvedValue({ id: 'menu-1', restaurantId: 'restaurant-1', name: 'Lunch', code: 'LUNCH', status: 'ACTIVE', isDefault: true, displayOrder: 1, validFrom: null, validTo: null }) },
      categories: { list: jest.fn().mockResolvedValue(page([{ id: 'category-1', restaurantId: 'restaurant-1', menuId: 'menu-1', name: 'Mains', description: null, displayOrder: 1, status: 'ACTIVE' }])) },
      items: { list: jest.fn().mockResolvedValue(page([
        { id: 'item-1', restaurantId: 'restaurant-1', menuId: 'menu-1', categoryId: 'category-1', sku: 'MAIN-1', name: 'Valid item', status: 'ACTIVE', itemType: 'FOOD', isVegetarian: false, isVegan: false, isAvailable: true, displayOrder: 1 },
        { id: 'item-2', restaurantId: 'restaurant-1', menuId: 'menu-1', categoryId: 'category-1', sku: 'MAIN-2', name: 'Unavailable item', status: 'ACTIVE', itemType: 'FOOD', isVegetarian: false, isVegan: false, isAvailable: true, displayOrder: 2 },
      ])) },
      prices: { list: jest.fn().mockImplementation(async (query: { menuItemId: string; outletId?: string }) => page(query.menuItemId === 'item-1' ? [{ id: 'price-1', menuItemId: 'item-1', outletId: 'outlet-1', price: '100.00', currency: 'USD', isDefault: true, status: 'ACTIVE', effectiveFrom: null, effectiveTo: null }] : [])) },
      modifierGroups: { findById: jest.fn().mockResolvedValue({ id: 'group-1', restaurantId: 'restaurant-1', name: 'Extras', selectionType: 'MULTIPLE', minSelections: 0, maxSelections: 2, isRequired: false, status: 'ACTIVE' }) },
      modifiers: { list: jest.fn().mockResolvedValue(page([{ id: 'modifier-1', modifierGroupId: 'group-1', name: 'Cheese', description: null, priceAdjustment: '10.00', displayOrder: 1, status: 'ACTIVE' }])) },
      itemModifierGroups: { listByMenuItem: jest.fn().mockImplementation(async (itemId: string) => itemId === 'item-1' ? [{ menuItemId: itemId, modifierGroupId: 'group-1', displayOrder: 1 }] : []) },
      availability: { findByMenuItemAndOutlet: jest.fn().mockImplementation(async (itemId: string, outletId: string) => itemId === 'item-1' && outletId === 'outlet-1' ? null : { menuItemId: itemId, outletId, isAvailable: false, availableFrom: null, availableTo: null }) },
    };

    const getPublicMenu = createPublicMenuUseCase(dependencies as any);
    const result = await getPublicMenu({
      session: { restaurantId: 'restaurant-1', outletId: 'outlet-1' } as any,
      channel: { restaurantId: 'restaurant-1', outletId: 'outlet-1' } as any,
      table: null,
    });

    expect(result.menu.id).toBe('menu-1');
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toEqual(expect.objectContaining({ id: 'item-1', price: '100.00', currency: 'USD' }));
    expect(result.items[0].modifierGroups[0].modifiers[0].id).toBe('modifier-1');
    expect(dependencies.items.list).toHaveBeenCalledWith(expect.objectContaining({ restaurantId: 'restaurant-1', menuId: 'menu-1' }));
    expect(dependencies.prices.list).toHaveBeenCalledWith(expect.objectContaining({ outletId: 'outlet-1' }));
  });

  it('rejects a missing or inactive menu instead of exposing catalog data', async () => {
    const dependencies = {
      menus: { findDefaultByRestaurant: jest.fn().mockResolvedValue({ id: 'menu-1', restaurantId: 'restaurant-1', status: 'INACTIVE' }), list: jest.fn().mockResolvedValue(page([])) },
    };

    const getPublicMenu = createPublicMenuUseCase(dependencies as any);

    await expect(getPublicMenu({ session: { restaurantId: 'restaurant-1', outletId: null } as any, channel: {} as any, table: null })).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
  });
});
