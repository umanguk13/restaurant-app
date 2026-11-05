import { createInventoryUseCases } from '../../src/modules/inventory/application/use-cases';
import { createLegacyRequestHash } from '../../src/modules/inventory/application/services';

function createTransactionMock() {
  return { commit: jest.fn(), rollback: jest.fn() };
}

function createHarness(overrides = {}) {
  const transaction = createTransactionMock();
  const dependencies = {
    sequelize: {
      transaction: jest.fn(async (handler) => {
        try {
          const result = await handler(transaction);
          await transaction.commit();
          return result;
        } catch (error) {
          await transaction.rollback();
          throw error;
        }
      }),
    },
    categories: { findById: jest.fn(), findByCode: jest.fn(), list: jest.fn(), create: jest.fn(), update: jest.fn() },
    units: { findById: jest.fn(), findByCode: jest.fn(), list: jest.fn(), create: jest.fn(), update: jest.fn() },
    items: { findById: jest.fn(), findBySku: jest.fn(), list: jest.fn(), create: jest.fn(), update: jest.fn() },
    balances: { findByItemAndOutlet: jest.fn(), create: jest.fn(), update: jest.fn(), list: jest.fn() },
    movements: { findById: jest.fn(), list: jest.fn(), create: jest.fn() },
    idempotency: { findByKey: jest.fn(), create: jest.fn(), linkResult: jest.fn() },
    scopeLookup: { findRestaurantById: jest.fn(), findOutletById: jest.fn() },
    audit: { record: jest.fn() },
    ...overrides,
  };

  return { dependencies, useCases: createInventoryUseCases(dependencies as any), transaction };
}

