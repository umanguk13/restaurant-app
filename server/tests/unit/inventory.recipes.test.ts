import { RecipeConsumptionService } from '../../src/modules/inventory/application/recipes';
import { RecipeView } from '../../src/modules/inventory/domain/recipes';

const unit = {
  id: 'unit-kg',
  code: 'kg',
  name: 'Kilogram',
  symbol: 'kg',
  unitType: 'WEIGHT',
  baseUnitCode: null,
  conversionFactor: '1',
  precision: 6,
};

function recipe(): RecipeView {
  return {
    id: 'recipe-1',
    restaurantId: 'restaurant-1',
    outletId: 'outlet-1',
    menuItemId: 'menu-1',
    menuItemName: 'Rice bowl',
    name: 'Rice bowl recipe',
    description: null,
    version: 1,
    status: 'ACTIVE',
    yieldQuantity: '2',
    yieldUnit: unit,
    effectiveFrom: null,
    effectiveTo: null,
    componentCount: 1,
    components: [{
      id: 'component-1',
      inventoryItemId: 'item-1',
      itemName: 'Rice',
      sku: 'RICE',
      quantity: '4',
      unit,
      wastePercent: '10',
      convertedBaseQuantity: '4',
      baseUnit: 'kg',
      notes: null,
    }],
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
}

describe('recipe theoretical consumption preview', () => {
  const service = new RecipeConsumptionService();

  it('scales quantity and waste deterministically and never mutates stock', () => {
    const result = service.calculate(recipe(), '3');

    expect(result.lines).toEqual([expect.objectContaining({
      requiredQuantity: '6.6',
      requiredBaseQuantity: '6.6',
      baseUnit: 'kg',
      wastePercent: '10',
    })]);
    expect(result.theoreticalOnly).toBe(true);
    expect(result.stockMutated).toBe(false);
    expect(result.soldQuantity).toBe('3');
  });

  it('rejects zero, negative, and excess-precision preview quantities', () => {
    for (const quantity of ['0', '-1', '1.0000001']) {
      expect(() => service.calculate(recipe(), quantity)).toThrow();
    }
  });
});
