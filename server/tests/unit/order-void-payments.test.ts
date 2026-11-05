import { createOrderVoidPaymentIntegration } from '../../src/modules/payments/application/order-void-integration';

describe('order void payment integration', () => {
  function harness(refunds: any[] = [], authorizeRefundCreation = jest.fn().mockResolvedValue(undefined)) {
    const transaction = { LOCK: { UPDATE: 'UPDATE' } } as any;
    const payment = {
      id: 'payment-1',
      organizationId: 'org-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      orderId: 'order-1',
      paymentNumber: 'PAY-0001',
      status: 'CAPTURED',
      paymentMethod: 'CARD',
      currency: 'USD',
      amount: '10.00',
      tipAmount: '0.00',
      totalAmount: '10.00',
      receivedAmount: '10.00',
      changeAmount: '0.00',
      createdByUserId: 'user-1',
      updatedByUserId: 'user-1',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const storedRefunds = [...refunds];
    const dependencies = {
      payments: {
        listByOrder: jest.fn().mockResolvedValue([payment]),
      },
      refunds: {
        listByPayment: jest.fn().mockImplementation(async () => [...storedRefunds]),
        create: jest.fn().mockImplementation(async (input) => {
          const created = { id: `refund-${storedRefunds.length + 1}`, createdAt: new Date(), updatedAt: new Date(), ...input };
          storedRefunds.push(created);
          return created;
        }),
      },
      refundCounters: { allocateNextNumber: jest.fn().mockResolvedValue(1) },
      settings: {
        findOutletSettings: jest.fn().mockResolvedValue(null),
        findRestaurantSettings: jest.fn().mockResolvedValue(null),
      },
      audit: { record: jest.fn().mockResolvedValue(undefined) },
    } as any;
    return {
      integration: createOrderVoidPaymentIntegration(dependencies, { authorizeRefundCreation }),
      dependencies,
      authorizeRefundCreation,
      transaction,
      order: {
        id: 'order-1',
        organizationId: 'org-1',
        workspaceId: 'workspace-1',
        restaurantId: 'restaurant-1',
        outletId: 'outlet-1',
      } as any,
    };
  }

  it('creates a pending manual refund for only the unreserved captured amount', async () => {
    const { integration, dependencies, transaction, order } = harness([
      { id: 'refund-1', status: 'PROCESSED', amount: '3.00' },
      { id: 'refund-2', status: 'CANCELLED', amount: '2.00' },
    ]);

    const result = await integration.preparePendingRefunds(
      order,
      'Incorrect order',
      { authenticatedUserId: 'user-1', requestId: 'request-1' },
      transaction,
    );

    expect(dependencies.refunds.create).toHaveBeenCalledWith(expect.objectContaining({
      amount: '7',
      status: 'PENDING',
      reason: 'Order void: Incorrect order',
    }), transaction);
    expect(result.mode).toBe('MANUAL');
    expect(result.totals.pendingRefundAmount).toBe('7');
    expect(result.totals.processedRefundAmount).toBe('3');
    expect(result.totals.refundableAmount).toBe('0');
  });

  it('does not create another refund when a pending refund already reserves the full amount', async () => {
    const { integration, dependencies, transaction, order, authorizeRefundCreation } = harness([
      { id: 'refund-1', status: 'PENDING', amount: '10.00' },
    ]);

    const result = await integration.preparePendingRefunds(
      order,
      null,
      { authenticatedUserId: 'user-1' },
      transaction,
    );

    expect(dependencies.refunds.create).not.toHaveBeenCalled();
    expect(authorizeRefundCreation).not.toHaveBeenCalled();
    expect(result.totals.pendingRefundAmount).toBe('10');
    expect(result.totals.refundableAmount).toBe('0');
  });

  it('checks refund creation authorization before writing a pending refund', async () => {
    const denied = jest.fn().mockRejectedValue(new Error('forbidden'));
    const { integration, dependencies, transaction, order } = harness([], denied);

    await expect(integration.preparePendingRefunds(
      order,
      null,
      { authenticatedUserId: 'user-1' },
      transaction,
    )).rejects.toThrow('forbidden');

    expect(denied).toHaveBeenCalledWith(order, expect.objectContaining({ authenticatedUserId: 'user-1' }));
    expect(dependencies.refunds.create).not.toHaveBeenCalled();
  });
});
