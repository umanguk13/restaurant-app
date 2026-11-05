import { createRequestHash } from '../../src/modules/kitchen/application/services';
import { createKitchenUseCases } from '../../src/modules/kitchen/application/use-cases';

function createTransactionMock() {
  return { commit: jest.fn(), rollback: jest.fn() } as never;
}

function createKot(overrides: Record<string, unknown> = {}) {
  return {
    id: 'kot-1',
    organizationId: 'org-1',
    workspaceId: 'workspace-1',
    restaurantId: 'restaurant-1',
    outletId: 'outlet-1',
    orderId: 'order-1',
    kitchenId: 'kitchen-1',
    kotNumber: 'KOT-1',
    status: 'QUEUED',
    priority: 'NORMAL',
    orderType: 'DINE_IN',
    source: 'POS',
    tableReference: null,
    customerName: null,
    notes: null,
    firedAt: null,
    startedAt: null,
    readyAt: null,
    completedAt: null,
    cancelledAt: null,
    voidReason: null,
    reprintCount: 0,
    items: [],
    statusHistory: [],
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function createHarness(overrides: Record<string, unknown> = {}) {
  const transaction = createTransactionMock();
  const dependencies = {
    sequelize: { transaction: jest.fn(async (handler: (tx: never) => Promise<unknown>) => handler(transaction)) },
    kitchens: { findById: jest.fn(), findByCode: jest.fn(), list: jest.fn(), create: jest.fn(), update: jest.fn() },
    stations: { findById: jest.fn(), findByCode: jest.fn(), list: jest.fn(), listByKitchen: jest.fn(), create: jest.fn(), update: jest.fn() },
    kots: { findById: jest.fn(), findByIdForUpdate: jest.fn(), findByKotNumber: jest.fn(), findByOrderKitchen: jest.fn(), list: jest.fn(), create: jest.fn(), update: jest.fn() },
    kotItems: { findById: jest.fn(), findByIdForUpdate: jest.fn(), listByKot: jest.fn(), listByKotIds: jest.fn(), createMany: jest.fn(), update: jest.fn() },
    kotStatusHistory: { create: jest.fn(), listByKot: jest.fn() },
    kotItemStatusHistory: { create: jest.fn(), listByKotItem: jest.fn() },
    counters: { allocateNextNumber: jest.fn() },
    idempotency: { findByKey: jest.fn().mockResolvedValue(null), create: jest.fn(), linkKot: jest.fn() },
    scopeLookup: { findWorkspaceById: jest.fn(), findRestaurantById: jest.fn(), findOutletById: jest.fn() },
    settings: { findRestaurantSettings: jest.fn(), findOutletSettings: jest.fn() },
    orders: { findById: jest.fn() },
    audit: { record: jest.fn().mockResolvedValue({ id: 'audit-1' }) },
    ...overrides,
  };

  const useCases = createKitchenUseCases(dependencies as never);
  return { dependencies, useCases, transaction };
}

describe('kitchen KOT command idempotency', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('replays a transitioned KOT without adding a second history entry', async () => {
    const { dependencies, useCases, transaction } = createHarness();
    const kot = createKot({ status: 'QUEUED' });
    (dependencies.kots.findByIdForUpdate as jest.Mock).mockResolvedValue(kot);
    (dependencies.idempotency.findByKey as jest.Mock).mockResolvedValue({
      id: 'idem-1',
      kotId: 'kot-1',
      requestHash: createRequestHash({ command: 'transitionKot', resourceId: 'kot-1', payload: { toStatus: 'READY', reason: 'speed up' } }),
    });
    (dependencies.kots.findById as jest.Mock).mockResolvedValue(kot);

    const result = await useCases.transitionKot({ kotId: 'kot-1', toStatus: 'READY', reason: 'speed up', idempotencyKey: 'idem-key-1' }, { authenticatedUserId: 'user-1', sessionId: 'session-1', requestId: 'request-1', ipAddress: '127.0.0.1', userAgent: 'jest' } as never);

    expect((result as any).id).toBe('kot-1');
    expect(dependencies.kots.findByIdForUpdate).toHaveBeenCalledWith('kot-1', transaction);
    expect(dependencies.kots.update).not.toHaveBeenCalled();
    expect(dependencies.kotStatusHistory.create).not.toHaveBeenCalled();
    expect(dependencies.audit.record).not.toHaveBeenCalled();
  });

  it('creates and links a first reprint command', async () => {
    const { dependencies, useCases } = createHarness();
    const kot = createKot({ status: 'READY', reprintCount: 0 });
    const requestHash = createRequestHash({ command: 'reprintKot', resourceId: 'kot-1', payload: {} });
    (dependencies.kots.findByIdForUpdate as jest.Mock).mockResolvedValue(kot);
    (dependencies.kots.update as jest.Mock).mockResolvedValue({ ...kot, reprintCount: 1, updatedAt: new Date('2024-01-01T00:01:00.000Z') });
    (dependencies.idempotency.create as jest.Mock).mockResolvedValue({ id: 'idem-1', kotId: null, requestHash });

    const result = await useCases.reprintKot('kot-1', { authenticatedUserId: 'user-1', sessionId: 'session-1', requestId: 'request-1', ipAddress: '127.0.0.1', userAgent: 'jest' } as never, 'idem-key-1');

    expect((result as any).reprintCount).toBe(1);
    expect(dependencies.idempotency.create).toHaveBeenCalledWith(expect.objectContaining({ outletId: 'outlet-1', idempotencyKey: 'idem-key-1', requestHash }), expect.anything());
    expect(dependencies.idempotency.linkKot).toHaveBeenCalledWith(expect.objectContaining({ outletId: 'outlet-1', idempotencyKey: 'idem-key-1', kotId: 'kot-1' }), expect.anything());
    expect(dependencies.audit.record).toHaveBeenCalledTimes(1);
  });

  it('rejects void retries that reuse the key for a different payload', async () => {
    const { dependencies, useCases } = createHarness();
    const kot = createKot({ status: 'READY' });
    (dependencies.kots.findByIdForUpdate as jest.Mock).mockResolvedValue(kot);
    (dependencies.idempotency.findByKey as jest.Mock).mockResolvedValue({
      id: 'idem-1',
      kotId: null,
      requestHash: createRequestHash({ command: 'voidKot', resourceId: 'kot-1', payload: { reason: 'wrong order' } }),
    });

    await expect(useCases.voidKot('kot-1', 'changed mind', { authenticatedUserId: 'user-1', sessionId: 'session-1', requestId: 'request-1', ipAddress: '127.0.0.1', userAgent: 'jest' } as never, 'idem-key-1')).rejects.toMatchObject({ code: 'RESOURCE_CONFLICT' });
    expect(dependencies.kots.update).not.toHaveBeenCalled();
    expect(dependencies.kotStatusHistory.create).not.toHaveBeenCalled();
    expect(dependencies.audit.record).not.toHaveBeenCalled();
  });
});