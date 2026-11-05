import { createProcurementUseCases } from '../../src/modules/procurement/application/use-cases';
import { createRequestHash } from '../../src/modules/procurement/application/services';

function createTransactionMock() {
  return { commit: jest.fn(), rollback: jest.fn() };
}

function createHarness(overrides: Record<string, any> = {}) {
  const transaction = createTransactionMock();
  const dependencies = {
    sequelize: { transaction: jest.fn(async (handler) => handler(transaction)) },
    suppliers: { findById: jest.fn(), findByCode: jest.fn(), list: jest.fn(), create: jest.fn(), update: jest.fn() },
    purchaseOrders: { findById: jest.fn(), findByNumber: jest.fn(), list: jest.fn(), create: jest.fn(), update: jest.fn() },
    purchaseOrderItems: { listByPurchaseOrder: jest.fn(), replaceForPurchaseOrder: jest.fn(), createMany: jest.fn(), updateReceivedQuantity: jest.fn(), findById: jest.fn() },
    goodsReceipts: { findById: jest.fn(), findByNumber: jest.fn(), list: jest.fn(), create: jest.fn(), update: jest.fn() },
    goodsReceiptItems: { listByGoodsReceipt: jest.fn(), createMany: jest.fn() },
    purchaseOrderCounters: { allocateNextNumber: jest.fn() },
    goodsReceiptCounters: { allocateNextNumber: jest.fn() },
    idempotency: { findByKey: jest.fn(), create: jest.fn(), linkResult: jest.fn() },
    scopeLookup: { findRestaurantById: jest.fn(), findOutletById: jest.fn() },
    settings: { findRestaurantSettings: jest.fn(), findOutletSettings: jest.fn() },
    inventory: { findInventoryItemById: jest.fn(), findInventoryUnitById: jest.fn() },
    stockBalances: { findByItemAndOutlet: jest.fn(), create: jest.fn(), update: jest.fn() },
    stockMovements: { create: jest.fn() },
    audit: { record: jest.fn().mockResolvedValue(undefined) },
    ...overrides,
  };

  return { dependencies, useCases: createProcurementUseCases(dependencies as any), transaction };
}

