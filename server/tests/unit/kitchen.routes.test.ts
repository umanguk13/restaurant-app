jest.mock('../../src/modules/kitchen/infrastructure/repositories', () => {
  return {
    SequelizeKitchenRepository: jest.fn().mockImplementation(() => ({ findById: jest.fn().mockImplementation(async (id: string) => (id === 'kitchen-1' ? { id: 'kitchen-1', outletId: 'outlet-1' } : null)) })),
    SequelizeKotRepository: jest.fn().mockImplementation(() => ({ findById: jest.fn().mockImplementation(async (id: string) => (id === 'kot-1' ? { id: 'kot-1', outletId: 'outlet-1' } : null)) })),
    SequelizeKotItemRepository: jest.fn().mockImplementation(() => ({ findById: jest.fn().mockResolvedValue({ id: 'item-1', kotId: 'kot-1' }) })),
  };
});

import { createKitchenByKitchenIdScopeResolver, createKotByKotIdScopeResolver } from '../../src/modules/kitchen/presentation/routes';

describe('kitchen route scope resolvers', () => {
  it('resolves kitchen station scope from the kitchenId route param', async () => {
    const resolver = createKitchenByKitchenIdScopeResolver();
    await expect(resolver({ params: { kitchenId: 'kitchen-1' } } as never)).resolves.toEqual({ scopeType: 'OUTLET', scopeId: 'outlet-1' });
    await expect(resolver({ params: { kitchenId: 'missing' } } as never)).resolves.toBeNull();
  });

  it('resolves KOT item list scope from the kotId route param', async () => {
    const resolver = createKotByKotIdScopeResolver();
    await expect(resolver({ params: { kotId: 'kot-1' } } as never)).resolves.toEqual({ scopeType: 'OUTLET', scopeId: 'outlet-1' });
    await expect(resolver({ params: { kotId: 'missing' } } as never)).resolves.toBeNull();
  });
});
