import { evaluateStockAlert, normalizeReorderConfiguration } from '../../src/modules/inventory/application/replenishment';

describe('inventory replenishment rules', () => {
  const input = {
    inventoryItemId: '50000000-0000-4000-8000-000000000001',
    reorderPoint: '10',
    reorderQuantity: '20',
    maximumStockLevel: null,
    enabled: true,
  };

  it('normalizes a valid outlet reorder configuration without losing decimal precision', () => {
    expect(normalizeReorderConfiguration({ ...input, reorderPoint: '10.250001' })).toMatchObject({
      reorderPoint: '10.250001',
      reorderQuantity: '20',
      enabled: true,
    });
  });

  it.each([
    ['negative reorder point', { reorderPoint: '-1' }],
    ['zero reorder quantity', { reorderQuantity: '0' }],
    ['maximum below reorder point', { maximumStockLevel: '9' }],
    ['maximum below reorder quantity', { reorderQuantity: '20', maximumStockLevel: '19' }],
    ['excess decimal precision', { reorderPoint: '1.0000001' }],
  ])('rejects %s', (_label, changes) => {
    expect(() => normalizeReorderConfiguration({ ...input, ...changes })).toThrow();
  });

  it('returns LOW and the configured reorder quantity at or below the threshold', () => {
    expect(evaluateStockAlert({
      availableStock: '4',
      reorderPoint: '10',
      reorderQuantity: '20',
      maximumStockLevel: null,
    })).toEqual({ status: 'LOW', recommendedReplenishmentQuantity: '20' });
  });

  it('returns NORMAL without a recommendation above the threshold', () => {
    expect(evaluateStockAlert({
      availableStock: '15',
      reorderPoint: '10',
      reorderQuantity: '20',
      maximumStockLevel: null,
    })).toEqual({ status: 'NORMAL', recommendedReplenishmentQuantity: null });
  });

  it('recommends the quantity needed to reach maximum stock when configured', () => {
    expect(evaluateStockAlert({
      availableStock: '4',
      reorderPoint: '10',
      reorderQuantity: '10',
      maximumStockLevel: '30',
    })).toEqual({ status: 'LOW', recommendedReplenishmentQuantity: '26' });
  });

  it('supports zero available stock and never recommends a negative quantity', () => {
    expect(evaluateStockAlert({
      availableStock: '0',
      reorderPoint: '10',
      reorderQuantity: '20',
      maximumStockLevel: '30',
    })).toEqual({ status: 'LOW', recommendedReplenishmentQuantity: '30' });
  });
});