describe('procurement use cases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('creates purchase orders with backend-calculated totals and snapshots', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.scopeLookup.findRestaurantById.mockResolvedValue({ id: 'restaurant-1' });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({ id: 'outlet-1', restaurantId: 'restaurant-1' });
    dependencies.suppliers.findById.mockResolvedValue({ id: 'supplier-1', restaurantId: 'restaurant-1', status: 'ACTIVE' });
    dependencies.suppliers.findByCode.mockResolvedValue(null);
    dependencies.inventory.findInventoryItemById.mockResolvedValue({ id: 'item-1', restaurantId: 'restaurant-1', name: 'Rice', sku: 'RICE-1', unitId: 'unit-1' });
    dependencies.inventory.findInventoryUnitById.mockResolvedValue({ id: 'unit-1', restaurantId: 'restaurant-1' });
    dependencies.purchaseOrderCounters.allocateNextNumber.mockResolvedValue(1);
    dependencies.purchaseOrders.create.mockImplementation(async (input) => ({ id: 'po-1', ...input }));
    dependencies.purchaseOrderItems.createMany.mockImplementation(async (items: any[]) => items.map((item: any, index: number) => ({ id: `item-${index + 1}`, createdAt: new Date(), updatedAt: new Date(), ...item })));

    const result = await useCases.createPurchaseOrder({
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      supplierId: 'supplier-1',
      orderDate: '2026-01-15',
      currencyCode: 'USD',
      shippingAmount: '0.4',
      items: [
        { inventoryItemId: 'item-1', unitId: 'unit-1', orderedQuantity: '1.5', unitCost: '2.2', discountAmount: '0.1', taxAmount: '0.3', notes: null },
      ],
    }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', sessionId: 'session-1', requestId: 'request-1', ipAddress: '127.0.0.1', userAgent: 'test' });

    expect(dependencies.purchaseOrders.create).toHaveBeenCalledWith(expect.objectContaining({ poNumber: 'PO-000001', subtotal: '3.3', discountAmount: '0.1', taxAmount: '0.3', shippingAmount: '0.4', totalAmount: '3.9', status: 'DRAFT', createdByUserId: 'user-1' }), expect.any(Object));
    expect(result.items[0]).toMatchObject({ descriptionSnapshot: 'Rice', skuSnapshot: 'RICE-1', orderedQuantity: '1.5', unitCost: '2.2' });
  });

  it('rejects inactive suppliers when creating purchase orders', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.scopeLookup.findRestaurantById.mockResolvedValue({ id: 'restaurant-1' });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({ id: 'outlet-1', restaurantId: 'restaurant-1' });
    dependencies.suppliers.findById.mockResolvedValue({ id: 'supplier-1', restaurantId: 'restaurant-1', status: 'INACTIVE' });

    await expect(useCases.createPurchaseOrder({
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      supplierId: 'supplier-1',
      orderDate: '2026-01-15',
      currencyCode: 'USD',
      items: [{ inventoryItemId: 'item-1', unitId: 'unit-1', orderedQuantity: '1', unitCost: '1' }],
    }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', sessionId: 'session-1', requestId: 'request-1', ipAddress: '127.0.0.1', userAgent: 'test' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('enforces the purchase order state machine and idempotent replay', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.purchaseOrders.findById.mockResolvedValue({ id: 'po-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', status: 'DRAFT' });
    dependencies.purchaseOrders.update.mockImplementation(async (_id, input) => ({ id: 'po-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', status: input.status ?? 'SUBMITTED', approvedByUserId: input.approvedByUserId ?? null, approvedAt: input.approvedAt ?? null }));

    await expect(useCases.approvePurchaseOrder('po-1', { idempotencyKey: 'key-1' }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', sessionId: 'session-1', requestId: 'request-1', ipAddress: '127.0.0.1', userAgent: 'test' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    const submitted = await useCases.submitPurchaseOrder('po-1', { idempotencyKey: 'key-1' }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', sessionId: 'session-1', requestId: 'request-1', ipAddress: '127.0.0.1', userAgent: 'test' });
    expect(submitted.status).toBe('SUBMITTED');

    dependencies.purchaseOrders.findById.mockResolvedValue({ id: 'po-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', status: 'SUBMITTED' });
    const approved = await useCases.approvePurchaseOrder('po-1', { idempotencyKey: 'key-2' }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', sessionId: 'session-1', requestId: 'request-1', ipAddress: '127.0.0.1', userAgent: 'test' });
    expect(approved.status).toBe('APPROVED');
    expect(approved.approvedByUserId).toBe('user-1');

    dependencies.idempotency.findByKey.mockResolvedValue({ id: 'idem-1', requestHash: createRequestHash({ id: 'po-1' }), responsePayload: { id: 'po-1', status: 'SUBMITTED' } });
    const replay = await useCases.submitPurchaseOrder('po-1', { idempotencyKey: 'key-1' }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', sessionId: 'session-1', requestId: 'request-1', ipAddress: '127.0.0.1', userAgent: 'test' });
    expect(replay).toEqual({ id: 'po-1', status: 'SUBMITTED' });
    expect(dependencies.purchaseOrders.update).toHaveBeenCalled();
  });

  it('rejects idempotency key reuse with a different payload', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.purchaseOrders.findById.mockResolvedValue({ id: 'po-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', status: 'DRAFT' });
    dependencies.idempotency.findByKey.mockResolvedValue({ id: 'idem-1', requestHash: 'different', responsePayload: null });

    await expect(useCases.submitPurchaseOrder('po-1', { idempotencyKey: 'key-1' }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', sessionId: 'session-1', requestId: 'request-1', ipAddress: '127.0.0.1', userAgent: 'test' })).rejects.toMatchObject({ code: 'RESOURCE_CONFLICT' });
  });

  it('reconciles goods receipts and advances purchase order status', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.scopeLookup.findRestaurantById.mockResolvedValue({ id: 'restaurant-1' });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({ id: 'outlet-1', restaurantId: 'restaurant-1' });
    dependencies.purchaseOrders.findById.mockResolvedValue({ id: 'po-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', supplierId: 'supplier-1', status: 'APPROVED', shippingAmount: '0', currencyCode: 'USD' });
    let currentReceivedQuantity = '6';
    dependencies.purchaseOrderItems.listByPurchaseOrder.mockImplementation(async () => [{ id: 'po-item-1', purchaseOrderId: 'po-1', inventoryItemId: 'item-1', descriptionSnapshot: 'Rice', skuSnapshot: null, unitId: 'unit-1', orderedQuantity: '10', receivedQuantity: currentReceivedQuantity, unitCost: '2', discountAmount: '0', taxAmount: '0', totalAmount: '20', notes: null, createdAt: new Date(), updatedAt: new Date() }]);
    dependencies.goodsReceiptCounters.allocateNextNumber.mockResolvedValue(1);
    dependencies.goodsReceipts.create.mockImplementation(async (input) => ({ id: 'gr-1', ...input }));
    dependencies.goodsReceiptItems.createMany.mockImplementation(async (items: any[]) => items.map((item: any, index: number) => ({ id: `gr-item-${index + 1}`, createdAt: new Date(), updatedAt: new Date(), ...item })));
    dependencies.goodsReceipts.findById.mockResolvedValue({ id: 'gr-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', purchaseOrderId: 'po-1', receiptNumber: 'GRN-000001', status: 'DRAFT', receivedAt: new Date(), receivedByUserId: 'user-1', notes: null, createdAt: new Date(), updatedAt: new Date() });
    dependencies.goodsReceiptItems.listByGoodsReceipt.mockResolvedValue([{ id: 'gr-item-1', goodsReceiptId: 'gr-1', purchaseOrderItemId: 'po-item-1', inventoryItemId: 'item-1', orderedQuantitySnapshot: '10', receivedQuantity: '4', acceptedQuantity: '4', rejectedQuantity: '0', unitCost: '2', batchNumber: null, lotNumber: null, expiryDate: null, rejectionReason: null, notes: null, createdAt: new Date(), updatedAt: new Date() }]);
    dependencies.goodsReceipts.update.mockResolvedValue({ id: 'gr-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', purchaseOrderId: 'po-1', receiptNumber: 'GRN-000001', status: 'POSTED', receivedAt: new Date(), receivedByUserId: 'user-1', notes: null, createdAt: new Date(), updatedAt: new Date() });
    dependencies.purchaseOrderItems.updateReceivedQuantity.mockImplementation(async (_id, receivedQuantity) => { currentReceivedQuantity = receivedQuantity; return { id: 'po-item-1', receivedQuantity }; });
    dependencies.purchaseOrders.update.mockResolvedValue({ id: 'po-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', status: 'RECEIVED' });
    dependencies.inventory.findInventoryItemById.mockResolvedValue({ id: 'item-1', restaurantId: 'restaurant-1', outletId: null, status: 'ACTIVE' });
    dependencies.stockBalances.findByItemAndOutlet.mockResolvedValue({ id: 'balance-1', inventoryItemId: 'item-1', outletId: 'outlet-1', quantityOnHand: '3', quantityReserved: '1', quantityAvailable: '2', averageCost: '1', version: 4 });
    dependencies.stockBalances.update.mockImplementation(async (id, input) => ({ id, inventoryItemId: 'item-1', outletId: 'outlet-1', ...input }));
    dependencies.stockMovements.create.mockImplementation(async (input) => ({ id: 'movement-1', ...input }));

    const result = await useCases.createGoodsReceipt({
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      purchaseOrderId: 'po-1',
      receivedAt: '2026-01-15T10:00:00.000Z',
      items: [{ purchaseOrderItemId: 'po-item-1', inventoryItemId: 'item-1', receivedQuantity: '4', acceptedQuantity: '4', rejectedQuantity: '0', unitCost: '2', notes: null }],
    }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', sessionId: 'session-1', requestId: 'request-1', ipAddress: '127.0.0.1', userAgent: 'test' });

    expect(result.receiptNumber).toBe('GRN-000001');

    await useCases.postGoodsReceipt('gr-1', { idempotencyKey: 'key-1' }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', sessionId: 'session-1', requestId: 'request-1', ipAddress: '127.0.0.1', userAgent: 'test' });
    expect(dependencies.purchaseOrderItems.updateReceivedQuantity).toHaveBeenCalledWith('po-item-1', '10', expect.any(Object));
    expect(dependencies.purchaseOrders.update).toHaveBeenCalledWith('po-1', { status: 'RECEIVED' }, expect.any(Object));
    expect(dependencies.stockBalances.update).toHaveBeenCalledWith('balance-1', expect.objectContaining({ quantityOnHand: '7', quantityAvailable: '6', averageCost: '1.571428', version: 5 }), expect.any(Object));
    expect(dependencies.stockMovements.create).toHaveBeenCalledWith(expect.objectContaining({ movementType: 'PURCHASE_RECEIPT', quantity: '4', balanceBefore: '3', balanceAfter: '7', referenceType: 'GOODS_RECEIPT', referenceId: 'gr-1' }), expect.any(Object));
  });

  it('rejects over-receipt quantities', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.scopeLookup.findRestaurantById.mockResolvedValue({ id: 'restaurant-1' });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({ id: 'outlet-1', restaurantId: 'restaurant-1' });
    dependencies.purchaseOrders.findById.mockResolvedValue({ id: 'po-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', supplierId: 'supplier-1', status: 'APPROVED', shippingAmount: '0', currencyCode: 'USD' });
    dependencies.purchaseOrderItems.listByPurchaseOrder.mockResolvedValue([{ id: 'po-item-1', purchaseOrderId: 'po-1', inventoryItemId: 'item-1', descriptionSnapshot: 'Rice', skuSnapshot: null, unitId: 'unit-1', orderedQuantity: '10', receivedQuantity: '8', unitCost: '2', discountAmount: '0', taxAmount: '0', totalAmount: '20', notes: null, createdAt: new Date(), updatedAt: new Date() }]);

    await expect(useCases.createGoodsReceipt({
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      purchaseOrderId: 'po-1',
      receivedAt: '2026-01-15T10:00:00.000Z',
      items: [{ purchaseOrderItemId: 'po-item-1', inventoryItemId: 'item-1', receivedQuantity: '3', acceptedQuantity: '3', rejectedQuantity: '0', unitCost: '2' }],
    }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', sessionId: 'session-1', requestId: 'request-1', ipAddress: '127.0.0.1', userAgent: 'test' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('rejects duplicate purchase-order items in one goods receipt', async () => {
    const { dependencies, useCases } = createHarness();
    dependencies.scopeLookup.findRestaurantById.mockResolvedValue({ id: 'restaurant-1' });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({ id: 'outlet-1', restaurantId: 'restaurant-1' });
    dependencies.purchaseOrders.findById.mockResolvedValue({ id: 'po-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', status: 'APPROVED' });
    dependencies.purchaseOrderItems.listByPurchaseOrder.mockResolvedValue([{ id: 'po-item-1', inventoryItemId: 'item-1', orderedQuantity: '10', receivedQuantity: '0' }]);

    await expect(useCases.createGoodsReceipt({
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      purchaseOrderId: 'po-1',
      receivedAt: '2026-01-15T10:00:00.000Z',
      items: [
        { purchaseOrderItemId: 'po-item-1', inventoryItemId: 'item-1', receivedQuantity: '6', acceptedQuantity: '6', rejectedQuantity: '0', unitCost: '2' },
        { purchaseOrderItemId: 'po-item-1', inventoryItemId: 'item-1', receivedQuantity: '6', acceptedQuantity: '6', rejectedQuantity: '0', unitCost: '2' },
      ],
    }, { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', sessionId: 'session-1', requestId: 'request-1', ipAddress: '127.0.0.1', userAgent: 'test' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR', message: 'A purchase order item can only appear once in a goods receipt.' });
  });

  it('reverses posted receipt stock before cancellation', async () => {
    const { dependencies, useCases } = createHarness();
    const actor = { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', sessionId: 'session-1', requestId: 'request-1', ipAddress: '127.0.0.1', userAgent: 'test' };
    dependencies.goodsReceipts.findById.mockResolvedValue({ id: 'gr-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', purchaseOrderId: 'po-1', status: 'POSTED', notes: null });
    dependencies.goodsReceiptItems.listByGoodsReceipt.mockResolvedValue([{ id: 'gr-item-1', purchaseOrderItemId: 'po-item-1', inventoryItemId: 'item-1', acceptedQuantity: '2', unitCost: '3', batchNumber: null, lotNumber: null, expiryDate: null, notes: null }]);
    dependencies.purchaseOrders.findById.mockResolvedValue({ id: 'po-1', restaurantId: 'restaurant-1', outletId: 'outlet-1' });
    dependencies.purchaseOrderItems.listByPurchaseOrder.mockResolvedValue([{ id: 'po-item-1', receivedQuantity: '2', orderedQuantity: '5' }]);
    dependencies.stockBalances.findByItemAndOutlet.mockResolvedValue({ id: 'balance-1', inventoryItemId: 'item-1', outletId: 'outlet-1', quantityOnHand: '3', quantityReserved: '1', quantityAvailable: '2', averageCost: '3', version: 2 });
    dependencies.stockBalances.update.mockImplementation(async (id, input) => ({ id, inventoryItemId: 'item-1', outletId: 'outlet-1', ...input }));
    dependencies.stockMovements.create.mockImplementation(async (input) => ({ id: 'movement-1', ...input }));
    dependencies.purchaseOrderItems.updateReceivedQuantity.mockResolvedValue({ id: 'po-item-1', receivedQuantity: '0' });
    dependencies.purchaseOrders.update.mockResolvedValue({ id: 'po-1', status: 'APPROVED' });
    dependencies.goodsReceipts.update.mockResolvedValue({ id: 'gr-1', status: 'CANCELLED' });

    await useCases.cancelGoodsReceipt('gr-1', { idempotencyKey: 'cancel-key' }, actor);

    expect(dependencies.stockBalances.update).toHaveBeenCalledWith('balance-1', expect.objectContaining({ quantityOnHand: '1', quantityAvailable: '0', version: 3 }), expect.any(Object));
    expect(dependencies.stockMovements.create).toHaveBeenCalledWith(expect.objectContaining({ movementType: 'ADJUSTMENT_OUT', quantity: '2', balanceBefore: '3', balanceAfter: '1', referenceType: 'GOODS_RECEIPT_CANCELLATION', referenceId: 'gr-1' }), expect.any(Object));
    expect(dependencies.purchaseOrderItems.updateReceivedQuantity).toHaveBeenCalledWith('po-item-1', '0', expect.any(Object));
  });

  it('reverses a cancelled receipt at its original value and recalculates the remaining average cost', async () => {
    const { dependencies, useCases } = createHarness();
    const actor = { authenticatedUserId: 'user-1', organizationId: 'org-1', workspaceId: 'ws-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', sessionId: 'session-1', requestId: 'request-1', ipAddress: '127.0.0.1', userAgent: 'test' };
    dependencies.goodsReceipts.findById.mockResolvedValue({ id: 'gr-1', restaurantId: 'restaurant-1', outletId: 'outlet-1', purchaseOrderId: 'po-1', status: 'POSTED', notes: null });
    dependencies.goodsReceiptItems.listByGoodsReceipt.mockResolvedValue([{ id: 'gr-item-1', purchaseOrderItemId: 'po-item-1', inventoryItemId: 'item-1', acceptedQuantity: '5', unitCost: '2', batchNumber: null, lotNumber: null, expiryDate: null, notes: null }]);
    dependencies.purchaseOrders.findById.mockResolvedValue({ id: 'po-1', restaurantId: 'restaurant-1', outletId: 'outlet-1' });
    dependencies.purchaseOrderItems.listByPurchaseOrder.mockResolvedValue([{ id: 'po-item-1', receivedQuantity: '5', orderedQuantity: '5' }]);
    dependencies.stockBalances.findByItemAndOutlet.mockResolvedValue({ id: 'balance-1', inventoryItemId: 'item-1', outletId: 'outlet-1', quantityOnHand: '20', quantityReserved: '0', quantityAvailable: '20', averageCost: '5', version: 2 });
    dependencies.stockBalances.update.mockImplementation(async (id, input) => ({ id, inventoryItemId: 'item-1', outletId: 'outlet-1', ...input }));
    dependencies.stockMovements.create.mockImplementation(async (input) => ({ id: 'movement-1', ...input }));
    dependencies.purchaseOrderItems.updateReceivedQuantity.mockResolvedValue({ id: 'po-item-1', receivedQuantity: '0' });
    dependencies.purchaseOrders.update.mockResolvedValue({ id: 'po-1', status: 'APPROVED' });
    dependencies.goodsReceipts.update.mockResolvedValue({ id: 'gr-1', status: 'CANCELLED' });

    await useCases.cancelGoodsReceipt('gr-1', { idempotencyKey: 'cancel-key' }, actor);

    expect(dependencies.stockBalances.update).toHaveBeenCalledWith('balance-1', expect.objectContaining({
      quantityOnHand: '15',
      quantityAvailable: '15',
      averageCost: '6',
      version: 3,
    }), expect.any(Object));
    expect(dependencies.stockMovements.create).toHaveBeenCalledWith(expect.objectContaining({
      movementType: 'ADJUSTMENT_OUT',
      quantity: '5',
      unitCost: '2',
      totalCost: '10',
      balanceBefore: '20',
      balanceAfter: '15',
      referenceType: 'GOODS_RECEIPT_CANCELLATION',
      referenceId: 'gr-1',
      actorUserId: 'user-1',
    }), expect.any(Object));
  });

  it.each([
    ['under-accounted', '5', '3', '1'],
    ['over-accounted', '5', '4', '2'],
  ])('rejects %s goods receipt quantities', async (_caseName, receivedQuantity, acceptedQuantity, rejectedQuantity) => {
    const { dependencies, useCases } = createHarness();
    dependencies.scopeLookup.findRestaurantById.mockResolvedValue({ id: 'restaurant-1' });
    dependencies.scopeLookup.findOutletById.mockResolvedValue({
      id: 'outlet-1',
      restaurantId: 'restaurant-1',
    });
    dependencies.purchaseOrders.findById.mockResolvedValue({
      id: 'po-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      supplierId: 'supplier-1',
      status: 'APPROVED',
    });
    dependencies.purchaseOrderItems.listByPurchaseOrder.mockResolvedValue([{
      id: 'po-item-1',
      purchaseOrderId: 'po-1',
      inventoryItemId: 'item-1',
      orderedQuantity: '10',
      receivedQuantity: '0',
    }]);

    await expect(useCases.createGoodsReceipt({
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      purchaseOrderId: 'po-1',
      receivedAt: '2026-01-15T10:00:00.000Z',
      items: [{
        purchaseOrderItemId: 'po-item-1',
        inventoryItemId: 'item-1',
        receivedQuantity,
        acceptedQuantity,
        rejectedQuantity,
        unitCost: '2',
      }],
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
    })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    expect(dependencies.goodsReceipts.create).not.toHaveBeenCalled();
    expect(dependencies.goodsReceiptItems.createMany).not.toHaveBeenCalled();
    expect(dependencies.purchaseOrderItems.updateReceivedQuantity).not.toHaveBeenCalled();
    expect(dependencies.stockMovements.create).not.toHaveBeenCalled();
    expect(dependencies.audit.record).not.toHaveBeenCalled();
  });
});