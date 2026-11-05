import { createCatalogUseCases } from '../../src/modules/catalog/application/use-cases';
import { MenuRepository, MenuCategoryRepository, MenuItemRepository, MenuItemPriceRepository, TaxCategoryRepository, ModifierGroupRepository, ModifierRepository, MenuItemModifierGroupRepository, MenuItemAvailabilityRepository } from '../../src/modules/catalog/domain/repositories';
import { OutletRepository, RestaurantRepository } from '../../src/modules/tenancy/domain/repositories';

function createRestaurantRepository(overrides: Partial<RestaurantRepository> = {}): jest.Mocked<RestaurantRepository> {
  return { create: jest.fn(), findById: jest.fn(), findByCode: jest.fn(), list: jest.fn(), update: jest.fn(), ...overrides } as jest.Mocked<RestaurantRepository>;
}

function createOutletRepository(overrides: Partial<OutletRepository> = {}): jest.Mocked<OutletRepository> {
  return { create: jest.fn(), findById: jest.fn(), findByCode: jest.fn(), list: jest.fn(), update: jest.fn(), ...overrides } as jest.Mocked<OutletRepository>;
}

function createMenuRepository(overrides: Partial<MenuRepository> = {}): jest.Mocked<MenuRepository> {
  return { findById: jest.fn(), findByCode: jest.fn(), findDefaultByRestaurant: jest.fn(), list: jest.fn(), create: jest.fn(), update: jest.fn(), ...overrides } as jest.Mocked<MenuRepository>;
}

function createCategoryRepository(overrides: Partial<MenuCategoryRepository> = {}): jest.Mocked<MenuCategoryRepository> {
  return { findById: jest.fn(), findByCode: jest.fn(), list: jest.fn(), create: jest.fn(), update: jest.fn(), ...overrides } as jest.Mocked<MenuCategoryRepository>;
}

function createItemRepository(overrides: Partial<MenuItemRepository> = {}): jest.Mocked<MenuItemRepository> {
  return { findById: jest.fn(), findBySku: jest.fn(), list: jest.fn(), create: jest.fn(), update: jest.fn(), ...overrides } as jest.Mocked<MenuItemRepository>;
}

function createPriceRepository(overrides: Partial<MenuItemPriceRepository> = {}): jest.Mocked<MenuItemPriceRepository> {
  return { findById: jest.fn(), list: jest.fn(), create: jest.fn(), update: jest.fn(), ...overrides } as jest.Mocked<MenuItemPriceRepository>;
}

function createTaxCategoryRepository(overrides: Partial<TaxCategoryRepository> = {}): jest.Mocked<TaxCategoryRepository> {
  return { findById: jest.fn(), findByCode: jest.fn(), list: jest.fn(), create: jest.fn(), update: jest.fn(), ...overrides } as jest.Mocked<TaxCategoryRepository>;
}

function createModifierGroupRepository(overrides: Partial<ModifierGroupRepository> = {}): jest.Mocked<ModifierGroupRepository> {
  return { findById: jest.fn(), findByCode: jest.fn(), list: jest.fn(), create: jest.fn(), update: jest.fn(), ...overrides } as jest.Mocked<ModifierGroupRepository>;
}

function createModifierRepository(overrides: Partial<ModifierRepository> = {}): jest.Mocked<ModifierRepository> {
  return { findById: jest.fn(), findByCode: jest.fn(), list: jest.fn(), create: jest.fn(), update: jest.fn(), ...overrides } as jest.Mocked<ModifierRepository>;
}

function createItemModifierGroupRepository(overrides: Partial<MenuItemModifierGroupRepository> = {}): jest.Mocked<MenuItemModifierGroupRepository> {
  return { listByMenuItem: jest.fn(), attach: jest.fn(), detach: jest.fn(), ...overrides } as jest.Mocked<MenuItemModifierGroupRepository>;
}

function createAvailabilityRepository(overrides: Partial<MenuItemAvailabilityRepository> = {}): jest.Mocked<MenuItemAvailabilityRepository> {
  return { findByMenuItemAndOutlet: jest.fn(), list: jest.fn(), upsert: jest.fn(), ...overrides } as jest.Mocked<MenuItemAvailabilityRepository>;
}

