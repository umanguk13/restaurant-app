import { createOrdersUseCases } from '../../src/modules/orders/application/use-cases';
import { createRequestHash } from '../../src/modules/orders/application/services';
import { CreateOrderInput, Order } from '../../src/modules/orders/domain/entities';
import { OrderCatalogRepository, OrderDiscountRepository, OrderIdempotencyRepository, OrderItemModifierRepository, OrderItemRepository, OrderNumberCounterRepository, OrderPaymentRepository, OrderRepository, OrderScopeLookupRepository, OrderSettingsRepository, OrderStatusHistoryRepository, OrderTaxRepository } from '../../src/modules/orders/domain/repositories';
import { OrderModel } from '../../src/modules/orders/infrastructure/models';

type HarnessDependencies = {
  sequelize: { transaction: (handler: (tx: any) => Promise<unknown>) => Promise<unknown> };
  orders: jest.Mocked<OrderRepository>;
  items: jest.Mocked<OrderItemRepository>;
  itemModifiers: jest.Mocked<OrderItemModifierRepository>;
  discounts: jest.Mocked<OrderDiscountRepository>;
  taxes: jest.Mocked<OrderTaxRepository>;
  payments: jest.Mocked<OrderPaymentRepository>;
  history: jest.Mocked<OrderStatusHistoryRepository>;
  counters: jest.Mocked<OrderNumberCounterRepository>;
  idempotency: jest.Mocked<OrderIdempotencyRepository>;
  catalog: jest.Mocked<OrderCatalogRepository>;
  scopeLookup: jest.Mocked<OrderScopeLookupRepository>;
  settings: jest.Mocked<OrderSettingsRepository>;
  audit: { record: jest.Mock };
  consumeCompletedOrder?: jest.Mock;
  reverseCompletedOrderConsumption?: jest.Mock;
  transaction: any;
};

function createTransactionMock() {
  return { LOCK: { UPDATE: 'UPDATE' }, commit: jest.fn(), rollback: jest.fn() } as any;
}

function createOrdersRepository(overrides: Partial<OrderRepository> = {}): jest.Mocked<OrderRepository> {
  return {
    findById: jest.fn(),
    findByOrderNumber: jest.fn(),
    list: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    ...overrides,
  } as jest.Mocked<OrderRepository>;
}

function createItemsRepository(overrides: Partial<OrderItemRepository> = {}): jest.Mocked<OrderItemRepository> {
  return {
    createMany: jest.fn(),
    replaceForOrder: jest.fn(),
    listByOrder: jest.fn(),
    ...overrides,
  } as jest.Mocked<OrderItemRepository>;
}

function createItemModifiersRepository(overrides: Partial<OrderItemModifierRepository> = {}): jest.Mocked<OrderItemModifierRepository> {
  return {
    createMany: jest.fn(),
    replaceForOrderItem: jest.fn(),
    listByOrderItem: jest.fn(),
    ...overrides,
  } as jest.Mocked<OrderItemModifierRepository>;
}

function createDiscountsRepository(overrides: Partial<OrderDiscountRepository> = {}): jest.Mocked<OrderDiscountRepository> {
  return {
    createMany: jest.fn(),
    replaceForOrder: jest.fn(),
    listByOrder: jest.fn(),
    ...overrides,
  } as jest.Mocked<OrderDiscountRepository>;
}

function createTaxesRepository(overrides: Partial<OrderTaxRepository> = {}): jest.Mocked<OrderTaxRepository> {
  return {
    createMany: jest.fn(),
    replaceForOrder: jest.fn(),
    listByOrder: jest.fn(),
    ...overrides,
  } as jest.Mocked<OrderTaxRepository>;
}

function createPaymentsRepository(overrides: Partial<OrderPaymentRepository> = {}): jest.Mocked<OrderPaymentRepository> {
  return {
    createMany: jest.fn(),
    replaceForOrder: jest.fn(),
    listByOrder: jest.fn(),
    ...overrides,
  } as jest.Mocked<OrderPaymentRepository>;
}

function createHistoryRepository(overrides: Partial<OrderStatusHistoryRepository> = {}): jest.Mocked<OrderStatusHistoryRepository> {
  return {
    create: jest.fn(),
    listByOrder: jest.fn(),
    ...overrides,
  } as jest.Mocked<OrderStatusHistoryRepository>;
}

function createCountersRepository(overrides: Partial<OrderNumberCounterRepository> = {}): jest.Mocked<OrderNumberCounterRepository> {
  return {
    allocateNextNumber: jest.fn(),
    ...overrides,
  } as jest.Mocked<OrderNumberCounterRepository>;
}

function createIdempotencyRepository(overrides: Partial<OrderIdempotencyRepository> = {}): jest.Mocked<OrderIdempotencyRepository> {
  return {
    findByKey: jest.fn(),
    create: jest.fn(),
    linkOrder: jest.fn(),
    ...overrides,
  } as jest.Mocked<OrderIdempotencyRepository>;
}

