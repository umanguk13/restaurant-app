import { Op } from 'sequelize';
import { MenuItemPriceModel, RestaurantCatalogPricingModel } from '../../src/modules/catalog/infrastructure/models';
import { SequelizeOrderCatalogRepository } from '../../src/modules/orders/infrastructure/repositories';

function priceRow(input: {
  id: string;
  outletId: string | null;
  price: string;
  effectiveFrom?: Date | null;
  effectiveTo?: Date | null;
}) {
  const value = {
    id: input.id,
    menuItemId: 'item-1',
    variantId: 'variant-1',
    outletId: input.outletId,
    price: input.price,
    status: 'ACTIVE',
    isDefault: true,
    effectiveFrom: input.effectiveFrom ?? null,
    effectiveTo: input.effectiveTo ?? null,
  };
  return { ...value, toJSON: () => value };
}

describe('order catalog pricing', () => {
  afterEach(() => jest.restoreAllMocks());

  it('requires an outlet when independent pricing is enabled', async () => {
    jest.spyOn(RestaurantCatalogPricingModel, 'findByPk').mockResolvedValue({ pricingMode: 'INDEPENDENT_OUTLET' } as never);
    const findPrices = jest.spyOn(MenuItemPriceModel, 'findAll');
    const repository = new SequelizeOrderCatalogRepository();

    await expect(repository.findMenuItemPrice({
      menuItemId: 'item-1',
      restaurantId: 'restaurant-1',
      variantId: 'variant-1',
    })).resolves.toBeNull();

    expect(findPrices).not.toHaveBeenCalled();
  });

  it('uses a common price when an outlet override is expired in common-with-overrides mode', async () => {
    jest.spyOn(RestaurantCatalogPricingModel, 'findByPk').mockResolvedValue({ pricingMode: 'COMMON_WITH_OVERRIDES' } as never);
    const findPrices = jest.spyOn(MenuItemPriceModel, 'findAll').mockResolvedValue([
      priceRow({ id: 'expired-outlet-price', outletId: 'outlet-1', price: '9.00', effectiveTo: new Date(Date.now() - 60_000) }),
      priceRow({ id: 'common-price', outletId: null, price: '7.00' }),
    ] as never);
    const repository = new SequelizeOrderCatalogRepository();

    await expect(repository.findMenuItemPrice({
      menuItemId: 'item-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      variantId: 'variant-1',
    })).resolves.toMatchObject({ id: 'common-price', price: '7.00' });

    const where = findPrices.mock.calls[0]?.[0]?.where as Record<PropertyKey, unknown>;
    expect(where).toMatchObject({ menuItemId: 'item-1', variantId: 'variant-1' });
    expect(where[Op.or]).toEqual([{ outletId: 'outlet-1' }, { outletId: null }]);
  });

  it('queries only the selected outlet and variant in independent pricing mode', async () => {
    jest.spyOn(RestaurantCatalogPricingModel, 'findByPk').mockResolvedValue({ pricingMode: 'INDEPENDENT_OUTLET' } as never);
    const findPrices = jest.spyOn(MenuItemPriceModel, 'findAll').mockResolvedValue([
      priceRow({ id: 'outlet-price', outletId: 'outlet-1', price: '9.00' }),
    ] as never);
    const repository = new SequelizeOrderCatalogRepository();

    await expect(repository.findMenuItemPrice({
      menuItemId: 'item-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      variantId: 'variant-1',
    })).resolves.toMatchObject({ id: 'outlet-price', price: '9.00' });

    expect(findPrices.mock.calls[0]?.[0]?.where).toMatchObject({
      menuItemId: 'item-1',
      variantId: 'variant-1',
      outletId: 'outlet-1',
    });
  });
});