describe('catalog use cases', () => {
  it('rejects a second default menu for the same restaurant', async () => {
    const restaurants = createRestaurantRepository({ findById: jest.fn().mockResolvedValue({ id: 'rest-1' } as never) });
    const menus = createMenuRepository({ findDefaultByRestaurant: jest.fn().mockResolvedValue({ id: 'menu-1', restaurantId: 'rest-1' } as never) });
    const useCases = createCatalogUseCases({ menus, categories: createCategoryRepository(), items: createItemRepository(), prices: createPriceRepository(), taxCategories: createTaxCategoryRepository(), modifierGroups: createModifierGroupRepository(), modifiers: createModifierRepository(), itemModifierGroups: createItemModifierGroupRepository(), availability: createAvailabilityRepository(), restaurants, outlets: createOutletRepository() });

    await expect(useCases.createMenu({ restaurantId: 'rest-1', name: 'Lunch', code: 'lunch', isDefault: true })).rejects.toMatchObject({ code: 'RESOURCE_CONFLICT' });
  });

  it('rejects menu items whose category belongs to another menu', async () => {
    const restaurants = createRestaurantRepository({ findById: jest.fn().mockResolvedValue({ id: 'rest-1' } as never) });
    const menus = createMenuRepository({ findById: jest.fn().mockResolvedValue({ id: 'menu-1', restaurantId: 'rest-1' } as never), findDefaultByRestaurant: jest.fn().mockResolvedValue(null) });
    const categories = createCategoryRepository({ findById: jest.fn().mockResolvedValue({ id: 'cat-1', menuId: 'menu-2', restaurantId: 'rest-1' } as never) });
    const useCases = createCatalogUseCases({ menus, categories, items: createItemRepository(), prices: createPriceRepository(), taxCategories: createTaxCategoryRepository(), modifierGroups: createModifierGroupRepository(), modifiers: createModifierRepository(), itemModifierGroups: createItemModifierGroupRepository(), availability: createAvailabilityRepository(), restaurants, outlets: createOutletRepository() });

    await expect(useCases.createItem({ restaurantId: 'rest-1', menuId: 'menu-1', categoryId: 'cat-1', sku: 'sku-1', name: 'Burger', itemType: 'FOOD' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('creates a nested category when the parent belongs to the same menu', async () => {
    const restaurants = createRestaurantRepository({ findById: jest.fn().mockResolvedValue({ id: 'rest-1' } as never) });
    const menus = createMenuRepository({ findById: jest.fn().mockResolvedValue({ id: 'menu-1', restaurantId: 'rest-1' } as never) });
    const categories = createCategoryRepository({
      findById: jest.fn().mockResolvedValue({ id: 'parent-1', menuId: 'menu-1', restaurantId: 'rest-1', parentCategoryId: null } as never),
      create: jest.fn().mockResolvedValue({ id: 'cat-1', restaurantId: 'rest-1', menuId: 'menu-1', parentCategoryId: 'parent-1' } as never),
    });
    const useCases = createCatalogUseCases({ menus, categories, items: createItemRepository(), prices: createPriceRepository(), taxCategories: createTaxCategoryRepository(), modifierGroups: createModifierGroupRepository(), modifiers: createModifierRepository(), itemModifierGroups: createItemModifierGroupRepository(), availability: createAvailabilityRepository(), restaurants, outlets: createOutletRepository() });

    await useCases.createCategory({ menuId: 'menu-1', parentCategoryId: 'parent-1', name: 'Sides', code: 'sides' });

    expect(categories.create).toHaveBeenCalledWith(expect.objectContaining({ menuId: 'menu-1', restaurantId: 'rest-1', parentCategoryId: 'parent-1' }));
  });

  it('rejects a parent category from another menu', async () => {
    const restaurants = createRestaurantRepository({ findById: jest.fn().mockResolvedValue({ id: 'rest-1' } as never) });
    const menus = createMenuRepository({ findById: jest.fn().mockResolvedValue({ id: 'menu-1', restaurantId: 'rest-1' } as never) });
    const categories = createCategoryRepository({ findById: jest.fn().mockResolvedValue({ id: 'parent-1', menuId: 'menu-2', restaurantId: 'rest-1', parentCategoryId: null } as never) });
    const useCases = createCatalogUseCases({ menus, categories, items: createItemRepository(), prices: createPriceRepository(), taxCategories: createTaxCategoryRepository(), modifierGroups: createModifierGroupRepository(), modifiers: createModifierRepository(), itemModifierGroups: createItemModifierGroupRepository(), availability: createAvailabilityRepository(), restaurants, outlets: createOutletRepository() });

    await expect(useCases.createCategory({ menuId: 'menu-1', parentCategoryId: 'parent-1', name: 'Sides', code: 'sides' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('rejects a category as its own parent', async () => {
    const restaurants = createRestaurantRepository();
    const menus = createMenuRepository();
    const categories = createCategoryRepository({ findById: jest.fn().mockResolvedValue({ id: 'cat-1', menuId: 'menu-1', restaurantId: 'rest-1', parentCategoryId: null } as never) });
    const useCases = createCatalogUseCases({ menus, categories, items: createItemRepository(), prices: createPriceRepository(), taxCategories: createTaxCategoryRepository(), modifierGroups: createModifierGroupRepository(), modifiers: createModifierRepository(), itemModifierGroups: createItemModifierGroupRepository(), availability: createAvailabilityRepository(), restaurants, outlets: createOutletRepository() });

    await expect(useCases.updateCategory('cat-1', { parentCategoryId: 'cat-1' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('rejects circular category hierarchies', async () => {
    const restaurants = createRestaurantRepository();
    const menus = createMenuRepository();
    const categories = createCategoryRepository({
      findById: jest.fn().mockImplementation(async (id: string) => {
        if (id === 'cat-1') return { id: 'cat-1', menuId: 'menu-1', restaurantId: 'rest-1', parentCategoryId: null } as never;
        if (id === 'cat-2') return { id: 'cat-2', menuId: 'menu-1', restaurantId: 'rest-1', parentCategoryId: 'cat-1' } as never;
        return null;
      }),
    });
    const useCases = createCatalogUseCases({ menus, categories, items: createItemRepository(), prices: createPriceRepository(), taxCategories: createTaxCategoryRepository(), modifierGroups: createModifierGroupRepository(), modifiers: createModifierRepository(), itemModifierGroups: createItemModifierGroupRepository(), availability: createAvailabilityRepository(), restaurants, outlets: createOutletRepository() });

    await expect(useCases.updateCategory('cat-1', { parentCategoryId: 'cat-2' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('surfaces duplicate category codes as conflicts', async () => {
    const restaurants = createRestaurantRepository();
    const menus = createMenuRepository({ findById: jest.fn().mockResolvedValue({ id: 'menu-1', restaurantId: 'rest-1' } as never) });
    const categories = createCategoryRepository({ create: jest.fn().mockRejectedValue(Object.assign(new Error('unique constraint violation'), { code: 'RESOURCE_CONFLICT' })) });
    const useCases = createCatalogUseCases({ menus, categories, items: createItemRepository(), prices: createPriceRepository(), taxCategories: createTaxCategoryRepository(), modifierGroups: createModifierGroupRepository(), modifiers: createModifierRepository(), itemModifierGroups: createItemModifierGroupRepository(), availability: createAvailabilityRepository(), restaurants, outlets: createOutletRepository() });

    await expect(useCases.createCategory({ menuId: 'menu-1', name: 'Starters', code: 'starters' })).rejects.toMatchObject({ code: 'RESOURCE_CONFLICT' });
  });

  it('rejects menu items whose restaurant does not match the selected menu', async () => {
    const restaurants = createRestaurantRepository();
    const menus = createMenuRepository({ findById: jest.fn().mockResolvedValue({ id: 'menu-1', restaurantId: 'rest-1' } as never) });
    const categories = createCategoryRepository({ findById: jest.fn().mockResolvedValue({ id: 'cat-1', menuId: 'menu-1', restaurantId: 'rest-1' } as never) });
    const useCases = createCatalogUseCases({ menus, categories, items: createItemRepository(), prices: createPriceRepository(), taxCategories: createTaxCategoryRepository(), modifierGroups: createModifierGroupRepository(), modifiers: createModifierRepository(), itemModifierGroups: createItemModifierGroupRepository(), availability: createAvailabilityRepository(), restaurants, outlets: createOutletRepository() });

    await expect(useCases.createItem({ restaurantId: 'rest-2', menuId: 'menu-1', categoryId: 'cat-1', sku: 'sku-1', name: 'Burger', itemType: 'FOOD' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('creates restaurant-level prices and outlet-specific prices', async () => {
    const outlets = createOutletRepository({ findById: jest.fn().mockResolvedValue({ id: 'outlet-1', restaurantId: 'rest-1' } as never) });
    const items = createItemRepository({ findById: jest.fn().mockResolvedValue({ id: 'item-1', restaurantId: 'rest-1', menuId: 'menu-1', categoryId: 'cat-1' } as never) });
    const prices = createPriceRepository({ list: jest.fn().mockResolvedValue({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } }), create: jest.fn().mockImplementation(async (input) => ({ id: 'price-1', isDefault: input.isDefault ?? true, outletId: input.outletId ?? null, ...input } as never)) });
    const useCases = createCatalogUseCases({ menus: createMenuRepository({ findById: jest.fn().mockResolvedValue({ id: 'menu-1', restaurantId: 'rest-1' } as never) }), categories: createCategoryRepository({ findById: jest.fn().mockResolvedValue({ id: 'cat-1', menuId: 'menu-1', restaurantId: 'rest-1' } as never) }), items, prices, taxCategories: createTaxCategoryRepository(), modifierGroups: createModifierGroupRepository(), modifiers: createModifierRepository(), itemModifierGroups: createItemModifierGroupRepository(), availability: createAvailabilityRepository(), restaurants: createRestaurantRepository(), outlets });

    await useCases.createPrice({ menuItemId: 'item-1', price: '9.99', currency: 'USD' });
    await useCases.createPrice({ menuItemId: 'item-1', outletId: 'outlet-1', price: '10.99', currency: 'USD', isDefault: false });

    expect(prices.create).toHaveBeenCalledWith(expect.objectContaining({ menuItemId: 'item-1' }));
    expect(prices.create).toHaveBeenCalledWith(expect.objectContaining({ menuItemId: 'item-1', outletId: 'outlet-1' }));
  });

  it('rejects invalid price windows and conflicting defaults', async () => {
    const items = createItemRepository({ findById: jest.fn().mockResolvedValue({ id: 'item-1', restaurantId: 'rest-1', menuId: 'menu-1', categoryId: 'cat-1' } as never) });
    const prices = createPriceRepository({
      list: jest.fn().mockResolvedValue({ data: [{ id: 'price-2', menuItemId: 'item-1', outletId: null, price: '9.99', compareAtPrice: null, currency: 'USD', effectiveFrom: null, effectiveTo: null, isDefault: true, status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), deletedAt: null }], pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 } }),
    });
    const useCases = createCatalogUseCases({ menus: createMenuRepository(), categories: createCategoryRepository(), items, prices, taxCategories: createTaxCategoryRepository(), modifierGroups: createModifierGroupRepository(), modifiers: createModifierRepository(), itemModifierGroups: createItemModifierGroupRepository(), availability: createAvailabilityRepository(), restaurants: createRestaurantRepository(), outlets: createOutletRepository() });

    await expect(useCases.createPrice({ menuItemId: 'item-1', price: '9.99', currency: 'USD', effectiveFrom: new Date('2025-01-02T00:00:00Z'), effectiveTo: new Date('2025-01-01T00:00:00Z') })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(useCases.createPrice({ menuItemId: 'item-1', price: '9.99', currency: 'USD', isDefault: true })).rejects.toMatchObject({ code: 'RESOURCE_CONFLICT' });
  });

  it('rejects prices for outlets in another restaurant', async () => {
    const outlets = createOutletRepository({ findById: jest.fn().mockResolvedValue({ id: 'outlet-1', restaurantId: 'rest-2' } as never) });
    const items = createItemRepository({ findById: jest.fn().mockResolvedValue({ id: 'item-1', restaurantId: 'rest-1', menuId: 'menu-1', categoryId: 'cat-1' } as never) });
    const useCases = createCatalogUseCases({ menus: createMenuRepository(), categories: createCategoryRepository(), items, prices: createPriceRepository(), taxCategories: createTaxCategoryRepository(), modifierGroups: createModifierGroupRepository(), modifiers: createModifierRepository(), itemModifierGroups: createItemModifierGroupRepository(), availability: createAvailabilityRepository(), restaurants: createRestaurantRepository(), outlets });

    await expect(useCases.createPrice({ menuItemId: 'item-1', outletId: 'outlet-1', price: '9.99', currency: 'USD' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('rejects overlapping availability ranges and outlet mismatches', async () => {
    const outlets = createOutletRepository({ findById: jest.fn().mockResolvedValue({ id: 'outlet-1', restaurantId: 'rest-2' } as never) });
    const items = createItemRepository({ findById: jest.fn().mockResolvedValue({ id: 'item-1', restaurantId: 'rest-1', menuId: 'menu-1', categoryId: 'cat-1' } as never) });
    const availability = createAvailabilityRepository({ upsert: jest.fn().mockResolvedValue({ id: 'availability-1', menuItemId: 'item-1', outletId: null, isAvailable: true } as never) });
    const useCases = createCatalogUseCases({ menus: createMenuRepository(), categories: createCategoryRepository(), items, prices: createPriceRepository(), taxCategories: createTaxCategoryRepository(), modifierGroups: createModifierGroupRepository(), modifiers: createModifierRepository(), itemModifierGroups: createItemModifierGroupRepository(), availability, restaurants: createRestaurantRepository(), outlets });

    await expect(useCases.upsertAvailability({ menuItemId: 'item-1', outletId: 'outlet-1', isAvailable: true })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(useCases.upsertAvailability({ menuItemId: 'item-1', isAvailable: true, availableFrom: new Date('2025-01-02T00:00:00Z'), availableTo: new Date('2025-01-01T00:00:00Z') })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('bulk assigns an item to selected outlets in its restaurant', async () => {
    const items = createItemRepository({ findById: jest.fn().mockResolvedValue({ id: 'item-1', restaurantId: 'rest-1' } as never) });
    const outlets = createOutletRepository({
      findById: jest.fn().mockImplementation(async (id: string) => ({ id, restaurantId: 'rest-1' } as never)),
    });
    const availability = createAvailabilityRepository({ upsertMany: jest.fn().mockResolvedValue([]) });
    const useCases = createCatalogUseCases({
      menus: createMenuRepository(),
      categories: createCategoryRepository(),
      items,
      prices: createPriceRepository(),
      taxCategories: createTaxCategoryRepository(),
      modifierGroups: createModifierGroupRepository(),
      modifiers: createModifierRepository(),
      itemModifierGroups: createItemModifierGroupRepository(),
      availability,
      restaurants: createRestaurantRepository(),
      outlets,
    });

    await useCases.bulkAssignAvailability('item-1', ['outlet-1', 'outlet-2'], { isAvailable: true });

    expect(availability.upsertMany).toHaveBeenCalledWith([
      expect.objectContaining({ menuItemId: 'item-1', outletId: 'outlet-1', isAvailable: true }),
      expect.objectContaining({ menuItemId: 'item-1', outletId: 'outlet-2', isAvailable: true }),
    ]);
  });

  it('removes an outlet assignment only within the menu item restaurant', async () => {
    const items = createItemRepository({ findById: jest.fn().mockResolvedValue({ id: 'item-1', restaurantId: 'rest-1' } as never) });
    const outlets = createOutletRepository({ findById: jest.fn().mockResolvedValue({ id: 'outlet-1', restaurantId: 'rest-1' } as never) });
    const availability = createAvailabilityRepository({ remove: jest.fn().mockResolvedValue(undefined) });
    const useCases = createCatalogUseCases({
      menus: createMenuRepository(),
      categories: createCategoryRepository(),
      items,
      prices: createPriceRepository(),
      taxCategories: createTaxCategoryRepository(),
      modifierGroups: createModifierGroupRepository(),
      modifiers: createModifierRepository(),
      itemModifierGroups: createItemModifierGroupRepository(),
      availability,
      restaurants: createRestaurantRepository(),
      outlets,
    });

    await useCases.removeAvailability('item-1', 'outlet-1');

    expect(availability.remove).toHaveBeenCalledWith('item-1', 'outlet-1');
  });
});