function createCatalogRepository(overrides: Partial<OrderCatalogRepository> = {}): jest.Mocked<OrderCatalogRepository> {
  return {
    findMenuItem: jest.fn(),
    findMenuItemPrice: jest.fn(),
    findMenuItemVariant: jest.fn(),
    findActiveVariants: jest.fn().mockResolvedValue([]),
    findPricingMode: jest.fn().mockResolvedValue('COMMON_WITH_OVERRIDES'),
    findAvailability: jest.fn().mockResolvedValue({ id: 'availability-1', isAvailable: true } as never),
    findAttachedModifierGroups: jest.fn(),
    findModifierGroup: jest.fn(),
    findModifier: jest.fn(),
    findTaxCategory: jest.fn(),
    ...overrides,
  } as jest.Mocked<OrderCatalogRepository>;
}

function createSettingsRepository(overrides: Partial<OrderSettingsRepository> = {}): jest.Mocked<OrderSettingsRepository> {
  return {
    findRestaurantSettings: jest.fn(),
    findOutletSettings: jest.fn(),
    ...overrides,
  } as jest.Mocked<OrderSettingsRepository>;
}

function createUseCasesHarness(overrides: Partial<HarnessDependencies> = {}) {
  const dependencies = createHarnessDependencies(overrides);
  const useCases = createOrdersUseCases(dependencies as never);
  return { dependencies, useCases };
}

function createHarnessDependencies(overrides: Partial<HarnessDependencies> = {}): HarnessDependencies {
  const transaction = createTransactionMock();
  const sequelize = {
    transaction: jest.fn(async (handler: (tx: any) => Promise<unknown>) => handler(transaction)),
  };

  const orders = createOrdersRepository({
    findById: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockImplementation(async (input) => ({
      id: 'order-1',
      ...input,
      items: [],
      discounts: [],
      taxes: [],
      payments: [],
      statusHistory: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    } as never)),
    update: jest.fn().mockImplementation(async (_id, input) => ({
      id: 'order-1',
      organizationId: 'org-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: null,
      orderNumber: 'ORD-1',
      orderType: 'DINE_IN',
      status: (input.status ?? 'DRAFT') as never,
      customerId: null,
      tableId: null,
      orderingSessionId: null,
      source: 'POS',
      currency: 'USD',
      subtotal: (input.subtotal ?? '250.00') as string,
      discountTotal: (input.discountTotal ?? '0.00') as string,
      taxTotal: (input.taxTotal ?? '12.50') as string,
      serviceChargeTotal: (input.serviceChargeTotal ?? '0.00') as string,
      roundingAdjustment: (input.roundingAdjustment ?? '0.00') as string,
      grandTotal: (input.grandTotal ?? '262.50') as string,
      notes: null,
      placedAt: (input.placedAt as Date | null) ?? null,
      confirmedAt: null,
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      createdBy: 'user-1',
      updatedBy: 'user-1',
      items: [],
      discounts: [],
      taxes: [],
      payments: [],
      statusHistory: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    } as never)),
  });

  const dependencies = {
    sequelize,
    orders,
    items: createItemsRepository({
      createMany: jest.fn().mockImplementation(async (items: any[]) => items.map((item, index) => ({ id: `item-${index + 1}`, createdAt: new Date(), updatedAt: new Date(), modifiers: [], ...item } as never))),
      replaceForOrder: jest.fn(),
      listByOrder: jest.fn().mockResolvedValue([]),
    }),
    itemModifiers: createItemModifiersRepository({
      createMany: jest.fn().mockImplementation(async (items: any[]) => items.map((item, index) => ({ id: `modifier-${index + 1}`, createdAt: new Date(), updatedAt: new Date(), ...item } as never))),
      replaceForOrderItem: jest.fn(),
    }),
    discounts: createDiscountsRepository({
      createMany: jest.fn().mockImplementation(async (items: any[]) => items.map((item, index) => ({ id: `discount-${index + 1}`, createdAt: new Date(), updatedAt: new Date(), ...item } as never))),
      replaceForOrder: jest.fn(),
    }),
    taxes: createTaxesRepository({
      createMany: jest.fn().mockImplementation(async (items: any[]) => items.map((item, index) => ({ id: `tax-${index + 1}`, createdAt: new Date(), updatedAt: new Date(), ...item } as never))),
      replaceForOrder: jest.fn(),
    }),
    payments: createPaymentsRepository(),
    history: createHistoryRepository({
      create: jest.fn().mockImplementation(async (input) => ({ id: 'history-1', createdAt: new Date(), updatedAt: new Date(), ...input } as never)),
    }),
    counters: createCountersRepository({ allocateNextNumber: jest.fn().mockResolvedValue(1) }),
    idempotency: createIdempotencyRepository({
      findByKey: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'idem-1', orderId: null, requestHash: 'hash-1' }),
    }),
    catalog: createCatalogRepository({
      findMenuItem: jest.fn().mockResolvedValue({ id: 'menu-item-1', restaurantId: 'restaurant-1', sku: 'PIZZA-1', name: 'Pizza', description: 'Pizza', status: 'ACTIVE', isAvailable: true, taxCategoryId: 'tax-category-1' } as never),
      findMenuItemPrice: jest.fn().mockResolvedValue({ id: 'price-1', price: '250.00', status: 'ACTIVE', isDefault: true, outletId: null } as never),
      findAvailability: jest.fn().mockResolvedValue({ id: 'availability-1', isAvailable: true } as never),
      findAttachedModifierGroups: jest.fn().mockResolvedValue([]),
      findTaxCategory: jest.fn().mockResolvedValue({ id: 'tax-category-1', name: 'GST', rate: '5.00' } as never),
      findModifierGroup: jest.fn(),
      findModifier: jest.fn(),
    }),
    scopeLookup: { findRestaurantById: jest.fn(), findOutletById: jest.fn() } as never,
    settings: createSettingsRepository({
      findRestaurantSettings: jest.fn().mockResolvedValue({
        id: 'settings-1',
        restaurantId: 'restaurant-1',
        status: 'ACTIVE',
        currency: 'USD',
        timezone: 'UTC',
        locale: 'en-US',
        orderNumberConfiguration: { prefix: 'ORD-', startingNumber: 1, resetFrequency: 'NEVER' },
        serviceConfiguration: { dineIn: true, takeaway: true, delivery: true, pickup: true, onlineOrdering: true, qrOrdering: true },
        taxConfiguration: { taxEnabled: true, taxInclusivePricing: false, defaultTaxRate: 5 },
      } as never),
      findOutletSettings: jest.fn().mockResolvedValue(null),
    }),
    audit: { record: jest.fn().mockResolvedValue({ id: 'audit-1' }) },
    consumeCompletedOrder: undefined,
    reverseCompletedOrderConsumption: undefined,
    transaction,
  };

  return { ...dependencies, transaction };
}

