import { createPaymentUseCases } from '../../src/modules/payments/application/use-cases';
import { createRequestHash } from '../../src/modules/payments/application/services';
import { paymentCreateSchema } from '../../src/modules/payments/presentation/validators';

function createTransactionMock() { return { commit: jest.fn(), rollback: jest.fn() }; }

function createHarness(overrides: Record<string, any> = {}) {
  const transaction = createTransactionMock();
  const dependencies = {
    sequelize: { transaction: jest.fn(async (handler) => handler(transaction)) },
    orders: { findById: jest.fn() },
    payments: { findById: jest.fn(), findByNumber: jest.fn(), list: jest.fn(), listByOrder: jest.fn(), create: jest.fn(), update: jest.fn() },
    paymentStatusHistory: { create: jest.fn(), listByPayment: jest.fn() },
    paymentAllocations: { createMany: jest.fn(), listByPayment: jest.fn() },
    refunds: { findById: jest.fn(), findByNumber: jest.fn(), list: jest.fn(), listByPayment: jest.fn().mockResolvedValue([]), create: jest.fn(), update: jest.fn() },
    paymentCounters: { allocateNextNumber: jest.fn() },
    refundCounters: { allocateNextNumber: jest.fn() },
    idempotency: { findByKey: jest.fn(), create: jest.fn(), linkResult: jest.fn() },
    scopeLookup: { findRestaurantById: jest.fn(), findOutletById: jest.fn() },
    settings: { findRestaurantSettings: jest.fn(), findOutletSettings: jest.fn() },
    audit: { record: jest.fn().mockResolvedValue(undefined) },
    ...overrides,
  };

  return { dependencies, useCases: createPaymentUseCases(dependencies as any), transaction };
}

