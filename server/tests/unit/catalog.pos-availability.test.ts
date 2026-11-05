import { Op } from 'sequelize';
import { MenuCategoryModel, MenuItemAvailabilityModel, MenuItemModel, MenuItemPriceModel, ModifierModel } from '../../src/modules/catalog/infrastructure/models';
import { SequelizeMenuCategoryRepository, SequelizeMenuItemPriceRepository, SequelizeMenuItemRepository, SequelizeModifierRepository } from '../../src/modules/catalog/infrastructure/repositories';

describe('POS catalog outlet availability', () => {
  afterEach(() => jest.restoreAllMocks());

  it('includes only currently assigned items at the selected outlet before pagination', async () => {
    const item = {
      id: 'available-item',
      get: () => ({
        id: 'available-item',
        restaurantId: 'restaurant-1',
        menuId: 'menu-1',
        categoryId: 'category-1',
        sku: 'AVAILABLE',
        name: 'Available item',
        status: 'ACTIVE',
        isAvailable: true,
      }),
    };
    const findAssignments = jest.spyOn(MenuItemAvailabilityModel, 'findAll').mockResolvedValue([
      { menuItemId: 'available-item' },
    ] as never);
    const listItems = jest.spyOn(MenuItemModel, 'findAndCountAll').mockResolvedValue({
      rows: [item],
      count: 1,
    } as never);

    const result = await new SequelizeMenuItemRepository().list({
      page: 1,
      pageSize: 20,
      status: 'ACTIVE',
      isAvailable: true,
      availableAtOutletId: 'outlet-1',
    });

    expect(findAssignments).toHaveBeenCalledWith(expect.objectContaining({
      attributes: ['menuItemId'],
      where: expect.objectContaining({
        outletId: 'outlet-1',
        isAvailable: true,
        [Op.and]: [
          expect.objectContaining({
            [Op.or]: expect.arrayContaining([
              { availableFrom: null },
              expect.objectContaining({
                availableFrom: expect.objectContaining({ [Op.lte]: expect.any(Date) }),
              }),
            ]),
          }),
          expect.objectContaining({
            [Op.or]: expect.arrayContaining([
              { availableTo: null },
              expect.objectContaining({
                availableTo: expect.objectContaining({ [Op.gte]: expect.any(Date) }),
              }),
            ]),
          }),
        ],
      }),
    }));
    expect(listItems).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        status: 'ACTIVE',
        isAvailable: true,
        id: { [Op.in]: ['available-item'] },
      },
      limit: 20,
      offset: 0,
    }));
    expect(result.data.map((entry) => entry.id)).toEqual(['available-item']);
    expect(result.pagination.total).toBe(1);
  });

  it('does not apply outlet exclusions to restaurant-level catalog lists', async () => {
    jest.spyOn(MenuItemAvailabilityModel, 'findAll');
    jest.spyOn(MenuItemModel, 'findAndCountAll').mockResolvedValue({
      rows: [],
      count: 0,
    } as never);

    await new SequelizeMenuItemRepository().list({ restaurantId: 'restaurant-1' });

    expect(MenuItemAvailabilityModel.findAll).not.toHaveBeenCalled();
  });

  it('applies item search before pagination', async () => {
    const listItems = jest.spyOn(MenuItemModel, 'findAndCountAll').mockResolvedValue({
      rows: [],
      count: 0,
    } as never);

    await new SequelizeMenuItemRepository().list({
      page: 1,
      pageSize: 20,
      search: 'cake',
      restaurantId: 'restaurant-1',
    });

    expect(listItems).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        restaurantId: 'restaurant-1',
        [Op.or]: [
          { name: { [Op.iLike]: '%cake%' } },
          { sku: { [Op.iLike]: '%cake%' } },
          { description: { [Op.iLike]: '%cake%' } },
        ],
      }),
    }));
  });

  it('applies category search before pagination', async () => {
    const listCategories = jest.spyOn(MenuCategoryModel, 'findAndCountAll').mockResolvedValue({
      rows: [],
      count: 0,
    } as never);

    await new SequelizeMenuCategoryRepository().list({
      page: 1,
      pageSize: 20,
      search: 'dessert',
      menuId: 'menu-1',
    });

    expect(listCategories).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        menuId: 'menu-1',
        [Op.or]: [
          { name: { [Op.iLike]: '%dessert%' } },
          { code: { [Op.iLike]: '%dessert%' } },
          { description: { [Op.iLike]: '%dessert%' } },
        ],
      }),
    }));
  });

  it('limits listed prices to the selected restaurant and requested item IDs', async () => {
    const listPrices = jest.spyOn(MenuItemPriceModel, 'findAndCountAll').mockResolvedValue({
      rows: [],
      count: 0,
    } as never);

    await new SequelizeMenuItemPriceRepository().list({
      page: 1,
      pageSize: 100,
      restaurantId: 'restaurant-1',
      menuItemIds: ['item-1', 'item-2'],
    });

    expect(listPrices).toHaveBeenCalledWith(expect.objectContaining({
      where: { menuItemId: { [Op.in]: ['item-1', 'item-2'] } },
      include: [{
        model: MenuItemModel,
        as: 'menuItem',
        required: true,
        attributes: [],
        where: { restaurantId: 'restaurant-1' },
      }],
      distinct: true,
    }));
  });

  it('fails closed when a price list has no restaurant scope', async () => {
    const listPrices = jest.spyOn(MenuItemPriceModel, 'findAndCountAll').mockResolvedValue({
      rows: [],
      count: 0,
    } as never);

    await new SequelizeMenuItemPriceRepository().list({ page: 1, pageSize: 20 });

    expect(listPrices).toHaveBeenCalledWith(expect.objectContaining({
      include: [expect.objectContaining({ where: { restaurantId: null } })],
    }));
  });

  it('limits listed modifiers to groups owned by the selected restaurant', async () => {
    const listModifiers = jest.spyOn(ModifierModel, 'findAndCountAll').mockResolvedValue({
      rows: [],
      count: 0,
    } as never);

    await new SequelizeModifierRepository().list({
      page: 1,
      pageSize: 20,
      restaurantId: 'restaurant-1',
      modifierGroupId: 'group-1',
    });

    expect(listModifiers).toHaveBeenCalledWith(expect.objectContaining({
      where: { modifierGroupId: 'group-1' },
      include: [{
        model: expect.anything(),
        as: 'modifierGroup',
        required: true,
        attributes: [],
        where: { restaurantId: 'restaurant-1' },
      }],
      distinct: true,
    }));
  });
});