describe('orders use cases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(OrderModel, 'findByPk').mockResolvedValue(null as never);
  });

  it('creates an order with server-calculated totals and snapshots', async () => {
    const { dependencies, useCases } = createUseCasesHarness();
    (dependencies.orders.findById as jest.Mock)
      .mockResolvedValueOnce({
        id: 'order-1',
        organizationId: 'org-1',
        workspaceId: 'workspace-1',
        restaurantId: 'restaurant-1',
        outletId: null,
        orderNumber: 'ORD-1',
        orderType: 'DINE_IN',
        status: 'DRAFT',
        customerId: null,
        tableId: null,
        orderingSessionId: null,
        source: 'POS',
        currency: 'USD',
        subtotal: '250.00',
        discountTotal: '0.00',
        taxTotal: '12.50',
        serviceChargeTotal: '0.00',
        roundingAdjustment: '0.00',
        grandTotal: '262.50',
        notes: null,
        placedAt: null,
        confirmedAt: null,
        completedAt: null,
        cancelledAt: null,
        cancelReason: null,
        createdBy: 'user-1',
        updatedBy: 'user-1',
        items: [],
        discounts: [],
        taxes: [],
        payments: [],
        statusHistory: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .mockResolvedValueOnce({
        id: 'order-1',
        organizationId: 'org-1',
        workspaceId: 'workspace-1',
        restaurantId: 'restaurant-1',
        outletId: null,
        orderNumber: 'ORD-1',
        orderType: 'DINE_IN',
        status: 'DRAFT',
        customerId: null,
        tableId: null,
        orderingSessionId: null,
        source: 'POS',
        currency: 'USD',
        subtotal: '250.00',
        discountTotal: '0.00',
        taxTotal: '12.50',
        serviceChargeTotal: '0.00',
        roundingAdjustment: '0.00',
        grandTotal: '262.50',
        notes: null,
        placedAt: null,
        confirmedAt: null,
        completedAt: null,
        cancelledAt: null,
        cancelReason: null,
        createdBy: 'user-1',
        updatedBy: 'user-1',
        items: [
          {
            id: 'item-1',
            orderId: 'order-1',
            menuItemId: 'menu-item-1',
            sku: 'PIZZA-1',
            name: 'Pizza',
            description: 'Pizza',
            quantity: 1,
            unitPrice: '250.00',
            lineSubtotal: '250.00',
            discountAmount: '0.00',
            taxAmount: '12.50',
            lineTotal: '262.50',
            notes: null,
            displayOrder: 0,
            modifiers: [],
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ],
        discounts: [],
        taxes: [
          { id: 'tax-1', orderId: 'order-1', taxCategoryId: 'tax-category-1', name: 'GST', rate: '5.00', taxableAmount: '250.00', amount: '12.50', createdAt: new Date(), updatedAt: new Date() },
        ],
        payments: [],
        statusHistory: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      });

    const order = await useCases.createOrder({
      organizationId: 'org-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      orderType: 'DINE_IN',
      source: 'POS',
      items: [{ menuItemId: 'menu-item-1', quantity: 1 }],
    }, { authenticatedUserId: 'user-1', sessionId: 'session-1', requestId: 'request-1', ipAddress: '127.0.0.1', userAgent: 'jest' });

    expect((order as any).subtotal).toBe('250.00');
    expect((order as any).taxTotal).toBe('12.50');
    expect((order as any).grandTotal).toBe('262.50');
    expect((order as any).items?.[0]?.unitPrice).toBe('250.00');
    expect(dependencies.audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'ORDER_CREATED', domain: 'ORDER' }), expect.anything());
  });

  it('requires an active variant and persists its order-item snapshot', async () => {
    const { dependencies, useCases } = createUseCasesHarness();
    const variant = { id: 'variant-1', menuItemId: 'menu-item-1', name: 'Large', sku: 'PIZZA-L', status: 'ACTIVE' };
    (dependencies.catalog.findActiveVariants as jest.Mock).mockResolvedValue([variant]);
    (dependencies.catalog.findMenuItemVariant as jest.Mock).mockResolvedValue(variant);
    (dependencies.orders.findById as jest.Mock).mockResolvedValue({ id: 'order-1', orderNumber: 'ORD-1' } as never);

    await expect(useCases.createOrder({
      organizationId: 'org-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      orderType: 'DINE_IN',
      source: 'POS',
      items: [{ menuItemId: 'menu-item-1', quantity: 1 }],
    }, { authenticatedUserId: 'user-1' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    await useCases.createOrder({
      organizationId: 'org-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      orderType: 'DINE_IN',
      source: 'POS',
      items: [{ menuItemId: 'menu-item-1', variantId: variant.id, quantity: 1 }],
    }, { authenticatedUserId: 'user-1' });

    expect(dependencies.catalog.findMenuItemPrice).toHaveBeenCalledWith(expect.objectContaining({ variantId: variant.id }), expect.anything());
    expect(dependencies.items.createMany).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({
        variantId: variant.id,
        variantName: variant.name,
        variantSku: variant.sku,
        sku: variant.sku,
      })]),
      expect.anything(),
    );
  });

  it('rejects outlet orders when the item has no explicit active assignment', async () => {
    const { dependencies, useCases } = createUseCasesHarness();
    (dependencies.settings.findOutletSettings as jest.Mock).mockResolvedValue({ id: 'outlet-settings-1', outletId: 'outlet-1', status: 'ACTIVE' } as never);
    (dependencies.catalog.findAvailability as jest.Mock).mockResolvedValue(null);

    await expect(useCases.createOrder({
      organizationId: 'org-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      orderType: 'DINE_IN',
      source: 'POS',
      items: [{ menuItemId: 'menu-item-1', quantity: 1 }],
    }, { authenticatedUserId: 'user-1' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    expect(dependencies.orders.create).not.toHaveBeenCalled();
  });

  it('reuses an existing idempotency key for the same payload', async () => {
    const { dependencies, useCases } = createUseCasesHarness();
    const idempotencyInput: CreateOrderInput = {
      organizationId: 'org-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      orderType: 'DINE_IN',
      source: 'POS',
      items: [{ menuItemId: 'menu-item-1', quantity: 1 }],
      idempotencyKey: 'idem-key-1',
    };
    (dependencies.idempotency.findByKey as jest.Mock).mockResolvedValue({ id: 'idem-1', orderId: 'order-1', requestHash: createRequestHash({ ...idempotencyInput, idempotencyKey: undefined }) });
    (dependencies.orders.findById as jest.Mock).mockResolvedValue({
      id: 'order-1',
      organizationId: 'org-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: null,
      orderNumber: 'ORD-1',
      orderType: 'DINE_IN',
      status: 'DRAFT',
      customerId: null,
      tableId: null,
      orderingSessionId: null,
      source: 'POS',
      currency: 'USD',
      subtotal: '250.00',
      discountTotal: '0.00',
      taxTotal: '12.50',
      serviceChargeTotal: '0.00',
      roundingAdjustment: '0.00',
      grandTotal: '262.50',
      notes: null,
      placedAt: null,
      confirmedAt: null,
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      createdBy: 'user-1',
      updatedBy: 'user-1',
      items: [],
      discounts: [],
      taxes: [],
      payments: [],
      statusHistory: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    } as never);

    const order = await useCases.createOrder(idempotencyInput, { authenticatedUserId: 'user-1', sessionId: 'session-1', requestId: 'request-1' });

    expect((order as any).id).toBe('order-1');
    expect(dependencies.orders.create).not.toHaveBeenCalled();
  });

  it('recovers the canonical order after a concurrent idempotency insert wins', async () => {
    const { dependencies, useCases } = createUseCasesHarness();
    const input: CreateOrderInput = {
      organizationId: 'org-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      orderType: 'DINE_IN',
      source: 'IMPORT',
      items: [{ menuItemId: 'menu-item-1', quantity: 1 }],
      idempotencyKey: 'aggregator-event-key',
    };
    const requestHash = createRequestHash({ ...input, idempotencyKey: undefined });
    (dependencies.idempotency.findByKey as jest.Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'idem-1', orderId: 'order-1', requestHash });
    (dependencies.idempotency.create as jest.Mock).mockRejectedValue(Object.assign(
      new Error('duplicate idempotency key'),
      { parent: { constraint: 'order_idempotency_keys_scope_unique_idx' } },
    ));
    (dependencies.orders.findById as jest.Mock).mockResolvedValue({
      id: 'order-1',
      organizationId: input.organizationId,
      workspaceId: input.workspaceId,
      restaurantId: input.restaurantId,
      outletId: null,
      orderNumber: 'ORD-1',
      orderType: 'DINE_IN',
      status: 'DRAFT',
      source: 'IMPORT',
      createdAt: new Date(),
      updatedAt: new Date(),
    } as never);

    const recovered = await useCases.createOrder(input, {});

    expect(recovered?.id).toBe('order-1');
    expect(dependencies.idempotency.findByKey).toHaveBeenCalledTimes(2);
    expect(dependencies.orders.findById).toHaveBeenCalledWith('order-1');
  });

  it('places a draft order and records history', async () => {
    const { dependencies, useCases } = createUseCasesHarness();
    const orderId = '55555555-5555-4555-8555-555555555555';
    const organizationId = '11111111-1111-4111-8111-111111111111';
    const workspaceId = '22222222-2222-4222-8222-222222222222';
    const restaurantId = '33333333-3333-4333-8333-333333333333';
    const userId = '44444444-4444-4444-8444-444444444444';
    const sessionId = '66666666-6666-4666-8666-666666666666';
    (dependencies.catalog.findMenuItem as jest.Mock).mockResolvedValue({ id: 'menu-item-1', restaurantId, sku: 'PIZZA-1', name: 'Pizza', description: 'Pizza', status: 'ACTIVE', isAvailable: true, taxCategoryId: 'tax-category-1' });
    let transactionCommitted = false;
    const publish = jest.fn(async () => { expect(transactionCommitted).toBe(true); });
    (dependencies as any).integrationPublisher = { publish };
    (dependencies.sequelize.transaction as jest.Mock).mockImplementation(async (handler) => {
      const result = await handler(dependencies.transaction);
      transactionCommitted = true;
      return result;
    });
    const draftOrder = {
      id: orderId,
      organizationId,
      workspaceId,
      restaurantId,
      outletId: null,
      orderNumber: 'ORD-1',
      orderType: 'DINE_IN',
      status: 'DRAFT',
      customerId: null,
      tableId: null,
      orderingSessionId: null,
      source: 'POS',
      currency: 'USD',
      subtotal: '250.00',
      discountTotal: '0.00',
      taxTotal: '12.50',
      serviceChargeTotal: '0.00',
      roundingAdjustment: '0.00',
      grandTotal: '262.50',
      notes: null,
      placedAt: null,
      confirmedAt: null,
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      createdBy: 'user-1',
      updatedBy: 'user-1',
      items: [{ id: 'item-1', orderId, menuItemId: 'menu-item-1', sku: 'PIZZA-1', name: 'Pizza', description: 'Pizza', quantity: 1, unitPrice: '250.00', lineSubtotal: '250.00', discountAmount: '0.00', taxAmount: '12.50', lineTotal: '262.50', notes: null, displayOrder: 0, modifiers: [], createdAt: new Date(), updatedAt: new Date() }],
      discounts: [],
      taxes: [{ id: 'tax-1', orderId: 'order-1', taxCategoryId: 'tax-category-1', name: 'GST', rate: '5.00', taxableAmount: '250.00', amount: '12.50', createdAt: new Date(), updatedAt: new Date() }],
      payments: [],
      statusHistory: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const placedOrder = { ...draftOrder, status: 'PLACED', placedAt: new Date() };
    (dependencies.orders.findById as jest.Mock)
      .mockResolvedValueOnce(draftOrder)
      .mockResolvedValueOnce(placedOrder);
    (dependencies.orders.update as jest.Mock).mockResolvedValue({
      ...draftOrder,
      status: 'PLACED',
      placedAt: new Date(),
    });

    const order = await useCases.placeOrder(orderId, { authenticatedUserId: userId, sessionId, requestId: 'request-1' }) as any;

    expect(order.status).toBe('PLACED');
    expect(dependencies.history.create).toHaveBeenCalledWith(expect.objectContaining({ fromStatus: 'DRAFT', toStatus: 'PLACED' }), expect.anything());
    expect(dependencies.audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'ORDER_PLACED' }), expect.anything());
    expect(publish).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'ORDER_PLACED', context: expect.objectContaining({ requestId: 'request-1', correlationId: 'request-1', restaurantId }) }));
  });

  it('does not publish a status event when the transaction rolls back', async () => {
    const { dependencies, useCases } = createUseCasesHarness();
    const currentOrder = { id: 'order-1', organizationId: 'org-1', workspaceId: 'workspace-1', restaurantId: 'restaurant-1', outletId: null, orderNumber: 'ORD-1', status: 'PLACED', updatedBy: 'user-1', placedAt: new Date(), confirmedAt: null, completedAt: null, cancelledAt: null };
    (dependencies.orders.findById as jest.Mock).mockResolvedValueOnce(currentOrder).mockResolvedValueOnce(null);
    (dependencies.orders.update as jest.Mock).mockResolvedValue({ ...currentOrder, status: 'CONFIRMED' });
    (dependencies.sequelize.transaction as jest.Mock).mockImplementation(async (handler) => { await handler(dependencies.transaction); throw new Error('commit failed'); });
    const publish = jest.fn();
    (dependencies as any).integrationPublisher = { publish };

    await expect(useCases.confirmOrder('order-1', { authenticatedUserId: 'user-1', requestId: 'request-1' })).rejects.toThrow('commit failed');
    expect(publish).not.toHaveBeenCalled();
  });

  it('rejects placement when the draft snapshot is stale against the current catalog', async () => {
    const { dependencies, useCases } = createUseCasesHarness();
    (dependencies.orders.findById as jest.Mock).mockResolvedValue({
      id: 'order-1',
      organizationId: 'org-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: null,
      orderNumber: 'ORD-1',
      orderType: 'DINE_IN',
      status: 'DRAFT',
      customerId: null,
      tableId: null,
      orderingSessionId: null,
      source: 'POS',
      currency: 'USD',
      subtotal: '250.00',
      discountTotal: '0.00',
      taxTotal: '12.50',
      serviceChargeTotal: '0.00',
      roundingAdjustment: '0.00',
      grandTotal: '262.50',
      notes: null,
      placedAt: null,
      confirmedAt: null,
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      createdBy: 'user-1',
      updatedBy: 'user-1',
      items: [{ id: 'item-1', orderId: 'order-1', menuItemId: 'menu-item-1', sku: 'PIZZA-1', name: 'Pizza', description: 'Pizza', quantity: 1, unitPrice: '250.00', lineSubtotal: '250.00', discountAmount: '0.00', taxAmount: '12.50', lineTotal: '262.50', notes: null, displayOrder: 0, modifiers: [], createdAt: new Date(), updatedAt: new Date() }],
      discounts: [],
      taxes: [{ id: 'tax-1', orderId: 'order-1', taxCategoryId: 'tax-category-1', name: 'GST', rate: '5.00', taxableAmount: '250.00', amount: '12.50', createdAt: new Date(), updatedAt: new Date() }],
      payments: [],
      statusHistory: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    } as never);
    (dependencies.catalog.findMenuItemPrice as jest.Mock).mockResolvedValue({ id: 'price-1', price: '280.00', status: 'ACTIVE', isDefault: true, outletId: null } as never);

    await expect(useCases.placeOrder('order-1', { authenticatedUserId: 'user-1', sessionId: 'session-1', requestId: 'request-1' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('rejects invalid status transitions', async () => {
    const { dependencies, useCases } = createUseCasesHarness();
    (dependencies.orders.findById as jest.Mock).mockResolvedValue({
      id: 'order-1',
      organizationId: 'org-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: null,
      orderNumber: 'ORD-1',
      orderType: 'DINE_IN',
      status: 'COMPLETED',
      customerId: null,
      tableId: null,
      orderingSessionId: null,
      source: 'POS',
      currency: 'USD',
      subtotal: '250.00',
      discountTotal: '0.00',
      taxTotal: '12.50',
      serviceChargeTotal: '0.00',
      roundingAdjustment: '0.00',
      grandTotal: '262.50',
      notes: null,
      placedAt: null,
      confirmedAt: null,
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      createdBy: 'user-1',
      updatedBy: 'user-1',
      items: [],
      discounts: [],
      taxes: [],
      payments: [],
      statusHistory: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    } as never);

    await expect(useCases.transitionOrderStatus({ orderId: 'order-1', toStatus: 'DRAFT' as never }, { authenticatedUserId: 'user-1', sessionId: 'session-1', requestId: 'request-1' })).rejects.toMatchObject({ code: 'BUSINESS_RULE_VIOLATION' });
  });

  it('runs inventory consumption in the status-transition transaction when an order is completed', async () => {
    const { dependencies, useCases } = createUseCasesHarness();
    const readyOrder = {
      id: 'order-1',
      organizationId: 'org-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      orderNumber: 'ORD-1',
      orderType: 'DINE_IN',
      status: 'READY',
      customerId: null,
      tableId: null,
      orderingSessionId: null,
      source: 'POS',
      currency: 'USD',
      subtotal: '250.00',
      discountTotal: '0.00',
      taxTotal: '12.50',
      serviceChargeTotal: '0.00',
      roundingAdjustment: '0.00',
      grandTotal: '262.50',
      notes: null,
      placedAt: null,
      confirmedAt: null,
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      createdBy: 'user-1',
      updatedBy: 'user-1',
      items: [],
      discounts: [],
      taxes: [],
      payments: [],
      statusHistory: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    } as Order;
    const completedOrder = { ...readyOrder, status: 'COMPLETED' } as Order;
    const actor = { authenticatedUserId: 'user-1', sessionId: 'session-1', requestId: 'request-1' };
    const consume = jest.fn().mockResolvedValue(undefined);
    dependencies.consumeCompletedOrder = consume;
    (dependencies.orders.findById as jest.Mock).mockResolvedValueOnce(readyOrder).mockResolvedValueOnce(completedOrder);
    const orderUpdate = dependencies.orders.update as jest.Mock;

    await useCases.transitionOrderStatus({ orderId: 'order-1', toStatus: 'COMPLETED' }, actor);

    expect(consume).toHaveBeenCalledWith(expect.objectContaining({ id: 'order-1', completedAt: expect.any(Date) }), actor, dependencies.transaction);
    expect(consume.mock.invocationCallOrder[0]).toBeLessThan(orderUpdate.mock.invocationCallOrder[0]);
  });

  it('voids a completed order through cancellation and atomically records its inventory reversal', async () => {
    const { dependencies, useCases } = createUseCasesHarness();
    const completedOrder = {
      id: 'order-1',
      organizationId: 'org-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      orderNumber: 'ORD-1',
      orderType: 'DINE_IN',
      status: 'COMPLETED',
      customerId: null,
      tableId: null,
      orderingSessionId: null,
      source: 'POS',
      currency: 'USD',
      subtotal: '250.00',
      discountTotal: '0.00',
      taxTotal: '12.50',
      serviceChargeTotal: '0.00',
      roundingAdjustment: '0.00',
      grandTotal: '262.50',
      notes: null,
      placedAt: null,
      confirmedAt: null,
      completedAt: new Date(),
      cancelledAt: null,
      cancelReason: null,
      createdBy: 'user-1',
      updatedBy: 'user-1',
      items: [],
      discounts: [],
      taxes: [],
      payments: [],
      statusHistory: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    } as Order;
    const voidedOrder = { ...completedOrder, status: 'VOIDED' } as Order;
    const actor = {
      organizationId: 'org-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      authenticatedUserId: 'user-1',
      sessionId: 'session-1',
      requestId: 'request-1',
    };
    const reverse = jest.fn().mockResolvedValue({ id: 'reversal-1' });
    dependencies.reverseCompletedOrderConsumption = reverse;
    (dependencies.orders.findById as jest.Mock).mockResolvedValueOnce(completedOrder).mockResolvedValueOnce(voidedOrder);

    const result = await useCases.cancelOrder('order-1', 'administrative correction', actor);

    expect(result.status).toBe('VOIDED');
    expect(reverse).toHaveBeenCalledWith('order-1', actor, dependencies.transaction);
    expect(dependencies.orders.update).toHaveBeenCalledWith('order-1', expect.objectContaining({
      status: 'VOIDED',
      voidReason: 'administrative correction',
      voidedAt: expect.any(Date),
    }), dependencies.transaction);
    expect(dependencies.history.create).toHaveBeenCalledWith(expect.objectContaining({
      fromStatus: 'COMPLETED',
      toStatus: 'VOIDED',
      metadata: { inventoryReversalId: 'reversal-1', inventoryReversalStatus: 'REVERSED' },
    }), dependencies.transaction);
    expect(dependencies.audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'ORDER_VOIDED',
      metadata: expect.objectContaining({ inventoryReversalId: 'reversal-1', inventoryReversalStatus: 'REVERSED' }),
    }), { transaction: dependencies.transaction });
  });

  it('records no inventory reversal when a completed order has no consumption', async () => {
    const { dependencies, useCases } = createUseCasesHarness();
    const completedOrder = {
      id: 'order-1', organizationId: 'org-1', workspaceId: 'workspace-1', restaurantId: 'restaurant-1',
      outletId: null, orderNumber: 'ORD-1', orderType: 'DINE_IN', status: 'COMPLETED',
      customerId: null, tableId: null, orderingSessionId: null, source: 'POS', currency: 'USD',
      subtotal: '0.00', discountTotal: '0.00', taxTotal: '0.00', serviceChargeTotal: '0.00',
      roundingAdjustment: '0.00', grandTotal: '0.00', notes: null, placedAt: null, confirmedAt: null,
      completedAt: new Date(), cancelledAt: null, cancelReason: null, createdBy: 'user-1', updatedBy: 'user-1',
      items: [], discounts: [], taxes: [], payments: [], statusHistory: [], createdAt: new Date(), updatedAt: new Date(),
    } as Order;
    const voidedOrder = { ...completedOrder, status: 'VOIDED' } as Order;
    dependencies.reverseCompletedOrderConsumption = jest.fn().mockResolvedValue(null);
    (dependencies.orders.findById as jest.Mock).mockResolvedValueOnce(completedOrder).mockResolvedValueOnce(voidedOrder);

    const result = await useCases.cancelOrder('order-1', null, {
      organizationId: 'org-1', workspaceId: 'workspace-1', restaurantId: 'restaurant-1', outletId: null,
      authenticatedUserId: 'user-1',
    });

    expect(result.status).toBe('VOIDED');
    expect(dependencies.history.create).toHaveBeenCalledWith(expect.objectContaining({
      toStatus: 'VOIDED',
      metadata: { inventoryReversalId: null, inventoryReversalStatus: 'NOT_APPLICABLE' },
    }), dependencies.transaction);
  });

  it('rejects direct generic status transitions to VOIDED', async () => {
    const { dependencies, useCases } = createUseCasesHarness();
    const completedOrder = {
      id: 'order-1', organizationId: 'org-1', workspaceId: 'workspace-1', restaurantId: 'restaurant-1',
      outletId: 'outlet-1', orderNumber: 'ORD-1', orderType: 'DINE_IN', status: 'COMPLETED',
    } as Order;
    (dependencies.orders.findById as jest.Mock).mockResolvedValue(completedOrder);
    dependencies.reverseCompletedOrderConsumption = jest.fn();

    await expect(useCases.transitionOrderStatus({ orderId: 'order-1', toStatus: 'VOIDED' }, {
      organizationId: 'org-1', workspaceId: 'workspace-1', restaurantId: 'restaurant-1', outletId: 'outlet-1',
      authenticatedUserId: 'user-1',
    })).rejects.toMatchObject({ code: 'BUSINESS_RULE_VIOLATION' });
    expect(dependencies.reverseCompletedOrderConsumption).not.toHaveBeenCalled();
    expect(dependencies.orders.update).not.toHaveBeenCalled();
  });

  it('does not persist the void if inventory reversal fails', async () => {
    const { dependencies, useCases } = createUseCasesHarness();
    const completedOrder = {
      id: 'order-1', organizationId: 'org-1', workspaceId: 'workspace-1', restaurantId: 'restaurant-1',
      outletId: 'outlet-1', orderNumber: 'ORD-1', orderType: 'DINE_IN', status: 'COMPLETED',
    } as Order;
    dependencies.reverseCompletedOrderConsumption = jest.fn().mockRejectedValue(new Error('injected reversal failure'));
    (dependencies.orders.findById as jest.Mock).mockResolvedValue(completedOrder);

    await expect(useCases.cancelOrder('order-1', null, {
      organizationId: 'org-1', workspaceId: 'workspace-1', restaurantId: 'restaurant-1', outletId: 'outlet-1',
      authenticatedUserId: 'user-1',
    })).rejects.toThrow('injected reversal failure');
    expect(dependencies.orders.update).not.toHaveBeenCalled();
    expect(dependencies.history.create).not.toHaveBeenCalled();
    expect(dependencies.audit.record).not.toHaveBeenCalled();
  });

  it('preserves the original order snapshot even after catalog pricing changes', async () => {
    const { dependencies, useCases } = createUseCasesHarness();
    const createdOrder = {
      id: 'order-1',
      organizationId: 'org-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: null,
      orderNumber: 'ORD-1',
      orderType: 'DINE_IN',
      status: 'DRAFT',
      customerId: null,
      tableId: null,
      orderingSessionId: null,
      source: 'POS',
      currency: 'USD',
      subtotal: '250.00',
      discountTotal: '0.00',
      taxTotal: '12.50',
      serviceChargeTotal: '0.00',
      roundingAdjustment: '0.00',
      grandTotal: '262.50',
      notes: null,
      placedAt: null,
      confirmedAt: null,
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      createdBy: 'user-1',
      updatedBy: 'user-1',
      items: [{ id: 'item-1', orderId: 'order-1', menuItemId: 'menu-item-1', sku: 'PIZZA-1', name: 'Pizza', description: 'Pizza', quantity: 1, unitPrice: '250.00', lineSubtotal: '250.00', discountAmount: '0.00', taxAmount: '12.50', lineTotal: '262.50', notes: null, displayOrder: 0, modifiers: [], createdAt: new Date(), updatedAt: new Date() }],
      discounts: [],
      taxes: [{ id: 'tax-1', orderId: 'order-1', taxCategoryId: 'tax-category-1', name: 'GST', rate: '5.00', taxableAmount: '250.00', amount: '12.50', createdAt: new Date(), updatedAt: new Date() }],
      payments: [],
      statusHistory: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    (dependencies.orders.findById as jest.Mock)
      .mockResolvedValueOnce(createdOrder)
      .mockResolvedValueOnce(createdOrder);

    const order = await useCases.getOrder('order-1');

    (dependencies.catalog.findMenuItemPrice as jest.Mock).mockResolvedValueOnce({ id: 'price-1', price: '280.00', status: 'ACTIVE', isDefault: true, outletId: null } as never);

    expect((order as any).items?.[0]?.unitPrice).toBe('250.00');
    expect((order as any).subtotal).toBe('250.00');
    expect((dependencies.catalog.findMenuItemPrice as jest.Mock)).toHaveBeenCalledTimes(0);
  });

  it('enforces modifier minimum and maximum selection bounds', async () => {
    const { dependencies, useCases } = createUseCasesHarness();
    (dependencies.catalog.findAttachedModifierGroups as jest.Mock).mockResolvedValue([{ modifierGroupId: 'group-1' } as never]);
    (dependencies.catalog.findModifierGroup as jest.Mock).mockImplementation(async (modifierGroupId: string) => ({ id: modifierGroupId, restaurantId: 'restaurant-1', selectionType: 'MULTIPLE', status: 'ACTIVE', maxSelections: 1, minSelections: 1, isRequired: true } as never));
    (dependencies.catalog.findModifier as jest.Mock).mockImplementation(async (modifierId: string) => ({ id: modifierId, modifierGroupId: 'group-1', name: 'Cheese', priceAdjustment: '10.00', status: 'ACTIVE' } as never));

    await expect(useCases.createOrder({
      organizationId: 'org-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      orderType: 'DINE_IN',
      source: 'POS',
      items: [{ menuItemId: 'menu-item-1', quantity: 1, modifiers: [] }],
    }, { authenticatedUserId: 'user-1', sessionId: 'session-1', requestId: 'request-1' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    await expect(useCases.createOrder({
      organizationId: 'org-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      orderType: 'DINE_IN',
      source: 'POS',
      items: [{ menuItemId: 'menu-item-1', quantity: 1, modifiers: [{ modifierId: 'modifier-1' }, { modifierId: 'modifier-2' }] }],
    }, { authenticatedUserId: 'user-1', sessionId: 'session-1', requestId: 'request-1' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('requires at least one modifier when a group is required even if its minimum is zero', async () => {
    const { dependencies, useCases } = createUseCasesHarness();
    (dependencies.catalog.findAttachedModifierGroups as jest.Mock).mockResolvedValue([{ modifierGroupId: 'group-1' } as never]);
    (dependencies.catalog.findModifierGroup as jest.Mock).mockResolvedValue({
      id: 'group-1',
      restaurantId: 'restaurant-1',
      selectionType: 'SINGLE',
      status: 'ACTIVE',
      maxSelections: 1,
      minSelections: 0,
      isRequired: true,
    } as never);

    await expect(useCases.createOrder({
      organizationId: 'org-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      orderType: 'DINE_IN',
      source: 'POS',
      items: [{ menuItemId: 'menu-item-1', quantity: 1, modifiers: [] }],
    }, { authenticatedUserId: 'user-1' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });
});
