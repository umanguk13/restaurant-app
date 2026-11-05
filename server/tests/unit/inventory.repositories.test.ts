import { InventoryItemModel, StockBalanceModel } from '../../src/modules/inventory/infrastructure/models';
import { SequelizeStockBalanceRepository } from '../../src/modules/inventory/infrastructure/repositories';

describe('SequelizeStockBalanceRepository', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('filters balances through a joined restaurant-owned item before pagination', async () => {
    const balanceQuery = jest.spyOn(StockBalanceModel, 'findAndCountAll').mockResolvedValue({
      rows: [],
      count: 0,
    } as never);
    const repository = new SequelizeStockBalanceRepository();

    await repository.list({
      restaurantId: 'restaurant-1',
      categoryId: 'category-1',
      page: 2,
      pageSize: 10,
    });

    expect(balanceQuery).toHaveBeenCalledWith(expect.objectContaining({
      where: {},
      include: [expect.objectContaining({
        model: InventoryItemModel,
        as: 'inventoryItem',
        required: true,
        where: { restaurantId: 'restaurant-1', categoryId: 'category-1' },
      })],
      offset: 10,
      limit: 10,
    }));
  });
});
