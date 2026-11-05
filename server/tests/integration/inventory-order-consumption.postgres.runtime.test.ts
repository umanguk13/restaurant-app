import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { Op, QueryTypes, Sequelize } from 'sequelize';
import { AppConfig } from '../../src/config/app.config';
import { createApp } from '../../src/app';
import { createDatabaseManager, DatabaseManager } from '../../src/infrastructure/database/sequelize';
import { AuditLogModel } from '../../src/modules/audit/infrastructure/models';
import { MenuCategoryModel, MenuItemModel, MenuItemPriceModel, MenuModel } from '../../src/modules/catalog/infrastructure/models';
import { createRecipeUseCases } from '../../src/modules/inventory/application/recipes';
import { createOrderConsumptionReversal } from '../../src/modules/inventory/application/reverse-order-consumption';
import { weightedAverageCost } from '../../src/modules/inventory/application/services';
import {
  InventoryCategoryModel,
  InventoryItemModel,
  InventoryUnitModel,
  StockBalanceModel,
  StockMovementModel,
} from '../../src/modules/inventory/infrastructure/models';
import {
  InventoryConsumptionLineModel,
  InventoryConsumptionModel,
  InventoryConsumptionReversalLineModel,
  InventoryConsumptionReversalModel,
  InventoryRecipeModel,
} from '../../src/modules/inventory/infrastructure/recipe-models';
import { SequelizeAuditLogRepository } from '../../src/modules/audit/infrastructure/repositories';
import { createAuditService } from '../../src/modules/audit/application/audit-service';
import {
  PermissionModel,
  RoleModel,
  RolePermissionModel,
  UserModel,
  UserRoleAssignmentModel,
} from '../../src/modules/access/infrastructure/models';
import {
  OrganizationModel,
  OutletModel,
  RestaurantModel,
  WorkspaceModel,
} from '../../src/modules/tenancy/infrastructure/models';
import { OutletSettingsModel, RestaurantSettingsModel } from '../../src/modules/restaurant-admin/infrastructure/models';
import { OrderModel, OrderPaymentModel, OrderStatusHistoryModel } from '../../src/modules/orders/infrastructure/models';
import { PaymentModel, RefundModel } from '../../src/modules/payments/infrastructure/models';
import { down as inventoryConsumptionReversalsDown } from '../../src/modules/inventory/infrastructure/migrations/032-create-inventory-consumption-reversals';

const describeIfRuntime = process.env.INVENTORY_ORDER_CONSUMPTION_RUNTIME === '1' ? describe : describe.skip;
const uuid = () => randomUUID();
const password = 'Runtime061!Acceptance';
const permissions = [
  'orders.read.outlet',
  'orders.create.outlet',
  'orders.place.outlet',
  'orders.confirm.outlet',
  'orders.cancel.outlet',
  'orders.status.outlet',
  'inventory-recipes.read.outlet',
  'inventory-recipes.manage.outlet',
  'inventory-movements.read.outlet',
  'refunds.create.outlet',
];

interface Scope {
  organizationId: string;
  workspaceId: string;
  restaurantId: string;
  outletId: string;
}

