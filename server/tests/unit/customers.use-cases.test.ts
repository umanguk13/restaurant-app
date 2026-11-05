import { createCustomerUseCases } from '../../src/modules/customers/application/use-cases';

describe('customer use cases', () => {
  function harness() {
    const transaction = {} as any;
    const dependencies = {
      sequelize: { transaction: jest.fn(async (handler: (tx: any) => Promise<unknown>) => handler(transaction)) },
      customers: { findById: jest.fn(), list: jest.fn(), create: jest.fn().mockResolvedValue({ id: 'customer-1', restaurantId: 'restaurant-1', customerNumber: 'CUS-000001' }), update: jest.fn().mockResolvedValue({ id: 'customer-1', restaurantId: 'restaurant-1', status: 'INACTIVE' }) },
      addresses: { findById: jest.fn(), listByCustomer: jest.fn().mockResolvedValue([]), create: jest.fn().mockResolvedValue({ id: 'address-1', customerId: 'customer-1', isDefault: true }), update: jest.fn(), delete: jest.fn(), clearDefault: jest.fn() },
      numbers: { allocateNextNumber: jest.fn().mockResolvedValue('CUS-000001') },
      restaurants: { findById: jest.fn().mockResolvedValue({ id: 'restaurant-1', workspaceId: 'workspace-1' }) },
      workspaces: { findById: jest.fn().mockResolvedValue({ id: 'workspace-1', organizationId: 'organization-1' }) },
      outlets: { findById: jest.fn() },
      audit: { record: jest.fn().mockResolvedValue({}) },
      orders: { list: jest.fn() },
    } as any;
    return { dependencies, useCases: createCustomerUseCases(dependencies) };
  }

  it('generates a server-side restaurant-scoped customer number and ignores client scope', async () => {
    const { dependencies, useCases } = harness();
    const result = await useCases.createCustomer({ firstName: 'Ada', lastName: 'Lovelace', customerNumber: 'ATTACK', restaurantId: 'other' } as any, { organizationId: 'organization-1', workspaceId: 'workspace-1', restaurantId: 'restaurant-1', authenticatedUserId: 'user-1' });
    expect(result.customerNumber).toBe('CUS-000001');
    expect(dependencies.numbers.allocateNextNumber).toHaveBeenCalledWith({ restaurantId: 'restaurant-1', prefix: 'CUS-', startingNumber: 1 }, expect.anything());
    expect(dependencies.customers.create).toHaveBeenCalledWith(expect.objectContaining({ restaurantId: 'restaurant-1', workspaceId: 'workspace-1', organizationId: 'organization-1', customerNumber: 'CUS-000001' }), expect.anything());
  });

  it('rejects a customer from another restaurant', async () => {
    const { dependencies, useCases } = harness();
    dependencies.customers.findById.mockResolvedValue({ id: 'customer-b', restaurantId: 'restaurant-b' });
    await expect(useCases.getCustomer('customer-b', { restaurantId: 'restaurant-1' })).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
  });

  it('clears an existing default before creating a new default address in one transaction', async () => {
    const { dependencies, useCases } = harness();
    dependencies.customers.findById.mockResolvedValue({ id: 'customer-1', restaurantId: 'restaurant-1' });
    await useCases.createAddress('customer-1', { addressLine1: '1 Main', city: 'City', country: 'US', isDefault: true }, { restaurantId: 'restaurant-1', authenticatedUserId: 'user-1' });
    expect(dependencies.addresses.clearDefault).toHaveBeenCalledWith('customer-1', expect.anything());
    expect(dependencies.addresses.create).toHaveBeenCalledWith('customer-1', expect.objectContaining({ isDefault: true }), expect.anything());
  });
});
