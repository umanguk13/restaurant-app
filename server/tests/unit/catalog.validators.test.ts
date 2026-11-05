import { categoryListSchema, priceCreateSchema, priceListSchema } from '../../src/modules/catalog/presentation/validators';

describe('catalog validators', () => {
  it('rejects negative menu item prices', () => {
    const { error } = priceCreateSchema.validate({
      menuItemId: '550e8400-e29b-41d4-a716-446655440000',
      price: '-1.00',
      currency: 'USD',
    });

    expect(error).toBeDefined();
  });

  it('accepts category search and a bounded comma-separated menu item price filter', () => {
    expect(categoryListSchema.validate({ search: 'bakery', page: 1, pageSize: 20 }).error).toBeUndefined();
    expect(priceListSchema.validate({
      menuItemIds: '550e8400-e29b-41d4-a716-446655440000,550e8400-e29b-41d4-a716-446655440001',
      page: 1,
      pageSize: 100,
    }).error).toBeUndefined();
  });

  it('rejects malformed or oversized menu item price filters', () => {
    expect(priceListSchema.validate({ menuItemIds: 'not-a-uuid' }).error).toBeDefined();
    expect(priceListSchema.validate({ menuItemIds: Array(101).fill('550e8400-e29b-41d4-a716-446655440000').join(',') }).error).toBeDefined();
  });
});