describeIfRuntime('Prompt 062 inventory consumption reversal PostgreSQL runtime', () => {
  jest.setTimeout(120_000);

  let sequelize: Sequelize;
  let databaseManager: DatabaseManager;
  let app: ReturnType<typeof createApp>;
  let tokenA1: string;
  let tokenA2: string;
  let tokenB1: string;
  let tokenRestricted: string;
  let tokenOrderOnly: string;
  let scopeA1: Scope;
  let scopeA2: Scope;
  let scopeB1: Scope;
  let burgerId: string;
  let pizzaId: string;
  let coffeeId: string;
  let pattyId: string;
  let bunId: string;
  let cheeseId: string;
  let flourId: string;
  let kgUnitId: string;
  let gramUnitId: string;
  let pieceUnitId: string;
  let recipes: ReturnType<typeof createRecipeUseCases>;
  let firstBurgerOrderId: string;
  let firstBurgerConsumptionId: string;

  function headers(scope: Scope, token: string): Record<string, string> {
    return {
      'X-Organization-Id': scope.organizationId,
      'X-Workspace-Id': scope.workspaceId,
      'X-Restaurant-Id': scope.restaurantId,
      'X-Outlet-Id': scope.outletId,
      Authorization: `Bearer ${token}`,
    };
  }

  async function createMenuItem(scope: Scope, name: string): Promise<string> {
    let menu = await MenuModel.findOne({ where: { restaurantId: scope.restaurantId } });
    if (!menu) {
      menu = await MenuModel.create({
        restaurantId: scope.restaurantId,
        name: 'Runtime Menu',
        code: `R061-${uuid()}`,
        description: null,
        status: 'ACTIVE',
        isDefault: true,
        displayOrder: 0,
        validFrom: null,
        validTo: null,
      });

    }
    let category = await MenuCategoryModel.findOne({ where: { restaurantId: scope.restaurantId, menuId: menu.id } });
    if (!category) {
      category = await MenuCategoryModel.create({
        restaurantId: scope.restaurantId,
        menuId: menu.id,
        parentCategoryId: null,
        name: 'Runtime Food',
        code: `R061-${uuid()}`,
        description: null,
        imageUrl: null,
        displayOrder: 0,
        status: 'ACTIVE',
      });
    }
    const item = await MenuItemModel.create({
      restaurantId: scope.restaurantId,
      menuId: menu.id,
      categoryId: category.id,
      sku: `R061-${uuid()}`,
      name,
      shortName: null,
      description: null,
      imageUrl: null,
      status: 'ACTIVE',
      itemType: 'FOOD',
      isVegetarian: false,
      isVegan: false,
      isAvailable: true,
      displayOrder: 0,
      preparationTimeMinutes: null,
      calorieInfo: null,
      taxCategoryId: null,
    });
    await MenuItemPriceModel.create({
      menuItemId: item.id,
      outletId: scope.outletId,
      price: '10.00',
      compareAtPrice: null,
      currency: 'USD',
      effectiveFrom: null,
      effectiveTo: null,
      isDefault: true,
      status: 'ACTIVE',
    });
    return item.id;
  }

  async function createRecipe(
    menuItemId: string,
    scope: Scope,
    components: Array<{ inventoryItemId: string; quantity: string; unitId: string; wastePercent: string }>,
    name: string,
  ) {
    const draft = await recipes.create({
      menuItemId,
      name,
      description: null,
      yieldQuantity: '1',
      yieldUnitId: gramUnitId,
      components: components.map((component) => ({ ...component, notes: null })),
    }, { restaurantId: scope.restaurantId, outletId: scope.outletId }, {
      organizationId: scope.organizationId,
      workspaceId: scope.workspaceId,
      restaurantId: scope.restaurantId,
      outletId: scope.outletId,
      authenticatedUserId: null,
      sessionId: null,
      requestId: uuid(),
      ipAddress: null,
      userAgent: null,
    });
    return recipes.activate(draft.id, { restaurantId: scope.restaurantId, outletId: scope.outletId }, {
      organizationId: scope.organizationId,
      workspaceId: scope.workspaceId,
      restaurantId: scope.restaurantId,
      outletId: scope.outletId,
      authenticatedUserId: null,
      sessionId: null,
      requestId: uuid(),
      ipAddress: null,
      userAgent: null,
    });
  }

  async function createOrder(scope: Scope, token: string, items: Array<{ menuItemId: string; quantity: number }>) {
    const response = await request(app)
      .post('/api/v1/orders')
      .set(headers(scope, token))
      .send({
        ...scope,
        orderType: 'DINE_IN',
        source: 'POS',
        items,
        discounts: [],
        payments: [],
      });
    if (response.status !== 201) throw new Error(`Order creation failed (${response.status}: ${JSON.stringify(response.body?.error ?? {})}).`);
    return response.body.data as { id: string; status: string; orderNumber: string; items: Array<{ id: string }> };
  }

  async function moveToReady(orderId: string, scope: Scope, token: string): Promise<void> {
    const placed = await request(app).post(`/api/v1/orders/${orderId}/place`).set(headers(scope, token)).send({});
    if (placed.status !== 200) throw new Error(`Order placement failed (${placed.status}: ${JSON.stringify(placed.body?.error ?? {})}).`);
    const confirmed = await request(app).post(`/api/v1/orders/${orderId}/confirm`).set(headers(scope, token)).send({});
    if (confirmed.status !== 200) throw new Error(`Order confirmation failed (${confirmed.status}: ${JSON.stringify(confirmed.body?.error ?? {})}).`);
    for (const toStatus of ['PREPARING', 'READY']) {
      const response = await request(app).post(`/api/v1/orders/${orderId}/status`)
        .set(headers(scope, token)).send({ toStatus });
      if (response.status !== 200) throw new Error(`Order transition to ${toStatus} failed (${response.status}: ${JSON.stringify(response.body?.error ?? {})}).`);
      expect(response.body.data.status).toBe(toStatus);
    }
  }

  async function readyOrder(scope: Scope, token: string, items: Array<{ menuItemId: string; quantity: number }>) {
    const order = await createOrder(scope, token, items);
    await moveToReady(order.id, scope, token);
    return order;
  }

  async function createStockItem(
    restaurantId: string,
    name: string,
    sku: string,
    unitId: string,
    outletId: string,
    onHand: string,
    reserved = '0',
  ): Promise<string> {
    const category = await InventoryCategoryModel.findOne({ where: { restaurantId } }) ??
      await InventoryCategoryModel.create({
        restaurantId,
        code: `R061-${uuid()}`,
        name: 'Runtime Ingredients',
        description: null,
        status: 'ACTIVE',
      });
    const item = await InventoryItemModel.create({
      restaurantId,
      outletId: null,
      categoryId: category.id,
      unitId,
      sku,
      name,
      description: null,
      itemType: 'RAW_MATERIAL',
      status: 'ACTIVE',
      minimumStockLevel: '0',
      reorderLevel: '0',
      reorderQuantity: '1',
      maximumStockLevel: null,
      trackBatch: false,
      trackExpiry: false,
      isPerishable: false,
      defaultCost: '1',
      barcode: null,
    });
    await StockBalanceModel.create({
      inventoryItemId: item.id,
      outletId,
      quantityOnHand: onHand,
      quantityReserved: reserved,
      quantityAvailable: (Number(onHand) - Number(reserved)).toFixed(6),
      averageCost: '1.25',
      lastMovementAt: null,
      version: 0,
    });
    return item.id;
  }

  async function currentBalance(inventoryItemId: string, outletId: string) {
    const balance = await StockBalanceModel.findOne({ where: { inventoryItemId, outletId } });
    if (!balance) throw new Error('Expected runtime stock balance');
    return balance;
  }

  async function reverseWithTestOnlyCancellation(orderId: string) {
    const actorUser = await UserModel.findOne({ where: { organizationId: scopeA1.organizationId, lastName: 'A1Operator' } });
    if (!actorUser) throw new Error('Expected authenticated runtime actor for reversal evidence.');
    const reverse = createOrderConsumptionReversal(createAuditService(new SequelizeAuditLogRepository()));
    return sequelize.transaction(async (transaction) => {
      await OrderModel.update({ status: 'CANCELLED' }, { where: { id: orderId }, transaction });
      return reverse(orderId, {
        ...scopeA1,
        authenticatedUserId: actorUser.id,
        requestId: uuid(),
      }, transaction);
    });
  }

  async function finish(orderId: string, scope: Scope, token: string) {
    return request(app).post(`/api/v1/orders/${orderId}/status`)
      .set(headers(scope, token)).send({ toStatus: 'COMPLETED' });
  }

  beforeAll(async () => {
    const url = process.env.INVENTORY_ORDER_CONSUMPTION_RUNTIME_DATABASE_URL;
    if (!url) throw new Error('INVENTORY_ORDER_CONSUMPTION_RUNTIME_DATABASE_URL must target the fresh PostgreSQL runtime database.');
    const config: AppConfig = {
      serviceName: 'restaurant-api',
      serviceVersion: '1.0.0',
      environment: 'test',
      host: '127.0.0.1',
      port: 3000,
      apiPrefix: '/api',
      apiVersion: 'v1',
      corsOrigin: ['http://localhost:4200'],
      corsCredentials: true,
      jsonBodyLimit: '1mb',
      swaggerEnabled: false,
      logLevel: 'silent',
      auth: {
        passwordSaltRounds: 10,
        accessSecret: 'prompt061-runtime-access-secret',
        refreshSecret: 'prompt061-runtime-refresh-secret',
        issuer: 'restaurant-api',
        audience: 'restaurant-web',
        accessTokenExpiresIn: '15m',
        refreshTokenExpiresIn: '30d',
      },
      database: { enabled: true, url, poolMax: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 },
      rateLimits: {
        enabled: false,
        login: { limit: 10, windowMs: 60000 },
        refresh: { limit: 20, windowMs: 60000 },
        passwordChange: { limit: 5, windowMs: 300000 },
        publicOrdering: { limit: 30, windowMs: 60000 },
        realtimeConnections: { limit: 20, windowMs: 60000 },
        realtimeSubscriptions: { limit: 30, windowMs: 60000 },
      },
    };
    databaseManager = createDatabaseManager(config.database);
    await databaseManager.authenticate();
    sequelize = databaseManager.connect()!;
    app = createApp({ config, databaseManager });
    const organizationA = await OrganizationModel.create({ name: 'Prompt 061 Runtime A', code: `R061-A-${uuid()}`, status: 'ACTIVE' });
    const workspaceA = await WorkspaceModel.create({ organizationId: organizationA.id, name: 'Runtime Workspace A', code: `R061-WA-${uuid()}`, status: 'ACTIVE' });
    const restaurantA = await RestaurantModel.create({
      workspaceId: workspaceA.id, name: 'Runtime Restaurant A', code: `R061-RA-${uuid()}`,
      legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US',
    });
    const outletA1 = await OutletModel.create({
      restaurantId: restaurantA.id, name: 'Runtime Outlet A1', code: `R061-A1-${uuid()}`,
      addressLine1: '1 Test Way', addressLine2: null, city: 'Test', state: null, country: 'US',
      postalCode: null, phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD',
    });
    const outletA2 = await OutletModel.create({
      restaurantId: restaurantA.id, name: 'Runtime Outlet A2', code: `R061-A2-${uuid()}`,
      addressLine1: '2 Test Way', addressLine2: null, city: 'Test', state: null, country: 'US',
      postalCode: null, phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD',
    });
    const organizationB = await OrganizationModel.create({ name: 'Prompt 061 Runtime B', code: `R061-B-${uuid()}`, status: 'ACTIVE' });
    const workspaceB = await WorkspaceModel.create({ organizationId: organizationB.id, name: 'Runtime Workspace B', code: `R061-WB-${uuid()}`, status: 'ACTIVE' });
    const restaurantB = await RestaurantModel.create({
      workspaceId: workspaceB.id, name: 'Runtime Restaurant B', code: `R061-RB-${uuid()}`,
      legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US',
    });
    const outletB1 = await OutletModel.create({
      restaurantId: restaurantB.id, name: 'Runtime Outlet B1', code: `R061-B1-${uuid()}`,
      addressLine1: '3 Test Way', addressLine2: null, city: 'Test', state: null, country: 'US',
      postalCode: null, phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD',
    });
    scopeA1 = { organizationId: organizationA.id, workspaceId: workspaceA.id, restaurantId: restaurantA.id, outletId: outletA1.id };
    scopeA2 = { ...scopeA1, outletId: outletA2.id };
    scopeB1 = { organizationId: organizationB.id, workspaceId: workspaceB.id, restaurantId: restaurantB.id, outletId: outletB1.id };
    for (const restaurantId of [restaurantA.id, restaurantB.id]) {
      await RestaurantSettingsModel.create({
        restaurantId,
        status: 'ACTIVE',
        currency: 'USD',
        timezone: 'UTC',
        locale: 'en-US',
        serviceConfiguration: { dineIn: true, takeaway: true, delivery: true, pickup: true },
        orderNumberConfiguration: { prefix: 'R061-', startingNumber: 1, resetFrequency: 'NEVER' },
        taxConfiguration: null,
      });
    }
    await OutletSettingsModel.bulkCreate([outletA1.id, outletA2.id, outletB1.id].map((outletId) => ({
      outletId,
      status: 'ACTIVE' as const,
      displayName: null,
      code: null,
      phone: null,
      email: null,
      description: null,
      currency: 'USD',
      timezone: 'UTC',
      openingTime: null,
      closingTime: null,
      capacity: null,
      defaultPreparationTime: null,
      receiptHeader: null,
      receiptFooter: null,
      address: null,
      businessHours: null,
      serviceConfiguration: { dineIn: true, takeaway: true, delivery: true, pickup: true },
      receiptConfiguration: null,
      orderNumberConfiguration: { prefix: 'R061-', startingNumber: 1, resetFrequency: 'NEVER' },
      kitchenConfiguration: null,
      qrConfiguration: null,
    })));

    const grants = await PermissionModel.findAll({ where: { code: { [Op.in]: permissions }, status: 'ACTIVE' } });
    if (grants.length !== permissions.length) throw new Error('Required migrated order and inventory permissions are missing.');
    const createOperator = async (scope: Scope, name: string, permissionCodes = permissions) => {
      const id = uuid();
      const email = `${name.toLowerCase()}-${id.slice(0, 8)}@example.com`;
      await UserModel.create({
        id,
        organizationId: scope.organizationId,
        email,
        firstName: 'Runtime',
        lastName: name,
        displayName: name,
        phone: null,
        passwordHash: await bcrypt.hash(password, 10),
        status: 'ACTIVE',
      });
      const role = await RoleModel.create({
        organizationId: scope.organizationId,
        name: `Prompt 061 ${name}`,
        code: `R061-${id.slice(0, 8)}`,
        description: 'Disposable Prompt 061 runtime role.',
        status: 'ACTIVE',
      });
      await RolePermissionModel.bulkCreate(grants
        .filter((permission) => permissionCodes.includes(permission.code))
        .map((permission) => ({ roleId: role.id, permissionId: permission.id })));
      await UserRoleAssignmentModel.create({ userId: id, roleId: role.id, scopeType: 'OUTLET', scopeId: scope.outletId });
      const login = await request(app).post('/api/v1/auth/login').send({ email, password });
      if (login.status !== 200) throw new Error(`Runtime operator login failed (${login.status}: ${login.body?.error?.code ?? 'unknown'} ${login.body?.error?.message ?? 'no message'} ${JSON.stringify(login.body?.error?.details ?? {})}).`);
      return login.body.data.accessToken as string;
    };
    tokenA1 = await createOperator(scopeA1, 'A1Operator');
    tokenA2 = await createOperator(scopeA2, 'A2Operator');
    tokenB1 = await createOperator(scopeB1, 'B1Operator');
    tokenRestricted = await createOperator(scopeA1, 'RestrictedOperator', []);
    tokenOrderOnly = await createOperator(
      scopeA1,
      'OrderOnlyOperator',
      permissions.filter((permission) => permission !== 'refunds.create.outlet'),
    );

    const categoryA = await InventoryCategoryModel.create({
      restaurantId: restaurantA.id, code: `R061-${uuid()}`, name: 'Runtime ingredients',
      description: null, status: 'ACTIVE',
    });
    const kg = await InventoryUnitModel.create({
      restaurantId: restaurantA.id, code: `R061-KG-${uuid()}`, name: 'Kilogram',
      symbol: 'kg', unitType: 'WEIGHT', baseUnitCode: null, conversionFactor: '1', precision: 6, status: 'ACTIVE',
    });
    const gram = await InventoryUnitModel.create({
      restaurantId: restaurantA.id, code: `R061-G-${uuid()}`, name: 'Gram',
      symbol: 'g', unitType: 'WEIGHT', baseUnitCode: kg.code, conversionFactor: '0.001', precision: 3, status: 'ACTIVE',
    });
    const piece = await InventoryUnitModel.create({
      restaurantId: restaurantA.id, code: `R061-EA-${uuid()}`, name: 'Each',
      symbol: 'piece', unitType: 'COUNT', baseUnitCode: null, conversionFactor: '1', precision: 0, status: 'ACTIVE',
    });
    kgUnitId = kg.id;
    gramUnitId = gram.id;
    pieceUnitId = piece.id;
    const addItem = async (name: string, unitId: string, stock: string) => {
      const item = await InventoryItemModel.create({
        restaurantId: restaurantA.id, outletId: null, categoryId: categoryA.id, unitId,
        sku: `R061-${uuid()}`, name, description: null, itemType: 'RAW_MATERIAL', status: 'ACTIVE',
        minimumStockLevel: '0', reorderLevel: '0', reorderQuantity: '1', maximumStockLevel: null,
        trackBatch: false, trackExpiry: false, isPerishable: false, defaultCost: '1', barcode: null,
      });
      for (const outletId of [outletA1.id, outletA2.id]) {
        await StockBalanceModel.create({
          inventoryItemId: item.id, outletId, quantityOnHand: stock, quantityReserved: '0',
          quantityAvailable: stock, averageCost: '1.25', lastMovementAt: null, version: 0,
        });
      }
      return item.id;
    };
    pattyId = await addItem('Patty', kg.id, '1');
    bunId = await addItem('Bun', piece.id, '20');
    cheeseId = await addItem('Cheese', kg.id, '0.5');
    flourId = await addItem('Flour', kg.id, '1');

    const addForeignItem = async () => {
      const category = await InventoryCategoryModel.create({
        restaurantId: restaurantB.id, code: `R061-${uuid()}`, name: 'Foreign ingredients',
        description: null, status: 'ACTIVE',
      });
      const unit = await InventoryUnitModel.create({
        restaurantId: restaurantB.id, code: `R061-KG-${uuid()}`, name: 'Kilogram',
        symbol: 'kg', unitType: 'WEIGHT', baseUnitCode: null, conversionFactor: '1', precision: 6, status: 'ACTIVE',
      });
      return createStockItem(restaurantB.id, 'Foreign Patty', `R061-${uuid()}`, unit.id, outletB1.id, '1');
    };
    await addForeignItem();
    burgerId = await createMenuItem(scopeA1, 'Burger');
    pizzaId = await createMenuItem(scopeA1, 'Pizza');
    coffeeId = await createMenuItem(scopeA1, 'Cold Coffee');
    recipes = createRecipeUseCases({ sequelize, audit: createAuditService(new SequelizeAuditLogRepository()) });
    await createRecipe(burgerId, scopeA1, [
      { inventoryItemId: pattyId, quantity: '150', unitId: gram.id, wastePercent: '10' },
      { inventoryItemId: bunId, quantity: '1', unitId: piece.id, wastePercent: '0' },
      { inventoryItemId: cheeseId, quantity: '50', unitId: gram.id, wastePercent: '0' },
    ], 'Burger v1');
    await createRecipe(pizzaId, scopeA1, [
      { inventoryItemId: cheeseId, quantity: '80', unitId: gram.id, wastePercent: '0' },
      { inventoryItemId: flourId, quantity: '250', unitId: gram.id, wastePercent: '0' },
    ], 'Pizza v1');
  });

  afterAll(async () => {
    if (databaseManager) await databaseManager.close();
  });

  it('applies the existing lifecycle and atomically records recipe, stock, movement, audit, and history evidence', async () => {
    const order = await readyOrder(scopeA1, tokenA1, [{ menuItemId: burgerId, quantity: 2 }]);
    expect((await currentBalance(pattyId, scopeA1.outletId)).quantityOnHand).toBe('1.000000');
    const completed = await finish(order.id, scopeA1, tokenA1);
    expect(completed.status).toBe(200);
    expect(completed.body.data.status).toBe('COMPLETED');

    expect((await currentBalance(pattyId, scopeA1.outletId)).quantityOnHand).toBe('0.670000');
    expect((await currentBalance(bunId, scopeA1.outletId)).quantityOnHand).toBe('18.000000');
    expect((await currentBalance(cheeseId, scopeA1.outletId)).quantityOnHand).toBe('0.400000');
    const header = await InventoryConsumptionModel.findOne({ where: { orderId: order.id } });
    expect(header).toEqual(expect.objectContaining({ restaurantId: scopeA1.restaurantId, outletId: scopeA1.outletId }));
    firstBurgerOrderId = order.id;
    firstBurgerConsumptionId = header!.id;
    const lines = await InventoryConsumptionLineModel.findAll({ where: { consumptionId: header!.id } });
    expect(lines).toHaveLength(3);
    expect(lines.find((line) => line.inventoryItemId === pattyId)).toEqual(expect.objectContaining({
      recipeVersion: 1,
      sourceQuantity: '150.000000',
      convertedQuantity: '330.000000',
      convertedUnitCode: expect.stringMatching(/^R061-G-/),
      consumedQuantity: '0.330000',
      consumedUnitCode: expect.stringMatching(/^R061-KG-/),
    }));
    const movements = await StockMovementModel.findAll({ where: { referenceType: 'ORDER', referenceId: order.id } });
    expect(movements).toHaveLength(3);
    expect(movements.map((movement) => movement.movementType)).toEqual(Array(3).fill('SALE_CONSUMPTION'));
    expect(movements.every((movement) => movement.idempotencyKey?.startsWith(`order:${order.id}:`))).toBe(true);
    const audit = await AuditLogModel.findOne({ where: { action: 'STOCK_CONSUMED_FOR_ORDER', resourceId: header!.id, status: 'SUCCESS' } });
    expect(audit).toEqual(expect.objectContaining({
      organizationId: scopeA1.organizationId,
      workspaceId: scopeA1.workspaceId,
      restaurantId: scopeA1.restaurantId,
      outletId: scopeA1.outletId,
      actorType: 'USER',
      actorUserId: header!.createdBy,
    }));
    expect(audit!.metadata).toEqual(expect.objectContaining({ orderId: order.id, inventoryItemCount: 3 }));

    const history = await request(app).get('/api/v1/inventory/consumptions?page=1&pageSize=10').set(headers(scopeA1, tokenA1));
    expect(history.status).toBe(200);
    expect(history.body.data.map((entry: { id: string }) => entry.id)).toContain(header!.id);
    const replay = await finish(order.id, scopeA1, tokenA1);
    expect(replay.status).toBe(400);
    expect(await InventoryConsumptionModel.count({ where: { orderId: order.id } })).toBe(1);
    expect(await StockMovementModel.count({ where: { referenceType: 'ORDER', referenceId: order.id, movementType: 'SALE_CONSUMPTION' } })).toBe(3);
    expect(await AuditLogModel.count({ where: { action: 'STOCK_CONSUMED_FOR_ORDER', resourceId: header!.id, status: 'SUCCESS' } })).toBe(1);
  });

  it('aggregates components across order lines and refuses missing recipes without partial writes', async () => {
    const order = await readyOrder(scopeA1, tokenA1, [
      { menuItemId: burgerId, quantity: 2 },
      { menuItemId: pizzaId, quantity: 1 },
    ]);
    const completed = await finish(order.id, scopeA1, tokenA1);
    expect(completed.status).toBe(200);
    const movements = await StockMovementModel.findAll({ where: { referenceType: 'ORDER', referenceId: order.id } });
    expect(movements).toHaveLength(4);
    const cheeseMovement = movements.find((movement) => movement.inventoryItemId === cheeseId);
    expect(cheeseMovement?.quantity).toBe('0.180000');

    const noRecipeOrder = await readyOrder(scopeA1, tokenA1, [{ menuItemId: coffeeId, quantity: 1 }]);
    const before = (await currentBalance(pattyId, scopeA1.outletId)).quantityOnHand;
    const rejected = await finish(noRecipeOrder.id, scopeA1, tokenA1);
    expect(rejected.status).toBe(409);
    expect((await OrderModel.findByPk(noRecipeOrder.id))?.status).toBe('READY');
    expect((await currentBalance(pattyId, scopeA1.outletId)).quantityOnHand).toBe(before);
    expect(await InventoryConsumptionModel.count({ where: { orderId: noRecipeOrder.id } })).toBe(0);
    expect(await StockMovementModel.count({ where: { referenceType: 'ORDER', referenceId: noRecipeOrder.id } })).toBe(0);
    expect(await AuditLogModel.count({ where: { action: 'STOCK_CONSUMED_FOR_ORDER', status: 'SUCCESS', metadata: { orderId: noRecipeOrder.id } } })).toBe(0);
  });

  it('rolls back insufficient and reserved-stock finalization', async () => {
    const pattyBalance = await currentBalance(pattyId, scopeA1.outletId);
    await pattyBalance.update({ quantityOnHand: '0.200000', quantityReserved: '0.000000', quantityAvailable: '0.200000' });
    const insufficient = await readyOrder(scopeA1, tokenA1, [{ menuItemId: burgerId, quantity: 2 }]);
    const insufficientResult = await finish(insufficient.id, scopeA1, tokenA1);
    expect(insufficientResult.status).toBe(409);
    expect((await currentBalance(pattyId, scopeA1.outletId)).quantityOnHand).toBe('0.200000');
    expect((await OrderModel.findByPk(insufficient.id))?.status).toBe('READY');
    expect(await InventoryConsumptionModel.count({ where: { orderId: insufficient.id } })).toBe(0);
    expect(await StockMovementModel.count({ where: { referenceType: 'ORDER', referenceId: insufficient.id } })).toBe(0);
    expect(await AuditLogModel.count({ where: { action: 'STOCK_CONSUMED_FOR_ORDER', status: 'SUCCESS', metadata: { orderId: insufficient.id } } })).toBe(0);

    await pattyBalance.reload();
    await pattyBalance.update({ quantityOnHand: '0.500000', quantityReserved: '0.350000', quantityAvailable: '0.150000' });
    const reserved = await readyOrder(scopeA1, tokenA1, [{ menuItemId: burgerId, quantity: 2 }]);
    const reservedResult = await finish(reserved.id, scopeA1, tokenA1);
    expect(reservedResult.status).toBe(409);
    expect(await currentBalance(pattyId, scopeA1.outletId)).toEqual(expect.objectContaining({
      quantityOnHand: '0.500000',
      quantityReserved: '0.350000',
      quantityAvailable: '0.150000',
    }));
    expect((await OrderModel.findByPk(reserved.id))?.status).toBe('READY');
    expect(await InventoryConsumptionModel.count({ where: { orderId: reserved.id } })).toBe(0);
    expect(await StockMovementModel.count({ where: { referenceType: 'ORDER', referenceId: reserved.id } })).toBe(0);
    expect(await AuditLogModel.count({ where: { action: 'STOCK_CONSUMED_FOR_ORDER', status: 'SUCCESS', metadata: { orderId: reserved.id } } })).toBe(0);
  });

  it('rolls back after balance mutation when movement persistence fails', async () => {
    const pattyBalance = await currentBalance(pattyId, scopeA1.outletId);
    await pattyBalance.update({ quantityOnHand: '1.000000', quantityReserved: '0.000000', quantityAvailable: '1.000000' });
    await (sequelize as Sequelize).query(`
      CREATE FUNCTION prompt061_fail_sale_movement() RETURNS trigger AS $$
      BEGIN
        IF NEW.movement_type = 'SALE_CONSUMPTION' THEN
          RAISE EXCEPTION 'Prompt 061 runtime injected movement failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
      CREATE TRIGGER prompt061_fail_sale_movement
        BEFORE INSERT ON stock_movements
        FOR EACH ROW EXECUTE FUNCTION prompt061_fail_sale_movement();
    `);
    try {
      const before = (await currentBalance(pattyId, scopeA1.outletId)).quantityOnHand;
      const order = await readyOrder(scopeA1, tokenA1, [{ menuItemId: burgerId, quantity: 2 }]);
      const response = await finish(order.id, scopeA1, tokenA1);
      expect(response.status).toBeGreaterThanOrEqual(500);
      expect((await currentBalance(pattyId, scopeA1.outletId)).quantityOnHand).toBe(before);
      expect((await OrderModel.findByPk(order.id))?.status).toBe('READY');
      expect(await InventoryConsumptionModel.count({ where: { orderId: order.id } })).toBe(0);
      expect(await StockMovementModel.count({ where: { referenceType: 'ORDER', referenceId: order.id } })).toBe(0);
      expect(await AuditLogModel.count({ where: { action: 'STOCK_CONSUMED_FOR_ORDER', status: 'SUCCESS', metadata: { orderId: order.id } } })).toBe(0);
    } finally {
      await sequelize.query('DROP TRIGGER IF EXISTS prompt061_fail_sale_movement ON stock_movements; DROP FUNCTION IF EXISTS prompt061_fail_sale_movement();');
    }
    const after = (await currentBalance(pattyId, scopeA1.outletId)).quantityOnHand;
    const normal = await readyOrder(scopeA1, tokenA1, [{ menuItemId: burgerId, quantity: 2 }]);
    expect((await finish(normal.id, scopeA1, tokenA1)).status).toBe(200);
    expect((await currentBalance(pattyId, scopeA1.outletId)).quantityOnHand).not.toBe(after);
  });

  it('serializes concurrent completions and enforces outlet and tenant history scope', async () => {
    const balance = await currentBalance(pattyId, scopeA1.outletId);
    await balance.update({ quantityOnHand: '0.500000', quantityReserved: '0.000000', quantityAvailable: '0.500000' });
    const orderA = await readyOrder(scopeA1, tokenA1, [{ menuItemId: burgerId, quantity: 2 }]);
    const orderB = await readyOrder(scopeA1, tokenA1, [{ menuItemId: burgerId, quantity: 2 }]);
    const results = await Promise.all([
      finish(orderA.id, scopeA1, tokenA1),
      finish(orderB.id, scopeA1, tokenA1),
    ]);
    expect(results.filter((result) => result.status === 200)).toHaveLength(1);
    expect(results.filter((result) => result.status !== 200)).toHaveLength(1);
    const concurrentOrders = await OrderModel.findAll({ where: { id: { [Op.in]: [orderA.id, orderB.id] } } });
    expect(concurrentOrders.map((order) => order.status).sort()).toEqual(['COMPLETED', 'READY']);
    expect((await currentBalance(pattyId, scopeA1.outletId)).quantityOnHand).toBe('0.170000');
    expect(await InventoryConsumptionModel.count({ where: { orderId: { [Op.in]: [orderA.id, orderB.id] } } })).toBe(1);

    const a1History = await request(app).get('/api/v1/inventory/consumptions').set(headers(scopeA1, tokenA1));
    const a2History = await request(app).get('/api/v1/inventory/consumptions').set(headers(scopeA2, tokenA2));
    const b1History = await request(app).get('/api/v1/inventory/consumptions').set(headers(scopeB1, tokenB1));
    expect(a1History.status).toBe(200);
    expect(a2History.status).toBe(200);
    expect(b1History.status).toBe(200);
    expect(a1History.body.data.length).toBeGreaterThan(0);
    expect(a2History.body.data).toHaveLength(0);
    expect(b1History.body.data).toHaveLength(0);
    const restricted = await request(app).get('/api/v1/inventory/consumptions').set(headers(scopeA1, tokenRestricted));
    expect(restricted.status).toBe(403);
    const unauthenticated = await request(app).get('/api/v1/inventory/consumptions');
    expect(unauthenticated.status).toBe(401);
    const crossOutletOrder = await request(app).get(`/api/v1/orders/${orderA.id}`).set(headers(scopeA2, tokenA2));
    expect([403, 404]).toContain(crossOutletOrder.status);
    const forgedContext = await request(app).get('/api/v1/inventory/consumptions')
      .set({ ...headers(scopeA1, tokenA1), 'X-Outlet-Id': scopeA2.outletId });
    expect([400, 403]).toContain(forgedContext.status);
  });

  it('exposes only application-level read routes for immutable consumption records', async () => {
    const response = await request(app).put('/api/v1/inventory/consumptions').set(headers(scopeA1, tokenA1)).send({});
    expect([404, 405]).toContain(response.status);
    const patch = await request(app).patch('/api/v1/inventory/consumptions').set(headers(scopeA1, tokenA1)).send({});
    expect([404, 405]).toContain(patch.status);
    const deletion = await request(app).delete('/api/v1/inventory/consumptions').set(headers(scopeA1, tokenA1));
    expect([404, 405]).toContain(deletion.status);
  });

  it('preserves Recipe v1 history after activating and consuming Recipe v2', async () => {
    const draft = await recipes.create({
      menuItemId: burgerId,
      name: 'Burger v2',
      description: null,
      yieldQuantity: '1',
      yieldUnitId: gramUnitId,
      components: [
        { inventoryItemId: pattyId, quantity: '140', unitId: gramUnitId, wastePercent: '10', notes: null },
        { inventoryItemId: bunId, quantity: '1', unitId: pieceUnitId, wastePercent: '0', notes: null },
        { inventoryItemId: cheeseId, quantity: '50', unitId: gramUnitId, wastePercent: '0', notes: null },
      ],
    }, { restaurantId: scopeA1.restaurantId, outletId: scopeA1.outletId }, {
      organizationId: scopeA1.organizationId,
      workspaceId: scopeA1.workspaceId,
      restaurantId: scopeA1.restaurantId,
      outletId: scopeA1.outletId,
      authenticatedUserId: null,
      sessionId: null,
      requestId: uuid(),
      ipAddress: null,
      userAgent: null,
    });
    const recipeV2 = await recipes.activate(draft.id, { restaurantId: scopeA1.restaurantId, outletId: scopeA1.outletId }, {
      organizationId: scopeA1.organizationId,
      workspaceId: scopeA1.workspaceId,
      restaurantId: scopeA1.restaurantId,
      outletId: scopeA1.outletId,
      authenticatedUserId: null,
      sessionId: null,
      requestId: uuid(),
      ipAddress: null,
      userAgent: null,
    });
    expect(recipeV2.version).toBe(2);

    const stockReset: Array<[string, string]> = [[pattyId, '1.000000'], [bunId, '20.000000'], [cheeseId, '0.500000']];
    for (const [inventoryItemId, quantity] of stockReset) {
      await (await currentBalance(inventoryItemId, scopeA1.outletId)).update({
        quantityOnHand: quantity,
        quantityReserved: '0.000000',
        quantityAvailable: quantity,
      });
    }
    const order = await readyOrder(scopeA1, tokenA1, [{ menuItemId: burgerId, quantity: 2 }]);
    const completed = await finish(order.id, scopeA1, tokenA1);
    expect(completed.status).toBe(200);
    const v2Header = await InventoryConsumptionModel.findOne({ where: { orderId: order.id } });
    const v2Patty = await InventoryConsumptionLineModel.findOne({
      where: { consumptionId: v2Header!.id, inventoryItemId: pattyId },
    });
    expect(v2Patty).toEqual(expect.objectContaining({ recipeVersion: 2, sourceQuantity: '140.000000', consumedQuantity: '0.308000' }));
    const v1Patty = await InventoryConsumptionLineModel.findOne({
      where: { consumptionId: firstBurgerConsumptionId, inventoryItemId: pattyId },
    });
    expect(v1Patty).toEqual(expect.objectContaining({ recipeVersion: 1, sourceQuantity: '150.000000', consumedQuantity: '0.330000' }));
    expect((await InventoryRecipeModel.findByPk(v1Patty!.recipeId))?.status).toBe('ARCHIVED');
    expect(await OrderModel.findByPk(firstBurgerOrderId)).toEqual(expect.objectContaining({ status: 'COMPLETED' }));
    const voidedV2 = await request(app).post(`/api/v1/orders/${order.id}/cancel`)
      .set(headers(scopeA1, tokenA1)).send({ toStatus: 'CANCELLED', reason: 'Verify v2 snapshot reversal' });
    expect(voidedV2.status).toBe(200);
    expect(voidedV2.body.data.status).toBe('VOIDED');
    const v2Reversal = await InventoryConsumptionReversalModel.findOne({ where: { consumptionId: v2Header!.id } });
    expect(v2Reversal).not.toBeNull();
    const v2ReversalLine = await InventoryConsumptionReversalLineModel.findOne({
      where: { reversalId: v2Reversal!.id, consumptionLineId: v2Patty!.id },
    });
    expect(v2ReversalLine?.reversedQuantity).toBe(v2Patty!.consumedQuantity);
  });

  it('voids through the authorized Order endpoint, preserves Recipe v1 history, and exposes the reversal chain', async () => {
    const canonicalOrder = await OrderModel.findByPk(firstBurgerOrderId);
    const actorUser = await UserModel.findOne({ where: { organizationId: scopeA1.organizationId, displayName: 'A1Operator' } });
    if (!canonicalOrder || !actorUser) throw new Error('Expected completed order and runtime operator.');
    const payment = await PaymentModel.create({
      organizationId: scopeA1.organizationId,
      workspaceId: scopeA1.workspaceId,
      restaurantId: scopeA1.restaurantId,
      outletId: scopeA1.outletId,
      orderId: firstBurgerOrderId,
      paymentNumber: `P064-${uuid()}`,
      status: 'CAPTURED',
      paymentMethod: 'CARD',
      currency: canonicalOrder.currency,
      amount: canonicalOrder.grandTotal,
      tipAmount: '0.00',
      totalAmount: canonicalOrder.grandTotal,
      receivedAmount: canonicalOrder.grandTotal,
      changeAmount: '0.00',
      reference: 'prompt-064-sandbox-reference',
      notes: 'Prompt 064 local manual-refund runtime fixture',
      processedAt: new Date(),
      createdByUserId: actorUser.id,
      updatedByUserId: actorUser.id,
    });
    const directVoid = await request(app).post(`/api/v1/orders/${firstBurgerOrderId}/status`)
      .set(headers(scopeA1, tokenA1)).send({ toStatus: 'VOIDED' });
    expect(directVoid.status).toBe(400);
    const missingRefundCapability = await request(app).post(`/api/v1/orders/${firstBurgerOrderId}/cancel`)
      .set(headers(scopeA1, tokenOrderOnly)).send({ toStatus: 'CANCELLED' });
    expect(missingRefundCapability.status).toBe(403);
    expect(await RefundModel.count({ where: { paymentId: payment.id } })).toBe(0);
    const wrongOutletCancel = await request(app).post(`/api/v1/orders/${firstBurgerOrderId}/cancel`)
      .set(headers(scopeA2, tokenA2)).send({ toStatus: 'CANCELLED' });
    const wrongTenantCancel = await request(app).post(`/api/v1/orders/${firstBurgerOrderId}/cancel`)
      .set(headers(scopeB1, tokenB1)).send({ toStatus: 'CANCELLED' });
    expect([403, 404]).toContain(wrongOutletCancel.status);
    expect([403, 404]).toContain(wrongTenantCancel.status);
    const unauthorizedCancel = await request(app).post(`/api/v1/orders/${firstBurgerOrderId}/cancel`)
      .set(headers(scopeA1, tokenRestricted)).send({ toStatus: 'CANCELLED' });
    expect(unauthorizedCancel.status).toBe(403);
    expect((await request(app).post(`/api/v1/orders/${firstBurgerOrderId}/cancel`).send({ toStatus: 'CANCELLED' })).status).toBe(401);
    const forgedOrganization = await request(app).post(`/api/v1/orders/${firstBurgerOrderId}/cancel`)
      .set({ ...headers(scopeA1, tokenA1), 'X-Organization-Id': scopeB1.organizationId }).send({ toStatus: 'CANCELLED' });
    const forgedWorkspace = await request(app).post(`/api/v1/orders/${firstBurgerOrderId}/cancel`)
      .set({ ...headers(scopeA1, tokenA1), 'X-Workspace-Id': scopeB1.workspaceId }).send({ toStatus: 'CANCELLED' });
    const forgedRestaurant = await request(app).post(`/api/v1/orders/${firstBurgerOrderId}/cancel`)
      .set({ ...headers(scopeA1, tokenA1), 'X-Restaurant-Id': scopeB1.restaurantId }).send({ toStatus: 'CANCELLED' });
    const forgedOutlet = await request(app).post(`/api/v1/orders/${firstBurgerOrderId}/cancel`)
      .set({ ...headers(scopeA1, tokenA1), 'X-Outlet-Id': scopeA2.outletId }).send({ toStatus: 'CANCELLED' });
    for (const forged of [forgedOrganization, forgedWorkspace, forgedRestaurant, forgedOutlet]) {
      expect([400, 403, 404]).toContain(forged.status);
    }
    expect(await OrderModel.findByPk(firstBurgerOrderId)).toEqual(expect.objectContaining({ status: 'COMPLETED' }));

    const operator = await UserModel.findOne({
      where: { organizationId: scopeA1.organizationId, lastName: 'A1Operator' },
    });
    const assignment = operator ? await UserRoleAssignmentModel.findOne({
      where: { userId: operator.id, scopeType: 'OUTLET', scopeId: scopeA1.outletId },
    }) : null;
    const refundPermission = await PermissionModel.findOne({
      where: { code: 'refunds.create.outlet', status: 'ACTIVE' },
    });
    if (!assignment || !refundPermission) throw new Error('Expected persisted operator refund capability for revocation acceptance.');
    const roleGrant = await RolePermissionModel.findOne({
      where: { roleId: assignment.roleId, permissionId: refundPermission.id },
    });
    if (!roleGrant) throw new Error('Expected the runtime operator refund capability grant.');
    await roleGrant.destroy();
    try {
      const revokedCapabilityVoid = await request(app).post(`/api/v1/orders/${firstBurgerOrderId}/cancel`)
        .set(headers(scopeA1, tokenA1)).send({ toStatus: 'CANCELLED', reason: 'Revoked refund capability check' });
      expect(revokedCapabilityVoid.status).toBe(403);
      expect(await OrderModel.findByPk(firstBurgerOrderId)).toEqual(expect.objectContaining({ status: 'COMPLETED' }));
      expect(await RefundModel.count({ where: { paymentId: payment.id } })).toBe(0);
    } finally {
      await roleGrant.restore();
    }

    const originalLines = await InventoryConsumptionLineModel.findAll({
      where: { consumptionId: firstBurgerConsumptionId },
      order: [['id', 'ASC']],
    });
    const before = new Map<string, number>();
    const beforeReserved = new Map<string, string>();
    for (const line of originalLines) {
      const balance = await currentBalance(line.inventoryItemId, scopeA1.outletId);
      before.set(line.inventoryItemId, Number(balance.quantityOnHand));
      beforeReserved.set(line.inventoryItemId, balance.quantityReserved);
    }
    const pattyBalance = await currentBalance(pattyId, scopeA1.outletId);
    await pattyBalance.update({ averageCost: '2.000000' });
    const cheeseBalance = await currentBalance(cheeseId, scopeA1.outletId);
    await cheeseBalance.update({ quantityReserved: '0.050000', quantityAvailable: '0.350000' });
    beforeReserved.set(cheeseId, '0.050000');
    const expectedPattyAverageCost = weightedAverageCost(
      pattyBalance.quantityOnHand,
      '2.000000',
      '0.330000',
      '1.250000',
    );
    const orderPaymentCountBefore = await OrderPaymentModel.count({ where: { orderId: firstBurgerOrderId } });
    const voided = await request(app).post(`/api/v1/orders/${firstBurgerOrderId}/cancel`)
      .set(headers(scopeA1, tokenA1)).send({ toStatus: 'CANCELLED', reason: 'Prompt 063 runtime void acceptance' });
    expect(voided.status).toBe(200);
    expect(voided.body.data.status).toBe('VOIDED');
    expect(voided.body.message).toBe('Order voided');
    expect(voided.body.data.financialDisposition).toEqual(expect.objectContaining({
      mode: 'MANUAL',
      totals: expect.objectContaining({
        pendingRefundAmount: Number(canonicalOrder.grandTotal).toString(),
        processedRefundAmount: '0',
        refundableAmount: '0',
      }),
    }));
    expect(voided.body.data.financialDisposition.payments).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: payment.id,
        status: 'CAPTURED',
        refunds: [expect.objectContaining({ status: 'PENDING', amount: payment.totalAmount })],
      }),
    ]));
    expect(voided.body.data.statusHistory).toEqual(expect.arrayContaining([
      expect.objectContaining({
        fromStatus: 'COMPLETED',
        toStatus: 'VOIDED',
        reason: 'Prompt 063 runtime void acceptance',
        metadata: expect.objectContaining({ inventoryReversalStatus: 'REVERSED' }),
      }),
    ]));
    const reversal = await InventoryConsumptionReversalModel.findOne({ where: { consumptionId: firstBurgerConsumptionId } });
    expect(reversal).not.toBeNull();
    if (!reversal) throw new Error('Expected void to persist an inventory consumption reversal.');
    expect(reversal.status).toBe('REVERSED');
    expect(await InventoryConsumptionReversalLineModel.count({ where: { reversalId: reversal.id } })).toBe(originalLines.length);
    expect(await InventoryConsumptionReversalModel.count({ where: { consumptionId: firstBurgerConsumptionId } })).toBe(1);
    const originalPattyLine = originalLines.find((line) => line.inventoryItemId === pattyId)!;
    await expect(originalPattyLine.update({ consumedQuantity: '0.999999' }))
      .rejects.toThrow('Inventory consumption history is immutable');
    await originalPattyLine.reload();
    expect(originalPattyLine.consumedQuantity).toBe('0.330000');
    await expect(reversal.update({ requestHash: '0'.repeat(64) }))
      .rejects.toThrow('Inventory consumption reversal history is immutable');
    for (const line of originalLines) {
      const balance = await currentBalance(line.inventoryItemId, scopeA1.outletId);
      expect(Number(balance.quantityOnHand))
        .toBeCloseTo(before.get(line.inventoryItemId)! + Number(line.consumedQuantity), 6);
      expect(balance.quantityReserved).toBe(beforeReserved.get(line.inventoryItemId));
      expect(Number(balance.quantityAvailable)).toBeCloseTo(
        Number(balance.quantityOnHand) - Number(balance.quantityReserved),
        6,
      );
    }
    expect((await currentBalance(pattyId, scopeA1.outletId)).averageCost).toBe(expectedPattyAverageCost);
    const reversalMovements = await StockMovementModel.findAll({
      where: { movementType: 'SALE_CONSUMPTION_REVERSAL', referenceId: reversal.id },
    });
    expect(reversalMovements).toHaveLength(3);
    expect(reversalMovements.every((movement) =>
      movement.referenceType === 'ORDER_CONSUMPTION_REVERSAL' &&
      movement.totalCost !== null &&
      movement.unitCost === '1.250000',
    )).toBe(true);
    expect(await AuditLogModel.count({
      where: {
        action: 'INVENTORY_SALE_CONSUMPTION_REVERSED',
        resourceId: reversal.id,
        status: 'SUCCESS',
        outletId: scopeA1.outletId,
      },
    })).toBe(1);
    const voidAudit = await AuditLogModel.findOne({
      where: { action: 'ORDER_VOIDED', resourceId: firstBurgerOrderId, status: 'SUCCESS', outletId: scopeA1.outletId },
    });
    expect(voidAudit?.metadata).toEqual(expect.objectContaining({
      fromStatus: 'COMPLETED',
      toStatus: 'VOIDED',
      reason: 'Prompt 063 runtime void acceptance',
      inventoryReversalId: reversal.id,
      inventoryReversalStatus: 'REVERSED',
    }));
    expect(await OrderStatusHistoryModel.count({
      where: { orderId: firstBurgerOrderId, fromStatus: 'COMPLETED', toStatus: 'VOIDED' },
    })).toBe(1);
    const pendingRefund = await RefundModel.findOne({ where: { paymentId: payment.id } });
    expect(pendingRefund).toEqual(expect.objectContaining({
      orderId: firstBurgerOrderId,
      status: 'PENDING',
      amount: payment.totalAmount,
    }));
    expect(await PaymentModel.findByPk(payment.id)).toEqual(expect.objectContaining({ status: 'CAPTURED' }));
    expect(await AuditLogModel.count({
      where: { action: 'REFUND_CREATED', resourceId: pendingRefund!.id, status: 'SUCCESS', outletId: scopeA1.outletId },
    })).toBe(1);
    expect(await OrderPaymentModel.count({ where: { orderId: firstBurgerOrderId } })).toBe(orderPaymentCountBefore);
    expect(await OrderModel.findByPk(firstBurgerOrderId)).toEqual(expect.objectContaining({ status: 'VOIDED' }));
    const duplicateVoid = await request(app).post(`/api/v1/orders/${firstBurgerOrderId}/cancel`)
      .set(headers(scopeA1, tokenA1)).send({ toStatus: 'CANCELLED', reason: 'duplicate attempt' });
    expect(duplicateVoid.status).toBe(400);
    expect(await RefundModel.count({ where: { paymentId: payment.id } })).toBe(1);
    expect(await InventoryConsumptionReversalModel.count({ where: { consumptionId: firstBurgerConsumptionId } })).toBe(1);
    expect(await AuditLogModel.count({
      where: { action: 'ORDER_VOIDED', resourceId: firstBurgerOrderId, status: 'SUCCESS', outletId: scopeA1.outletId },
    })).toBe(1);

    const history = await request(app).get('/api/v1/inventory/consumptions?page=1&pageSize=100')
      .set(headers(scopeA1, tokenA1));
    expect(history.status).toBe(200);
    const historyEntry = history.body.data.find((entry: { id: string }) => entry.id === firstBurgerConsumptionId);
    expect(historyEntry.reversal).toEqual(expect.objectContaining({
      id: reversal.id,
      status: 'REVERSED',
      lines: expect.arrayContaining([expect.objectContaining({ reversedQuantity: '0.330000' })]),
    }));
    const otherOutletHistory = await request(app).get('/api/v1/inventory/consumptions?page=1&pageSize=100')
      .set(headers(scopeA2, tokenA2));
    const otherTenantHistory = await request(app).get('/api/v1/inventory/consumptions?page=1&pageSize=100')
      .set(headers(scopeB1, tokenB1));
    expect(otherOutletHistory.body.data.map((entry: { id: string }) => entry.id)).not.toContain(firstBurgerConsumptionId);
    expect(otherTenantHistory.body.data.map((entry: { id: string }) => entry.id)).not.toContain(firstBurgerConsumptionId);
    const duplicate = sequelize.transaction((transaction) =>
      createOrderConsumptionReversal(createAuditService(new SequelizeAuditLogRepository()))(
        firstBurgerOrderId,
        { ...scopeA1, requestId: uuid() },
        transaction,
      ));
    await expect(duplicate).rejects.toMatchObject({ status: 409 });
    expect(await InventoryConsumptionReversalModel.count({ where: { consumptionId: firstBurgerConsumptionId } })).toBe(1);
  });

  it('voids a legacy completed order without consumption and records NOT_APPLICABLE', async () => {
    const order = await createOrder(scopeA1, tokenA1, [{ menuItemId: burgerId, quantity: 1 }]);
    await OrderModel.update({ status: 'COMPLETED', completedAt: new Date() }, { where: { id: order.id } });
    expect(await InventoryConsumptionModel.findOne({ where: { orderId: order.id } })).toBeNull();

    const response = await request(app).post(`/api/v1/orders/${order.id}/cancel`)
      .set(headers(scopeA1, tokenA1)).send({ toStatus: 'CANCELLED', reason: 'Legacy order without consumption' });

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('VOIDED');
    expect(await InventoryConsumptionReversalModel.count({ where: { orderId: order.id } })).toBe(0);
    expect(await OrderStatusHistoryModel.findOne({
      where: { orderId: order.id, fromStatus: 'COMPLETED', toStatus: 'VOIDED' },
    })).toEqual(expect.objectContaining({
      metadata: expect.objectContaining({ inventoryReversalId: null, inventoryReversalStatus: 'NOT_APPLICABLE' }),
    }));
    const audit = await AuditLogModel.findOne({
      where: { action: 'ORDER_VOIDED', resourceId: order.id, status: 'SUCCESS', outletId: scopeA1.outletId },
    });
    expect(audit?.metadata).toEqual(expect.objectContaining({
      inventoryReversalId: null,
      inventoryReversalStatus: 'NOT_APPLICABLE',
    }));
  });

  it('serializes concurrent authorized voids so only one reversal ledger is created', async () => {
    const reversalMovementCountBefore = await StockMovementModel.count({
      where: { movementType: 'SALE_CONSUMPTION_REVERSAL', referenceType: 'ORDER_CONSUMPTION_REVERSAL' },
    });
    for (const [itemId, quantity] of [[pattyId, '1.000000'], [bunId, '20.000000'], [cheeseId, '0.500000']]) {
      await (await currentBalance(itemId, scopeA1.outletId)).update({
        quantityOnHand: quantity, quantityReserved: '0.000000', quantityAvailable: quantity,
      });
    }
    const order = await readyOrder(scopeA1, tokenA1, [{ menuItemId: burgerId, quantity: 2 }]);
    expect((await finish(order.id, scopeA1, tokenA1)).status).toBe(200);
    const attempts = await Promise.all([
      request(app).post(`/api/v1/orders/${order.id}/cancel`).set(headers(scopeA1, tokenA1)).send({ toStatus: 'CANCELLED' }),
      request(app).post(`/api/v1/orders/${order.id}/cancel`).set(headers(scopeA1, tokenA1)).send({ toStatus: 'CANCELLED' }),
    ]);
    expect(attempts.map((attempt) => attempt.status).sort()).toEqual([200, 400]);
    const consumption = await InventoryConsumptionModel.findOne({ where: { orderId: order.id } });
    expect(await InventoryConsumptionReversalModel.count({ where: { consumptionId: consumption!.id } })).toBe(1);
    expect(await OrderModel.findByPk(order.id)).toEqual(expect.objectContaining({ status: 'VOIDED' }));
    expect(await AuditLogModel.count({ where: { action: 'ORDER_VOIDED', resourceId: order.id, status: 'SUCCESS' } })).toBe(1);
    expect(await StockMovementModel.count({
      where: { movementType: 'SALE_CONSUMPTION_REVERSAL', referenceType: 'ORDER_CONSUMPTION_REVERSAL' },
    })).toBe(reversalMovementCountBefore + 3);
  });

  it('aggregates restored stock movements while preserving each source line', async () => {
    for (const [itemId, quantity] of [
      [pattyId, '2.000000'],
      [bunId, '20.000000'],
      [cheeseId, '1.000000'],
      [flourId, '2.000000'],
    ]) {
      await (await currentBalance(itemId, scopeA1.outletId)).update({
        quantityOnHand: quantity,
        quantityReserved: itemId === cheeseId ? '0.050000' : '0.000000',
        quantityAvailable: itemId === cheeseId ? '0.950000' : quantity,
      });
    }
    const order = await readyOrder(scopeA1, tokenA1, [
      { menuItemId: burgerId, quantity: 2 },
      { menuItemId: pizzaId, quantity: 1 },
    ]);
    expect((await finish(order.id, scopeA1, tokenA1)).status).toBe(200);
    const consumption = await InventoryConsumptionModel.findOne({ where: { orderId: order.id } });
    const cheeseSourceLines = await InventoryConsumptionLineModel.findAll({
      where: { consumptionId: consumption!.id, inventoryItemId: cheeseId },
    });
    expect(cheeseSourceLines).toHaveLength(2);
    const voided = await request(app).post(`/api/v1/orders/${order.id}/cancel`)
      .set(headers(scopeA1, tokenA1)).send({ toStatus: 'CANCELLED' });
    expect(voided.status).toBe(200);
    const reversal = await InventoryConsumptionReversalModel.findOne({ where: { consumptionId: consumption!.id } });
    expect(reversal).not.toBeNull();
    if (!reversal) throw new Error('Expected multi-item void to persist inventory reversal.');
    const restoredCheeseLines = await InventoryConsumptionReversalLineModel.findAll({
      where: { reversalId: reversal.id, inventoryItemId: cheeseId },
    });
    expect(restoredCheeseLines).toHaveLength(2);
    expect(restoredCheeseLines.map((line) => line.consumptionLineId).sort())
      .toEqual(cheeseSourceLines.map((line) => line.id).sort());
    const cheeseMovements = await StockMovementModel.findAll({
      where: {
        movementType: 'SALE_CONSUMPTION_REVERSAL',
        referenceType: 'ORDER_CONSUMPTION_REVERSAL',
        referenceId: reversal.id,
        inventoryItemId: cheeseId,
      },
    });
    expect(cheeseMovements).toHaveLength(1);
    expect(cheeseMovements[0].quantity).toBe('0.180000');
    const restoredCheeseBalance = await currentBalance(cheeseId, scopeA1.outletId);
    expect(restoredCheeseBalance.quantityReserved).toBe('0.050000');
    expect(restoredCheeseBalance.quantityOnHand).toBe('1.000000');
    expect(restoredCheeseBalance.quantityAvailable).toBe('0.950000');
  });

  it('rejects a caller with a different outlet scope before writing reversal records', async () => {
    for (const [itemId, quantity] of [[pattyId, '1.000000'], [bunId, '20.000000'], [cheeseId, '0.500000']]) {
      await (await currentBalance(itemId, scopeA1.outletId)).update({
        quantityOnHand: quantity, quantityReserved: '0.000000', quantityAvailable: quantity,
      });
    }
    const order = await readyOrder(scopeA1, tokenA1, [{ menuItemId: burgerId, quantity: 2 }]);
    expect((await finish(order.id, scopeA1, tokenA1)).status).toBe(200);
    const consumption = await InventoryConsumptionModel.findOne({ where: { orderId: order.id } });
    const reverse = createOrderConsumptionReversal(createAuditService(new SequelizeAuditLogRepository()));
    for (const mismatchedScope of [scopeA2, scopeB1]) {
      await expect(sequelize.transaction(async (transaction) => {
        await OrderModel.update({ status: 'CANCELLED' }, { where: { id: order.id }, transaction });
        return reverse(order.id, { ...mismatchedScope, requestId: uuid() }, transaction);
      })).rejects.toMatchObject({ status: 403 });
    }
    expect(await OrderModel.findByPk(order.id)).toEqual(expect.objectContaining({ status: 'COMPLETED' }));
    expect(await InventoryConsumptionReversalModel.count({ where: { consumptionId: consumption!.id } })).toBe(0);
  });

  it('rolls back completed-order void and all reversal writes when movement insertion fails, then retries', async () => {
    const reversalMovementCountBefore = await StockMovementModel.count({
      where: { movementType: 'SALE_CONSUMPTION_REVERSAL', referenceType: 'ORDER_CONSUMPTION_REVERSAL' },
    });
    for (const [itemId, quantity] of [[pattyId, '1.000000'], [bunId, '20.000000'], [cheeseId, '0.500000']]) {
      await (await currentBalance(itemId, scopeA1.outletId)).update({
        quantityOnHand: quantity, quantityReserved: '0.000000', quantityAvailable: quantity,
      });
    }
    const order = await readyOrder(scopeA1, tokenA1, [{ menuItemId: burgerId, quantity: 2 }]);
    expect((await finish(order.id, scopeA1, tokenA1)).status).toBe(200);
    const consumption = await InventoryConsumptionModel.findOne({ where: { orderId: order.id } });
    const lines = await InventoryConsumptionLineModel.findAll({ where: { consumptionId: consumption!.id } });
    const before = new Map<string, string>();
    for (const line of lines) before.set(line.inventoryItemId, (await currentBalance(line.inventoryItemId, scopeA1.outletId)).quantityOnHand);
    const reversalLineCountBefore = await InventoryConsumptionReversalLineModel.count();
    const reversalAuditCountBefore = await AuditLogModel.count({
      where: { action: 'INVENTORY_SALE_CONSUMPTION_REVERSED', outletId: scopeA1.outletId },
    });
    const orderVoidAuditCountBefore = await AuditLogModel.count({
      where: { action: 'ORDER_VOIDED', outletId: scopeA1.outletId },
    });
    await sequelize.query(`
      CREATE FUNCTION prompt062_fail_reversal_movement() RETURNS trigger AS $$
      BEGIN
        IF NEW.movement_type = 'SALE_CONSUMPTION_REVERSAL' THEN
          RAISE EXCEPTION 'Prompt 062 runtime injected reversal movement failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
      CREATE TRIGGER prompt062_fail_reversal_movement
        BEFORE INSERT ON stock_movements
        FOR EACH ROW EXECUTE FUNCTION prompt062_fail_reversal_movement();
    `);
    try {
      const failedVoid = await request(app).post(`/api/v1/orders/${order.id}/cancel`)
        .set(headers(scopeA1, tokenA1)).send({ toStatus: 'CANCELLED', reason: 'Injected reversal failure' });
      expect(failedVoid.status).toBeGreaterThanOrEqual(500);
    } finally {
      await sequelize.query('DROP TRIGGER IF EXISTS prompt062_fail_reversal_movement ON stock_movements; DROP FUNCTION IF EXISTS prompt062_fail_reversal_movement();');
    }
    expect(await OrderModel.findByPk(order.id)).toEqual(expect.objectContaining({ status: 'COMPLETED' }));
    for (const [itemId, quantity] of before) {
      expect((await currentBalance(itemId, scopeA1.outletId)).quantityOnHand).toBe(quantity);
    }
    expect(await InventoryConsumptionReversalModel.count({ where: { consumptionId: consumption!.id } })).toBe(0);
    expect(await InventoryConsumptionReversalLineModel.count()).toBe(reversalLineCountBefore);
    expect(await StockMovementModel.count({
      where: { movementType: 'SALE_CONSUMPTION_REVERSAL', referenceType: 'ORDER_CONSUMPTION_REVERSAL' },
    })).toBe(reversalMovementCountBefore);
    expect(await AuditLogModel.count({
      where: { action: 'INVENTORY_SALE_CONSUMPTION_REVERSED', outletId: scopeA1.outletId },
    })).toBe(reversalAuditCountBefore);
    expect(await AuditLogModel.count({
      where: { action: 'ORDER_VOIDED', outletId: scopeA1.outletId },
    })).toBe(orderVoidAuditCountBefore);
    const retry = await request(app).post(`/api/v1/orders/${order.id}/cancel`)
      .set(headers(scopeA1, tokenA1)).send({ toStatus: 'CANCELLED', reason: 'Retry after failure removal' });
    expect(retry.status).toBe(200);
    expect(retry.body.data.status).toBe('VOIDED');
    expect(await InventoryConsumptionReversalModel.count({ where: { consumptionId: consumption!.id } })).toBe(1);
    expect(await OrderStatusHistoryModel.count({
      where: { orderId: order.id, fromStatus: 'COMPLETED', toStatus: 'VOIDED' },
    })).toBe(1);
    expect(await AuditLogModel.count({ where: { action: 'ORDER_VOIDED', resourceId: order.id, status: 'SUCCESS' } })).toBe(1);
    expect(await StockMovementModel.count({
      where: { movementType: 'SALE_CONSUMPTION_REVERSAL', referenceType: 'ORDER_CONSUMPTION_REVERSAL' },
    })).toBe(reversalMovementCountBefore + 3);
  });

  it('refuses migration rollback while reversal movement data exists', async () => {
    const reversalCount = await StockMovementModel.count({ where: { movementType: 'SALE_CONSUMPTION_REVERSAL' } });
    expect(reversalCount).toBeGreaterThan(0);
    await expect(inventoryConsumptionReversalsDown(sequelize.getQueryInterface()))
      .rejects.toThrow('Cannot roll back inventory consumption reversal migration while reversal movements exist');
    expect(await InventoryConsumptionReversalModel.count()).toBeGreaterThan(0);
    expect(await StockMovementModel.count({ where: { movementType: 'SALE_CONSUMPTION_REVERSAL' } })).toBe(reversalCount);
  });
});