describe('payment use cases', () => {
  beforeEach(() => { jest.clearAllMocks(); });

  it('creates payments with backend-calculated totals and allocation records', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.scopeLookup.findRestaurantById.mockResolvedValue({ id: 'restaurant-1' });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({ id: 'outlet-1', restaurantId: 'restaurant-1' });
    dependencies.orders.findById.mockResolvedValue({ id: 'order-1', restaurantId: 'restaurant-1', outletId: 'outlet-1' });
    dependencies.settings.findRestaurantSettings.mockResolvedValue({ timezone: 'UTC', orderNumberConfiguration: { prefix: 'PAY-', startingNumber: 1, resetFrequency: 'NEVER' } });
    dependencies.settings.findOutletSettings.mockResolvedValue(null);
    dependencies.paymentCounters.allocateNextNumber.mockResolvedValue(1);
    let createdPayment: any;
    dependencies.payments.create.mockImplementation(async (input) => { createdPayment = { id: 'payment-1', ...input }; return createdPayment; });
    dependencies.payments.findById.mockImplementation(async () => createdPayment);
    dependencies.paymentAllocations.createMany.mockResolvedValue([{ id: 'allocation-1', paymentId: 'payment-1', orderId: 'order-1', allocatedAmount: '12.50', createdAt: new Date() }]);

    const payment = await useCases.createPayment({ organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', orderId: 'order-1', paymentMethod: 'CARD', currency: 'USD', amount: '10.00', tipAmount: '2.50' }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', sessionId: 'session-1', requestId: 'request-1', ipAddress: '127.0.0.1', userAgent: 'test' });

    expect(payment.paymentNumber).toBe('PAY-0001');
    expect(payment.totalAmount).toBe('12.5');
    expect(dependencies.payments.create).toHaveBeenCalledWith(expect.objectContaining({ amount: '10.00', tipAmount: '2.50', totalAmount: '12.5', receivedAmount: '12.5', changeAmount: '0.00', status: 'PENDING' }), expect.any(Object));
    expect(dependencies.paymentAllocations.createMany).toHaveBeenCalledWith([{ paymentId: 'payment-1', orderId: 'order-1', allocatedAmount: '12.5' }], expect.any(Object));
  });

  it('replays idempotent payment creation without duplicating numbers or audit writes', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.scopeLookup.findRestaurantById.mockResolvedValue({ id: 'restaurant-1' });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({ id: 'outlet-1', restaurantId: 'restaurant-1' });
    dependencies.orders.findById.mockResolvedValue({ id: 'order-1', restaurantId: 'restaurant-1', outletId: 'outlet-1' });
    dependencies.settings.findRestaurantSettings.mockResolvedValue({ timezone: 'UTC', orderNumberConfiguration: { prefix: 'PAY-', startingNumber: 1, resetFrequency: 'NEVER' } });
    dependencies.paymentCounters.allocateNextNumber.mockResolvedValue(1);
    let createCalls = 0;
    dependencies.payments.create.mockImplementation(async (input) => { createCalls += 1; return { id: 'payment-1', ...input }; });
    dependencies.payments.findById.mockResolvedValue({ id: 'payment-1', paymentNumber: 'PAY-0001', restaurantId: 'restaurant-1', outletId: 'outlet-1' });
    const input = { organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', orderId: 'order-1', paymentMethod: 'CARD' as const, currency: 'USD', amount: '10.00', idempotencyKey: 'same-key' };
    dependencies.idempotency.findByKey.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'idem-1', requestHash: createRequestHash({ commandNamespace: 'payment:create', payload: input }), responsePayload: { id: 'payment-1', paymentNumber: 'PAY-0001' } });
    dependencies.idempotency.create.mockResolvedValue({ id: 'idem-1', requestHash: 'x', responsePayload: null });

    const first = await useCases.createPayment(input, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', sessionId: 'session-1', requestId: 'request-1' });
    const replay = await useCases.createPayment(input, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', sessionId: 'session-1', requestId: 'request-1' });

    expect(first.paymentNumber).toBe('PAY-0001');
    expect(replay).toEqual({ id: 'payment-1', paymentNumber: 'PAY-0001' });
    expect(createCalls).toBe(1);
    expect(dependencies.paymentCounters.allocateNextNumber).toHaveBeenCalledTimes(1);
  });

  it('rejects illegal payment state transitions before writing history', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.payments.findById.mockResolvedValue({ id: 'payment-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', status: 'PENDING', amount: '10.00', tipAmount: '0.00', totalAmount: '10.00', receivedAmount: '10.00', changeAmount: '0.00', paymentMethod: 'CARD' });

    await expect(useCases.transitionPayment('payment-1', { toStatus: 'REFUNDED' as any }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', requestId: 'request-1' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(dependencies.paymentStatusHistory.create).not.toHaveBeenCalled();
  });

  it('supports multiple valid payment allocations without exceeding the payment total', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.payments.findById.mockResolvedValue({ id: 'payment-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', orderId: 'order-1', totalAmount: '10.00', status: 'PENDING' });
    dependencies.paymentAllocations.listByPayment.mockResolvedValue([]);
    dependencies.paymentAllocations.createMany.mockResolvedValue([
      { id: 'allocation-1', paymentId: 'payment-1', orderId: 'order-1', allocatedAmount: '4.00', createdAt: new Date() },
      { id: 'allocation-2', paymentId: 'payment-1', orderId: 'order-1', allocatedAmount: '6.00', createdAt: new Date() },
    ]);

    const created = await useCases.allocatePayment('payment-1', [{ orderId: 'order-1', allocatedAmount: '4.00' }, { orderId: 'order-1', allocatedAmount: '6.00' }], { authenticatedUserId: 'user-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', requestId: 'request-1' });

    expect(created).toHaveLength(2);
    expect(dependencies.paymentAllocations.createMany).toHaveBeenCalledWith([
      { paymentId: 'payment-1', orderId: 'order-1', allocatedAmount: '4.00' },
      { paymentId: 'payment-1', orderId: 'order-1', allocatedAmount: '6.00' },
    ], expect.any(Object));
  });

  it('rejects zero, negative, cross-order, and over-allocated payment allocations', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.payments.findById.mockResolvedValue({ id: 'payment-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', orderId: 'order-1', totalAmount: '10.00', status: 'PENDING' });
    dependencies.paymentAllocations.listByPayment.mockResolvedValue([]);

    await expect(useCases.allocatePayment('payment-1', [{ orderId: 'order-1', allocatedAmount: '0.00' }], { authenticatedUserId: 'user-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', requestId: 'request-1' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(useCases.allocatePayment('payment-1', [{ orderId: 'order-1', allocatedAmount: '-1.00' }], { authenticatedUserId: 'user-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', requestId: 'request-1' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(useCases.allocatePayment('payment-1', [{ orderId: 'order-2', allocatedAmount: '1.00' }], { authenticatedUserId: 'user-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', requestId: 'request-1' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    dependencies.paymentAllocations.listByPayment.mockResolvedValue([{ id: 'allocation-1', paymentId: 'payment-1', orderId: 'order-1', allocatedAmount: '9.50', createdAt: new Date() }]);
    await expect(useCases.allocatePayment('payment-1', [{ orderId: 'order-1', allocatedAmount: '1.00' }], { authenticatedUserId: 'user-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', requestId: 'request-1' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('rejects refunds that would exceed the captured amount', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.payments.findById.mockResolvedValue({ id: 'payment-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', orderId: 'order-1', status: 'CAPTURED', totalAmount: '12.00' });
    dependencies.refunds.listByPayment.mockResolvedValue([{ id: 'refund-1', status: 'PROCESSED', amount: '10.00' }]);
    dependencies.scopeLookup.findRestaurantById.mockResolvedValue({ id: 'restaurant-1' });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({ id: 'outlet-1', restaurantId: 'restaurant-1' });

    await expect(useCases.createRefund({ organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', paymentId: 'payment-1', orderId: 'order-1', amount: '3.50', reason: 'Damaged item' }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', sessionId: 'session-1', requestId: 'request-1', ipAddress: '127.0.0.1', userAgent: 'test' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('processes partial and full refunds with payment status progression', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.scopeLookup.findRestaurantById.mockResolvedValue({ id: 'restaurant-1' });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({ id: 'outlet-1', restaurantId: 'restaurant-1' });
    dependencies.payments.findById.mockResolvedValue({ id: 'payment-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', orderId: 'order-1', status: 'CAPTURED', totalAmount: '10.00', updatedByUserId: 'user-1' });
    dependencies.refundCounters.allocateNextNumber.mockResolvedValueOnce(1).mockResolvedValueOnce(2);
    dependencies.refunds.create.mockImplementation(async (input) => ({ id: input.refundNumber === 'REF-0001' ? 'refund-1' : 'refund-2', ...input }));
    const pendingRefund1 = { id: 'refund-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', paymentId: 'payment-1', orderId: 'order-1', refundNumber: 'REF-0001', status: 'PENDING', amount: '4.00', reason: 'Damaged item', reference: null, createdByUserId: 'user-1', processedAt: null, createdAt: new Date(), updatedAt: new Date() };
    const pendingRefund2 = { ...pendingRefund1, id: 'refund-2', refundNumber: 'REF-0002', amount: '6.00' };
    const lockOrder: string[] = [];
    dependencies.refunds.findById.mockImplementation(async (id, tx) => {
      if (tx) lockOrder.push('refund');
      return id === 'refund-1' ? pendingRefund1 : pendingRefund2;
    });
    dependencies.payments.findById.mockImplementation(async (_id, tx) => {
      if (tx) lockOrder.push('payment');
      return { id: 'payment-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', orderId: 'order-1', status: 'CAPTURED', totalAmount: '10.00', updatedByUserId: 'user-1' };
    });
    dependencies.refunds.update.mockImplementation(async (_id, input) => ({ id: _id, organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', paymentId: 'payment-1', orderId: 'order-1', refundNumber: _id === 'refund-1' ? 'REF-0001' : 'REF-0002', status: input.status ?? 'PROCESSED', amount: _id === 'refund-1' ? '4.00' : '6.00', reason: 'Damaged item', reference: null, createdByUserId: 'user-1', processedAt: input.processedAt ?? new Date(), createdAt: new Date(), updatedAt: new Date() }));
    dependencies.payments.update.mockImplementation(async (_id, input) => ({ id: _id, restaurantId: 'restaurant-1', outletId: 'outlet-1', orderId: 'order-1', status: input.status ?? 'PARTIALLY_REFUNDED', totalAmount: '10.00', updatedByUserId: 'user-1' }));
    dependencies.refunds.listByPayment
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'refund-1', status: 'PROCESSED', amount: '4.00' }])
      .mockResolvedValueOnce([{ id: 'refund-1', status: 'PROCESSED', amount: '4.00' }]);

    const createdFirst = await useCases.createRefund({ organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', paymentId: 'payment-1', orderId: 'order-1', amount: '4.00', reason: 'Damaged item' }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', requestId: 'request-1' });
    lockOrder.length = 0;
    await useCases.processRefund(createdFirst.id, {}, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', requestId: 'request-1' });
    expect(lockOrder).toEqual(['payment', 'refund']);

    const createdSecond = await useCases.createRefund({ organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', paymentId: 'payment-1', orderId: 'order-1', amount: '6.00', reason: 'Damaged item' }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', requestId: 'request-1' });
    lockOrder.length = 0;
    await useCases.processRefund(createdSecond.id, {}, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', requestId: 'request-1' });

    expect(dependencies.payments.update).toHaveBeenCalledWith('payment-1', expect.objectContaining({ status: 'REFUNDED' }), expect.any(Object));
    expect(lockOrder).toEqual(['payment', 'refund']);
  });

  it('rejects refunds against non-captured payments', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.scopeLookup.findRestaurantById.mockResolvedValue({ id: 'restaurant-1' });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({ id: 'outlet-1', restaurantId: 'restaurant-1' });
    dependencies.refunds.list.mockResolvedValue({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 1 } });

    for (const status of ['PENDING', 'AUTHORIZED', 'FAILED', 'CANCELLED'] as const) {
      dependencies.payments.findById.mockResolvedValue({ id: 'payment-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', orderId: 'order-1', status, totalAmount: '10.00' });
      await expect(useCases.createRefund({ organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', paymentId: 'payment-1', orderId: 'order-1', amount: '1.00', reason: 'Damaged item' }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', requestId: 'request-1' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    }
  });

  it('rejects cross-tenant payment and refund references', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.scopeLookup.findRestaurantById.mockResolvedValue({ id: 'restaurant-1' });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({ id: 'outlet-1', restaurantId: 'restaurant-1' });
    dependencies.orders.findById.mockResolvedValueOnce({ id: 'order-1', restaurantId: 'restaurant-2', outletId: 'outlet-1' });
    await expect(useCases.createPayment({ organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', orderId: 'order-1', paymentMethod: 'CARD', currency: 'USD', amount: '1.00' }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', requestId: 'request-1' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    dependencies.orders.findById.mockResolvedValue({ id: 'order-1', restaurantId: 'restaurant-1', outletId: 'outlet-1' });
    dependencies.payments.findById.mockResolvedValue({ id: 'payment-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', orderId: 'order-1', status: 'CAPTURED', totalAmount: '10.00' });
    dependencies.refunds.list.mockResolvedValue({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 1 } });
    await expect(useCases.createRefund({ organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-2' as any, paymentId: 'payment-1', orderId: 'order-1', amount: '1.00', reason: 'Damaged item' }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', requestId: 'request-1' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('rejects sensitive card fields at the validator boundary', () => {
    const result = paymentCreateSchema.validate({ organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', orderId: 'order-1', paymentMethod: 'CARD', currency: 'USD', amount: '10.00', cardNumber: '4111111111111111', cvv: '123' });
    expect(result.error).toBeDefined();
  });

  it('keeps idempotency namespaces isolated across command types', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.scopeLookup.findRestaurantById.mockResolvedValue({ id: 'restaurant-1' });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({ id: 'outlet-1', restaurantId: 'restaurant-1' });
    dependencies.orders.findById.mockResolvedValue({ id: 'order-1', restaurantId: 'restaurant-1', outletId: 'outlet-1' });
    dependencies.settings.findRestaurantSettings.mockResolvedValue({ timezone: 'UTC', orderNumberConfiguration: { prefix: 'PAY-', startingNumber: 1, resetFrequency: 'NEVER' } });
    dependencies.paymentCounters.allocateNextNumber.mockResolvedValue(1);
    dependencies.payments.create.mockImplementation(async (input) => ({ id: 'payment-1', ...input }));
    dependencies.payments.findById.mockResolvedValue({ id: 'payment-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', orderId: 'order-1', status: 'AUTHORIZED', totalAmount: '10.00', paymentMethod: 'CARD', amount: '10.00', tipAmount: '0.00', receivedAmount: '10.00', changeAmount: '0.00' });
    dependencies.payments.update.mockResolvedValue({ id: 'payment-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', orderId: 'order-1', status: 'CAPTURED', totalAmount: '10.00', paymentMethod: 'CARD', amount: '10.00', tipAmount: '0.00', receivedAmount: '10.00', changeAmount: '0.00', updatedByUserId: 'user-1' });
    dependencies.idempotency.findByKey.mockResolvedValue(null);

    await useCases.createPayment({ organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', orderId: 'order-1', paymentMethod: 'CARD', currency: 'USD', amount: '10.00', idempotencyKey: 'shared-key' }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', requestId: 'request-1' });
    await useCases.capturePayment('payment-1', { idempotencyKey: 'shared-key' }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', requestId: 'request-1' });

    expect(dependencies.idempotency.findByKey).toHaveBeenNthCalledWith(1, expect.objectContaining({ idempotencyKey: 'payment:create:shared-key' }), expect.any(Object));
    expect(dependencies.idempotency.findByKey).toHaveBeenNthCalledWith(2, expect.objectContaining({ idempotencyKey: 'payment:capture:shared-key' }), expect.any(Object));
  });
});