describe('inventory use-cases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects reassigning an inventory item to an outlet owned by another restaurant', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.items.findById.mockResolvedValue({
      id: 'item-1',
      restaurantId: 'restaurant-1',
      outletId: null,
      status: 'ACTIVE',
    });
    dependencies.scopeLookup.findRestaurantById.mockResolvedValue({ id: 'restaurant-1' });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({
      id: 'outlet-foreign',
      restaurantId: 'restaurant-2',
    });

    await expect(useCases.updateItem('item-1', { outletId: 'outlet-foreign' }, {
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      authenticatedUserId: 'user-1',
      sessionId: 'session-1',
      requestId: 'request-1',
      ipAddress: null,
      userAgent: null,
    })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'Outlet does not belong to the requested restaurant.',
    });

    expect(dependencies.items.update).not.toHaveBeenCalled();
    expect(dependencies.audit.record).not.toHaveBeenCalled();
  });

  it('allows assigning an inventory item to an outlet in the same restaurant', async () => {
    const { dependencies, useCases, transaction } = createHarness();
    const current = {
      id: 'item-1',
      restaurantId: 'restaurant-1',
      outletId: null,
      status: 'ACTIVE',
      minimumStockLevel: '0',
      reorderLevel: '0',
      reorderQuantity: '0',
      maximumStockLevel: null,
      defaultCost: '1',
      sku: 'RICE',
    };
    const updated = { ...current, outletId: 'outlet-1' };
    dependencies.items.findById.mockResolvedValue(current);
    dependencies.scopeLookup.findRestaurantById.mockResolvedValue({ id: 'restaurant-1' });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({
      id: 'outlet-1',
      restaurantId: 'restaurant-1',
    });
    dependencies.items.update.mockResolvedValue(updated);
    dependencies.audit.record.mockResolvedValue(undefined);

    await expect(useCases.updateItem('item-1', { outletId: 'outlet-1' }, {
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      authenticatedUserId: 'user-1',
      sessionId: 'session-1',
      requestId: 'request-1',
      ipAddress: null,
      userAgent: null,
    })).resolves.toEqual(updated);

    expect(dependencies.items.update).toHaveBeenCalledWith('item-1', { outletId: 'outlet-1' }, transaction);
    expect(dependencies.audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'INVENTORY_ITEM_UPDATED',
      resourceId: 'item-1',
    }), { transaction });
  });

  it('consumes stock through one ledger movement and audit record', async () => {
    const { dependencies, useCases, transaction } = createHarness();
    const balance = {
      id: 'balance-1',
      inventoryItemId: 'item-1',
      outletId: 'outlet-1',
      quantityOnHand: '8',
      quantityReserved: '0',
      quantityAvailable: '8',
      averageCost: '2',
      lastMovementAt: null,
      version: 1,
    };
    dependencies.items.findById.mockResolvedValue({
      id: 'item-1',
      restaurantId: 'restaurant-1',
      outletId: null,
      status: 'ACTIVE',
    });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({
      id: 'outlet-1',
      restaurantId: 'restaurant-1',
    });
    dependencies.idempotency.findByKey.mockResolvedValue(null);
    dependencies.balances.findByItemAndOutlet.mockResolvedValue(balance);
    dependencies.balances.update.mockResolvedValue({
      ...balance,
      quantityOnHand: '6',
      quantityAvailable: '6',
      version: 2,
    });
    dependencies.movements.create.mockResolvedValue({ id: 'movement-1' });

    const result = await useCases.consumeStock({
      inventoryItemId: 'item-1',
      outletId: 'outlet-1',
      quantity: '2',
      referenceType: 'MANUAL' as const,
      referenceId: 'manual-note-1',
      idempotencyKey: 'atomic-consume',
    }, {
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      authenticatedUserId: 'user-1',
      sessionId: 'session-1',
      requestId: 'request-1',
      ipAddress: null,
      userAgent: null,
    });

    expect(result.movementIds).toEqual(['movement-1']);
    expect(dependencies.balances.update).toHaveBeenCalledWith('balance-1', expect.objectContaining({
      quantityOnHand: '6',
      quantityAvailable: '6',
      version: 2,
    }), transaction);
    expect(dependencies.idempotency.findByKey).toHaveBeenCalledWith({
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      idempotencyKey: 'atomic-consume',
    }, transaction);
    expect(dependencies.idempotency.create).toHaveBeenCalledWith(expect.objectContaining({
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      idempotencyKey: 'atomic-consume',
    }), transaction);
    expect(dependencies.idempotency.linkResult).toHaveBeenCalledWith(expect.objectContaining({
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      idempotencyKey: 'atomic-consume',
    }), transaction);
    expect(dependencies.movements.create).toHaveBeenCalledWith(expect.objectContaining({
      movementType: 'SALE_CONSUMPTION',
      quantity: '2',
      balanceBefore: '8',
      balanceAfter: '6',
      referenceType: 'MANUAL',
      referenceId: 'manual-note-1',
      actorUserId: 'user-1',
    }), transaction);
    expect(dependencies.audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'STOCK_CONSUMED',
      resourceId: 'movement-1',
      scopeType: 'OUTLET',
      scopeId: 'outlet-1',
    }), { transaction });
  });

  it('rejects consumption against an outlet from another restaurant before touching stock', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.items.findById.mockResolvedValue({
      id: 'item-1',
      restaurantId: 'restaurant-1',
      outletId: null,
      status: 'ACTIVE',
    });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({
      id: 'outlet-2',
      restaurantId: 'restaurant-2',
    });

    await expect(useCases.consumeStock({
      inventoryItemId: 'item-1',
      outletId: 'outlet-2',
      quantity: '1',
      referenceType: 'MANUAL',
      referenceId: 'manual-note-1',
    }, {
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      authenticatedUserId: 'user-1',
      sessionId: 'session-1',
      requestId: 'request-1',
      ipAddress: null,
      userAgent: null,
    })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'Outlet must belong to the same restaurant as the inventory item.',
    });
    expect(dependencies.balances.findByItemAndOutlet).not.toHaveBeenCalled();
    expect(dependencies.balances.update).not.toHaveBeenCalled();
    expect(dependencies.movements.create).not.toHaveBeenCalled();
    expect(dependencies.audit.record).not.toHaveBeenCalled();
  });

  it('rejects a request for another outlet in the same restaurant when the actor context is outlet-scoped', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.items.findById.mockResolvedValue({
      id: 'item-1',
      restaurantId: 'restaurant-1',
      outletId: null,
      status: 'ACTIVE',
    });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({
      id: 'outlet-2',
      restaurantId: 'restaurant-1',
    });

    await expect(useCases.consumeStock({
      inventoryItemId: 'item-1',
      outletId: 'outlet-2',
      quantity: '1',
      referenceType: 'MANUAL',
      referenceId: 'manual-note-1',
    }, {
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      authenticatedUserId: 'user-1',
      sessionId: 'session-1',
      requestId: 'request-1',
      ipAddress: null,
      userAgent: null,
    })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Outlet is outside the authenticated application context.',
    });
    expect(dependencies.balances.findByItemAndOutlet).not.toHaveBeenCalled();
    expect(dependencies.movements.create).not.toHaveBeenCalled();
    expect(dependencies.audit.record).not.toHaveBeenCalled();
  });

  it('rejects an Order or KOT identifier as an authoritative source reference', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.items.findById.mockResolvedValue({
      id: 'item-1',
      restaurantId: 'restaurant-1',
      outletId: null,
      status: 'ACTIVE',
    });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({
      id: 'outlet-1',
      restaurantId: 'restaurant-1',
    });

    await expect(useCases.consumeStock({
      inventoryItemId: 'item-1',
      outletId: 'outlet-1',
      quantity: '1',
      referenceType: 'KOT',
      referenceId: 'kot-1',
    } as never, {
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      authenticatedUserId: 'user-1',
      sessionId: 'session-1',
      requestId: 'request-1',
      ipAddress: null,
      userAgent: null,
    })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'Only MANUAL source references are supported for explicit consumption.',
    });
    expect(dependencies.balances.findByItemAndOutlet).not.toHaveBeenCalled();
    expect(dependencies.movements.create).not.toHaveBeenCalled();
    expect(dependencies.audit.record).not.toHaveBeenCalled();
  });

  it('rejects insufficient stock without updating the balance, writing a movement, or auditing success', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.items.findById.mockResolvedValue({
      id: 'item-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      status: 'ACTIVE',
    });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({
      id: 'outlet-1',
      restaurantId: 'restaurant-1',
    });
    dependencies.balances.findByItemAndOutlet.mockResolvedValue({
      id: 'balance-1',
      inventoryItemId: 'item-1',
      outletId: 'outlet-1',
      quantityOnHand: '1',
      quantityReserved: '0',
      quantityAvailable: '1',
      averageCost: '2',
      lastMovementAt: null,
      version: 1,
    });

    await expect(useCases.consumeStock({
      inventoryItemId: 'item-1',
      outletId: 'outlet-1',
      quantity: '2',
      referenceType: 'MANUAL',
      referenceId: 'manual-note-1',
    }, {
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      authenticatedUserId: 'user-1',
      sessionId: 'session-1',
      requestId: 'request-1',
      ipAddress: null,
      userAgent: null,
    })).rejects.toMatchObject({
      code: 'BUSINESS_RULE_VIOLATION',
      message: 'Insufficient stock for consumption.',
    });
    expect(dependencies.balances.update).not.toHaveBeenCalled();
    expect(dependencies.movements.create).not.toHaveBeenCalled();
    expect(dependencies.audit.record).not.toHaveBeenCalled();
  });

  it('replays same-key stock consumption without creating another movement', async () => {
    const { dependencies, useCases } = createHarness();
    const balance = {
      id: 'balance-1',
      inventoryItemId: 'item-1',
      outletId: 'outlet-1',
      quantityOnHand: '8',
      quantityReserved: '0',
      quantityAvailable: '8',
      averageCost: '2',
      lastMovementAt: null,
      version: 1,
    };
    let storedResult: unknown = null;
    let storedRequestHash: string | null = null;
    dependencies.items.findById.mockResolvedValue({
      id: 'item-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      status: 'ACTIVE',
    });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({
      id: 'outlet-1',
      restaurantId: 'restaurant-1',
    });
    dependencies.idempotency.findByKey.mockImplementation(async () => storedResult && storedRequestHash
      ? { id: 'idempotency-1', requestHash: storedRequestHash, responsePayload: storedResult }
      : null);
    dependencies.idempotency.create.mockImplementation(async (input) => {
      storedRequestHash = input.requestHash;
      return { id: 'idempotency-1', requestHash: input.requestHash };
    });
    dependencies.idempotency.linkResult.mockImplementation(async (input) => {
      storedResult = input.responsePayload;
    });
    dependencies.balances.findByItemAndOutlet.mockResolvedValue(balance);
    dependencies.balances.update.mockResolvedValue({
      ...balance,
      quantityOnHand: '6',
      quantityAvailable: '6',
      version: 2,
    });
    dependencies.movements.create.mockResolvedValue({ id: 'movement-1' });
    const input = {
      inventoryItemId: 'item-1',
      outletId: 'outlet-1',
      quantity: '2',
      referenceType: 'MANUAL' as const,
      referenceId: 'manual-note-1',
      idempotencyKey: 'same-operation',
    };
    const actor = {
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      authenticatedUserId: 'user-1',
      sessionId: 'session-1',
      requestId: 'request-1',
      ipAddress: null,
      userAgent: null,
    };

    const first = await useCases.consumeStock(input, actor);
    storedRequestHash = createLegacyRequestHash({
      inventoryItemId: input.inventoryItemId,
      outletId: input.outletId,
      quantity: input.quantity,
      referenceType: input.referenceType,
      referenceId: input.referenceId,
      idempotencyKey: undefined,
    });
    const replay = await useCases.consumeStock(input, actor);

    expect(replay).toEqual(first);
    expect(dependencies.balances.update).toHaveBeenCalledTimes(1);
    expect(dependencies.movements.create).toHaveBeenCalledTimes(1);
    expect(dependencies.audit.record).toHaveBeenCalledTimes(1);
    expect(dependencies.idempotency.create.mock.calls[0]?.[0].requestHash).toHaveLength(64);
  });

  it('rolls back staged consumption when movement creation fails', async () => {
    const { dependencies, useCases, transaction } = createHarness();
    const balance = {
      id: 'balance-1',
      inventoryItemId: 'item-1',
      outletId: 'outlet-1',
      quantityOnHand: '8',
      quantityReserved: '0',
      quantityAvailable: '8',
      averageCost: '2',
      lastMovementAt: null,
      version: 1,
    };
    dependencies.items.findById.mockResolvedValue({
      id: 'item-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      status: 'ACTIVE',
    });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({
      id: 'outlet-1',
      restaurantId: 'restaurant-1',
    });
    dependencies.idempotency.findByKey.mockResolvedValue(null);
    dependencies.balances.findByItemAndOutlet.mockResolvedValue(balance);
    dependencies.balances.update.mockResolvedValue({
      ...balance,
      quantityOnHand: '6',
      quantityAvailable: '6',
      version: 2,
    });
    dependencies.movements.create.mockRejectedValue(new Error('Injected repository failure'));
    const input = {
      inventoryItemId: 'item-1',
      outletId: 'outlet-1',
      quantity: '2',
      referenceType: 'MANUAL' as const,
      referenceId: 'manual-note-1',
      idempotencyKey: 'rollback-operation',
    };
    const actor = {
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      authenticatedUserId: 'user-1',
      sessionId: 'session-1',
      requestId: 'request-1',
      ipAddress: null,
      userAgent: null,
    };

    await expect(useCases.consumeStock(input, actor)).rejects.toThrow('Injected repository failure');

    expect(dependencies.idempotency.create).toHaveBeenCalledWith(expect.anything(), transaction);
    expect(dependencies.balances.findByItemAndOutlet).toHaveBeenCalledWith({
      inventoryItemId: 'item-1',
      outletId: 'outlet-1',
    }, transaction);
    expect(dependencies.balances.update).toHaveBeenCalledWith(
      'balance-1',
      expect.objectContaining({ quantityOnHand: '6' }),
      transaction,
    );
    expect(dependencies.movements.create).toHaveBeenCalledWith(
      expect.objectContaining({ movementType: 'SALE_CONSUMPTION' }),
      transaction,
    );
    expect(dependencies.audit.record).not.toHaveBeenCalled();
    expect(dependencies.idempotency.linkResult).not.toHaveBeenCalled();
    expect(transaction.rollback).toHaveBeenCalledTimes(1);
    expect(transaction.commit).not.toHaveBeenCalled();
  });

  it('filters stock lists by low-stock and zero-stock flags', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.balances.list.mockResolvedValue({
      data: [
        { inventoryItem: { id: 'item-1', reorderLevel: '10' }, balance: { quantityAvailable: '5' } },
        { inventoryItem: { id: 'item-2', reorderLevel: '10' }, balance: { quantityAvailable: '12' } },
        { inventoryItem: { id: 'item-3', reorderLevel: '10' }, balance: { quantityAvailable: '0' } },
      ],
      pagination: { page: 1, pageSize: 20, total: 3, totalPages: 1 },
    });

    const lowStock = await useCases.listStock({ lowStock: true, page: 1, pageSize: 20 });
    expect(lowStock.data).toHaveLength(2);
    expect(lowStock.data[0]?.inventoryItem.id).toBe('item-1');

    const zeroStock = await useCases.listStock({ zeroStock: true, page: 1, pageSize: 20 });
    expect(zeroStock.data).toHaveLength(1);
    expect(zeroStock.data[0]?.inventoryItem.id).toBe('item-3');
  });
});