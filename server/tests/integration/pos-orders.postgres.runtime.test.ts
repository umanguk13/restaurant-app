import bcrypt from 'bcryptjs';
import request from 'supertest';
import { randomUUID } from 'crypto';
import { Sequelize } from 'sequelize';
import { createApp } from '../../src/app';
import { AppConfig } from '../../src/config/app.config';
import { createDatabaseConfig } from '../../src/config/database.config';
import { createDatabaseManager, DatabaseManager } from '../../src/infrastructure/database/sequelize';
import { AuditLogModel } from '../../src/modules/audit/infrastructure/models';
import {
  PermissionModel,
  RoleModel,
  RolePermissionModel,
  UserModel,
  UserRoleAssignmentModel,
} from '../../src/modules/access/infrastructure/models';
import {
  MenuCategoryModel,
  MenuItemAvailabilityModel,
  MenuItemModel,
  MenuItemPriceModel,
  MenuModel,
} from '../../src/modules/catalog/infrastructure/models';
import {
  KitchenModel,
  KitchenStationModel,
  KotItemModel,
  KotIdempotencyKeyModel,
  KotItemStatusHistoryModel,
  KotModel,
  KotStatusHistoryModel,
} from '../../src/modules/kitchen/infrastructure/models';
import {
  OrderIdempotencyKeyModel,
  OrderItemModel,
  OrderModel,
  OrderStatusHistoryModel,
} from '../../src/modules/orders/infrastructure/models';
import {
  OutletSettingsModel,
  RestaurantSettingsModel,
} from '../../src/modules/restaurant-admin/infrastructure/models';
import {
  OrganizationModel,
  OutletModel,
  RestaurantModel,
  WorkspaceModel,
} from '../../src/modules/tenancy/infrastructure/models';

const describeIfRuntime = process.env.POS_ORDERS_RUNTIME === '1' ? describe : describe.skip;
const password = 'Prompt053-Local-Acceptance!';
const permissions = [
  'orders.read.outlet',
  'orders.create.outlet',
  'orders.place.outlet',
  'menu-items.read.outlet',
  'kitchen.read.restaurant',
  'kitchen-stations.read.outlet',
  'kot.read.outlet',
  'kot.create.outlet',
  'kot.transition.outlet',
  'kot-items.transition.outlet',
  'kot.void.outlet',
];

const ids = {
  organizationA: randomUUID(),
  workspaceA: randomUUID(),
  workspaceA2: randomUUID(),
  restaurantA: randomUUID(),
  restaurantA2: randomUUID(),
  restaurantA3: randomUUID(),
  outletA1: randomUUID(),
  outletA2: randomUUID(),
  outletA3: randomUUID(),
  outletA4: randomUUID(),
  organizationB: randomUUID(),
  workspaceB: randomUUID(),
  restaurantB: randomUUID(),
  outletB1: randomUUID(),
};

const users = {
  outletA1: { id: randomUUID(), roleId: randomUUID(), email: 'pos-a1@acceptance.example.com' },
  outletA2: { id: randomUUID(), roleId: randomUUID(), email: 'pos-a2@acceptance.example.com' },
  restricted: { id: randomUUID(), roleId: randomUUID(), email: 'pos-restricted@acceptance.example.com' },
  organizationB: { id: randomUUID(), roleId: randomUUID(), email: 'pos-b1@acceptance.example.com' },
};

interface OrderContext {
  organizationId: string;
  workspaceId: string;
  restaurantId: string;
  outletId: string;
}

function config(): AppConfig {
  return {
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
      accessSecret: 'prompt053-pos-runtime-access-secret',
      refreshSecret: 'prompt053-pos-runtime-refresh-secret',
      issuer: 'restaurant-api',
      audience: 'restaurant-web',
      accessTokenExpiresIn: '15m',
      refreshTokenExpiresIn: '30d',
    },
    database: createDatabaseConfig(process.env),
  };
}

function contextHeaders(context: OrderContext): Record<string, string> {
  return {
    'X-Organization-Id': context.organizationId,
    'X-Workspace-Id': context.workspaceId,
    'X-Restaurant-Id': context.restaurantId,
    'X-Outlet-Id': context.outletId,
  };
}

function createOrderBody(context: OrderContext, menuItemId: string, quantity = 2) {
  return {
    ...context,
    orderType: 'DINE_IN',
    source: 'POS',
    items: [{ menuItemId, quantity }],
    discounts: [],
    payments: [],
  };
}

describeIfRuntime('Prompt 053 POS → Orders PostgreSQL runtime acceptance', () => {
  jest.setTimeout(120_000);

  let manager: DatabaseManager;
  let sequelize: Sequelize;
  let app: ReturnType<typeof createApp>;
  let tokenA1: string;
  let tokenA2: string;
  let tokenRestricted: string;
  let tokenB1: string;
  let menuItemA: string;
  let unavailableItemA: string;
  let menuItemA2: string;
  let menuItemA3: string;
  let menuItemB: string;
  let placedOrderIdA1: string;
  let placedOrderItemIdA1: string;

  const contextA1: OrderContext = {
    organizationId: ids.organizationA,
    workspaceId: ids.workspaceA,
    restaurantId: ids.restaurantA,
    outletId: ids.outletA1,
  };
  const contextA2: OrderContext = { ...contextA1, outletId: ids.outletA2 };
  const contextRestaurantA2: OrderContext = {
    organizationId: ids.organizationA,
    workspaceId: ids.workspaceA,
    restaurantId: ids.restaurantA2,
    outletId: ids.outletA3,
  };
  const contextWorkspaceA2: OrderContext = {
    organizationId: ids.organizationA,
    workspaceId: ids.workspaceA2,
    restaurantId: ids.restaurantA3,
    outletId: ids.outletA4,
  };
  const contextB1: OrderContext = {
    organizationId: ids.organizationB,
    workspaceId: ids.workspaceB,
    restaurantId: ids.restaurantB,
    outletId: ids.outletB1,
  };

  beforeAll(async () => {
    const runtimeConfig = config();
    if (!runtimeConfig.database.enabled) {
      throw new Error('POS Orders runtime acceptance requires a fresh configured PostgreSQL database.');
    }
    manager = createDatabaseManager(runtimeConfig.database);
    await manager.authenticate();
    sequelize = manager.connect()!;
    app = createApp({ config: runtimeConfig, databaseManager: manager });
    await seedFixture(sequelize);
    tokenA1 = await login(users.outletA1.email);
    tokenA2 = await login(users.outletA2.email);
    tokenRestricted = await login(users.restricted.email);
    tokenB1 = await login(users.organizationB.email);
  });

  afterAll(async () => {
    if (manager) await manager.close();
  });

  it('lists products according to the authenticated outlet availability and denies unavailable items at order creation', async () => {
    const response = await request(app)
      .get(`/api/v1/menu-items?restaurantId=${ids.restaurantA}&status=ACTIVE&isAvailable=true&page=1&pageSize=100`)
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}` });

    expect(response.status).toBe(200);
    expect(response.body.data.map((item: { id: string }) => item.id)).toContain(menuItemA);
    expect(response.body.data.map((item: { id: string }) => item.id)).not.toContain(unavailableItemA);

    const unavailable = await request(app)
      .post('/api/v1/orders')
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}`, 'Idempotency-Key': randomUUID() })
      .send(createOrderBody(contextA1, unavailableItemA));
    expect(unavailable.status).toBe(400);
    expect(unavailable.body.error.code).toBe('VALIDATION_ERROR');
    expect(await OrderModel.count({ where: { outletId: ids.outletA1 } })).toBe(0);
  });

  it('creates a context-bound order, replays an identical idempotent request, and persists one order with audit', async () => {
    const key = randomUUID();
    const body = createOrderBody(contextA1, menuItemA);
    const first = await request(app)
      .post('/api/v1/orders')
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}`, 'Idempotency-Key': key })
      .send(body);
    expect(first.status).toBe(201);
    expect(first.body.data).toEqual(expect.objectContaining({
      organizationId: ids.organizationA,
      workspaceId: ids.workspaceA,
      restaurantId: ids.restaurantA,
      outletId: ids.outletA1,
      status: 'DRAFT',
      source: 'POS',
      subtotal: '25.00',
      grandTotal: '25.00',
    }));
    expect(first.body.data.items).toHaveLength(1);
    expect(first.body.data.items[0]).toEqual(expect.objectContaining({
      menuItemId: menuItemA,
      quantity: 2,
      unitPrice: '12.50',
      lineTotal: '25.00',
    }));
    placedOrderIdA1 = first.body.data.id;
    placedOrderItemIdA1 = first.body.data.items[0].id;

    const replay = await request(app)
      .post('/api/v1/orders')
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}`, 'Idempotency-Key': key })
      .send(body);
    expect(replay.status).toBe(201);
    expect(replay.body.data.id).toBe(first.body.data.id);

    const conflict = await request(app)
      .post('/api/v1/orders')
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}`, 'Idempotency-Key': key })
      .send(createOrderBody(contextA1, menuItemA, 3));
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('RESOURCE_CONFLICT');

    expect(await OrderModel.count({ where: { outletId: ids.outletA1 } })).toBe(1);
    expect(await OrderItemModel.count({ where: { orderId: first.body.data.id } })).toBe(1);
    expect(await OrderIdempotencyKeyModel.count({
      where: { restaurantId: ids.restaurantA, outletId: ids.outletA1, idempotencyKey: key },
    })).toBe(1);
    expect(await AuditLogModel.count({
      where: { action: 'ORDER_CREATED', resourceId: first.body.data.id, status: 'SUCCESS' },
    })).toBe(1);

    const placed = await request(app)
      .post(`/api/v1/orders/${first.body.data.id}/place`)
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}` })
      .send({});
    expect(placed.status).toBe(200);
    expect(placed.body.data.status).toBe('PLACED');
    expect(await OrderStatusHistoryModel.count({
      where: { orderId: first.body.data.id, fromStatus: 'DRAFT', toStatus: 'PLACED' },
    })).toBe(1);
    expect(await AuditLogModel.count({
      where: {
        action: 'ORDER_PLACED',
        domain: 'ORDER',
        status: 'SUCCESS',
        actorUserId: users.outletA1.id,
        resourceId: first.body.data.id,
      },
    })).toBe(1);
  });

  it('authorizes outlet A2 users while denying A1 attempts across outlet, restaurant, workspace, organization, body, and capability scopes', async () => {
    const allowedA2 = await request(app)
      .post('/api/v1/orders')
      .set({ ...contextHeaders(contextA2), Authorization: `Bearer ${tokenA2}`, 'Idempotency-Key': randomUUID() })
      .send(createOrderBody(contextA2, menuItemA));
    expect(allowedA2.status).toBe(201);
    expect(allowedA2.body.data.outletId).toBe(ids.outletA2);

    const before = await OrderModel.count();
    const attempts = [
      { context: contextA2, item: menuItemA },
      { context: contextRestaurantA2, item: menuItemA2 },
      { context: contextWorkspaceA2, item: menuItemA3 },
      { context: contextB1, item: menuItemB },
    ];
    for (const attempt of attempts) {
      const response = await request(app)
        .post('/api/v1/orders')
        .set({
          ...contextHeaders(attempt.context),
          Authorization: `Bearer ${tokenA1}`,
          'Idempotency-Key': randomUUID(),
        })
        .send(createOrderBody(attempt.context, attempt.item));
      expect(response.status).toBe(403);
    }

    const forgedBody = await request(app)
      .post('/api/v1/orders')
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}`, 'Idempotency-Key': randomUUID() })
      .send(createOrderBody(contextB1, menuItemB));
    expect(forgedBody.status).toBe(403);

    const noCreateCapability = await request(app)
      .post('/api/v1/orders')
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenRestricted}`, 'Idempotency-Key': randomUUID() })
      .send(createOrderBody(contextA1, menuItemA));
    expect(noCreateCapability.status).toBe(403);
    expect(await OrderModel.count()).toBe(before);
    for (const scopeId of [ids.outletA2, ids.outletA3, ids.outletA4]) {
      expect(await AuditLogModel.count({
        where: {
          action: 'AUTHORIZATION_DENIED',
          domain: 'AUTHORIZATION',
          status: 'DENIED',
          actorUserId: users.outletA1.id,
          scopeId,
        },
      })).toBeGreaterThan(0);
    }
    expect(await AuditLogModel.count({
      where: {
        action: 'AUTHORIZATION_DENIED',
        domain: 'AUTHORIZATION',
        status: 'DENIED',
        actorUserId: users.restricted.id,
        scopeId: ids.outletA1,
      },
    })).toBeGreaterThan(0);
  });

  it('rejects cross-outlet order reads and confirms outlet-specific listing', async () => {
    const listA1 = await request(app)
      .get(`/api/v1/orders?restaurantId=${ids.restaurantA}&outletId=${ids.outletA1}`)
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}` });
    expect(listA1.status).toBe(200);
    expect(listA1.body.data.every((order: { outletId: string }) => order.outletId === ids.outletA1)).toBe(true);

    const a1Order = listA1.body.data[0];
    const crossOutletRead = await request(app)
      .get(`/api/v1/orders/${a1Order.id}`)
      .set({ ...contextHeaders(contextA2), Authorization: `Bearer ${tokenA2}` });
    expect(crossOutletRead.status).toBe(404);
  });

  it('creates and advances real outlet KOTs and prevents a forged outlet filter from widening queue reads', async () => {
    const kitchenA1 = randomUUID();
    const stationA1 = randomUUID();
    const kitchenA2 = randomUUID();
    const stationA2 = randomUUID();
    await createKitchenFixture(contextA1, kitchenA1, stationA1, 'A1');
    await createKitchenFixture(contextA2, kitchenA2, stationA2, 'A2');

    const kitchenListA1 = await request(app)
      .get(`/api/v1/kitchens?restaurantId=${ids.restaurantA}`)
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}` });
    expect(kitchenListA1.status).toBe(200);
    expect(kitchenListA1.body.data.map((kitchen: { id: string }) => kitchen.id)).toContain(kitchenA1);

    const stationListA1 = await request(app)
      .get(`/api/v1/kitchens/${kitchenA1}/stations`)
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}` });
    expect(stationListA1.status).toBe(200);
    expect(stationListA1.body.data.map((station: { id: string }) => station.id)).toContain(stationA1);

    const orderA2Response = await request(app)
      .post('/api/v1/orders')
      .set({ ...contextHeaders(contextA2), Authorization: `Bearer ${tokenA2}`, 'Idempotency-Key': randomUUID() })
      .send(createOrderBody(contextA2, menuItemA));
    expect(orderA2Response.status).toBe(201);
    const orderA2 = orderA2Response.body.data;
    const placedA2 = await request(app)
      .post(`/api/v1/orders/${orderA2.id}/place`)
      .set({ ...contextHeaders(contextA2), Authorization: `Bearer ${tokenA2}` })
      .send({});
    expect(placedA2.status).toBe(200);

    const createA1Body = {
      orderId: placedOrderIdA1,
      kitchenId: kitchenA1,
      items: [{ orderItemId: placedOrderItemIdA1, stationId: stationA1 }],
    };
    const idempotencyKey = randomUUID();
    const createdA1 = await request(app)
      .post('/api/v1/kots')
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}`, 'Idempotency-Key': idempotencyKey })
      .send(createA1Body);
    if (createdA1.status !== 201) {
      throw new Error(`A1 KOT creation failed with HTTP ${createdA1.status}: ${JSON.stringify(createdA1.body)}`);
    }
    expect(createdA1.body.data).toEqual(expect.objectContaining({
      outletId: ids.outletA1,
      orderId: placedOrderIdA1,
      kitchenId: kitchenA1,
      status: 'QUEUED',
    }));

    const replayA1 = await request(app)
      .post('/api/v1/kots')
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}`, 'Idempotency-Key': idempotencyKey })
      .send(createA1Body);
    expect(replayA1.status).toBe(201);
    expect(replayA1.body.data.id).toBe(createdA1.body.data.id);

    const conflictingReplayA1 = await request(app)
      .post('/api/v1/kots')
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}`, 'Idempotency-Key': idempotencyKey })
      .send({ ...createA1Body, notes: 'conflicting retry payload' });
    expect(conflictingReplayA1.status).toBe(409);
    expect(conflictingReplayA1.body.error.code).toBe('RESOURCE_CONFLICT');

    const a1Detail = await request(app)
      .get(`/api/v1/kots/${createdA1.body.data.id}`)
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}` });
    expect(a1Detail.status).toBe(200);
    expect(a1Detail.body.data.items[0]).toEqual(expect.objectContaining({
      orderItemId: placedOrderItemIdA1,
      stationId: stationA1,
      itemNameSnapshot: 'Item P053-A-AVAILABLE',
      quantity: 2,
      status: 'QUEUED',
    }));

    const itemId = a1Detail.body.data.items[0].id;
    const advanced = await request(app)
      .post(`/api/v1/kot-items/${itemId}/transition`)
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}` })
      .send({ toStatus: 'IN_PROGRESS' });
    expect(advanced.status).toBe(200);
    expect(advanced.body.data.status).toBe('IN_PROGRESS');
    expect((await KotModel.findByPk(createdA1.body.data.id))?.status).toBe('IN_PROGRESS');
    expect(await KotItemModel.count({ where: { kotId: createdA1.body.data.id } })).toBe(1);
    expect(await KotItemStatusHistoryModel.count({ where: { kotItemId: itemId, toStatus: 'IN_PROGRESS' } })).toBe(1);
    expect(await AuditLogModel.count({
      where: { action: 'KOT_ITEM_STATUS_CHANGED', resourceId: itemId, status: 'SUCCESS' },
    })).toBe(1);
    expect(await KotStatusHistoryModel.count({
      where: { kotId: createdA1.body.data.id, fromStatus: 'QUEUED', toStatus: 'IN_PROGRESS' },
    })).toBe(1);

    const concurrentReadyAttempts = await Promise.all([
      request(app)
        .post(`/api/v1/kot-items/${itemId}/transition`)
        .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}` })
        .send({ toStatus: 'READY' }),
      request(app)
        .post(`/api/v1/kot-items/${itemId}/transition`)
        .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}` })
        .send({ toStatus: 'READY' }),
    ]);
    expect(concurrentReadyAttempts.map((response) => response.status).sort()).toEqual([200, 400]);
    expect((await KotItemModel.findByPk(itemId))?.status).toBe('READY');
    expect((await KotModel.findByPk(createdA1.body.data.id))?.status).toBe('READY');
    expect(await KotItemStatusHistoryModel.count({
      where: { kotItemId: itemId, fromStatus: 'IN_PROGRESS', toStatus: 'READY' },
    })).toBe(1);
    expect(await KotStatusHistoryModel.count({
      where: { kotId: createdA1.body.data.id, fromStatus: 'IN_PROGRESS', toStatus: 'READY' },
    })).toBe(1);
    expect(await AuditLogModel.count({
      where: { action: 'KOT_ITEM_STATUS_CHANGED', resourceId: itemId, status: 'SUCCESS' },
    })).toBe(2);
    const completedItem = await request(app)
      .post(`/api/v1/kot-items/${itemId}/transition`)
      .set({ ...contextHeaders(contextA1), Authorization: ['Bearer', tokenA1].join(' ') })
      .send({ toStatus: 'COMPLETED' });
    expect(completedItem.status).toBe(200);
    expect(completedItem.body.data.status).toBe('COMPLETED');
    expect((await KotModel.findByPk(createdA1.body.data.id))?.status).toBe('COMPLETED');
    expect(await KotItemStatusHistoryModel.count({
      where: { kotItemId: itemId, fromStatus: 'READY', toStatus: 'COMPLETED' },
    })).toBe(1);
    expect(await KotStatusHistoryModel.count({
      where: { kotId: createdA1.body.data.id, fromStatus: 'READY', toStatus: 'COMPLETED' },
    })).toBe(1);
    expect(await AuditLogModel.count({
      where: { action: 'KOT_COMPLETED', resourceId: createdA1.body.data.id, status: 'SUCCESS' },
    })).toBe(1);

    const createA2 = await request(app)
      .post('/api/v1/kots')
      .set({ ...contextHeaders(contextA2), Authorization: `Bearer ${tokenA2}`, 'Idempotency-Key': randomUUID() })
      .send({
        orderId: orderA2.id,
        kitchenId: kitchenA2,
        items: [{ orderItemId: orderA2.items[0].id, stationId: stationA2 }],
      });
    expect(createA2.status).toBe(201);

    const forgedFilter = await request(app)
      .get(`/api/v1/kots?restaurantId=${ids.restaurantA}&outletId=${ids.outletA2}`)
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}` });
    expect(forgedFilter.status).toBe(200);
    expect(forgedFilter.body.data.map((kot: { id: string }) => kot.id)).toContain(createdA1.body.data.id);
    expect(forgedFilter.body.data.map((kot: { id: string }) => kot.id)).not.toContain(createA2.body.data.id);
    const stationFiltered = await request(app)
      .get(`/api/v1/kots?stationId=${stationA1}`)
      .set({ ...contextHeaders(contextA1), Authorization: ['Bearer', tokenA1].join(' ') });
    expect(stationFiltered.status).toBe(200);
    expect(stationFiltered.body.data.map((kot: { id: string }) => kot.id)).toContain(createdA1.body.data.id);
    expect(stationFiltered.body.data.map((kot: { id: string }) => kot.id)).not.toContain(createA2.body.data.id);

    const crossOutletDetail = await request(app)
      .get(`/api/v1/kots/${createA2.body.data.id}`)
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}` });
    expect(crossOutletDetail.status).toBe(403);
    const crossOutletKotCancel = await request(app)
      .post(`/api/v1/kots/${createA2.body.data.id}/transition`)
      .set({
        ...contextHeaders(contextA1),
        Authorization: ['Bearer', tokenA1].join(' '),
        'Idempotency-Key': randomUUID(),
      })
      .send({ toStatus: 'CANCELLED' });
    expect(crossOutletKotCancel.status).toBe(403);
    expect((await KotModel.findByPk(createA2.body.data.id))?.status).toBe('QUEUED');
    const a2Detail = await request(app)
      .get(`/api/v1/kots/${createA2.body.data.id}`)
      .set({ ...contextHeaders(contextA2), Authorization: `Bearer ${tokenA2}` });
    expect(a2Detail.status).toBe(200);
    const a2ItemId = a2Detail.body.data.items[0].id;
    const crossOutletTransition = await request(app)
      .post(`/api/v1/kot-items/${a2ItemId}/transition`)
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenA1}` })
      .send({ toStatus: 'IN_PROGRESS' });
    expect(crossOutletTransition.status).toBe(403);
    expect((await KotItemModel.findByPk(a2ItemId))?.status).toBe('QUEUED');
    expect((await KotModel.findByPk(createA2.body.data.id))?.status).toBe('QUEUED');
    const allowedA2Transition = await request(app)
      .post(`/api/v1/kot-items/${a2ItemId}/transition`)
      .set({ ...contextHeaders(contextA2), Authorization: `Bearer ${tokenA2}` })
      .send({ toStatus: 'IN_PROGRESS' });
    expect(allowedA2Transition.status).toBe(200);
    expect((await KotItemModel.findByPk(a2ItemId))?.status).toBe('IN_PROGRESS');
    expect((await KotModel.findByPk(createA2.body.data.id))?.status).toBe('IN_PROGRESS');
    expect(await AuditLogModel.count({
      where: { action: 'KOT_ITEM_STATUS_CHANGED', resourceId: a2ItemId, status: 'SUCCESS' },
    })).toBe(1);

    const restrictedQueue = await request(app)
      .get('/api/v1/kots')
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenRestricted}` });
    expect(restrictedQueue.status).toBe(403);
    const restrictedTransition = await request(app)
      .post(`/api/v1/kot-items/${itemId}/transition`)
      .set({ ...contextHeaders(contextA1), Authorization: `Bearer ${tokenRestricted}` })
      .send({ toStatus: 'COMPLETED' });
    expect(restrictedTransition.status).toBe(403);

    const forgedTenantHeaders = {
      ...contextHeaders(contextB1),
      Authorization: `Bearer ${tokenA1}`,
    };
    expect((await request(app).get('/api/v1/kots').set(forgedTenantHeaders)).status).toBe(403);
    expect((await request(app).get(`/api/v1/kots/${createdA1.body.data.id}`).set(forgedTenantHeaders)).status).toBe(403);
    expect((await request(app)
      .post(`/api/v1/kot-items/${itemId}/transition`)
      .set(forgedTenantHeaders)
      .send({ toStatus: 'COMPLETED' })).status).toBe(403);

    expect(await KotModel.findByPk(createA2.body.data.id)).toEqual(expect.objectContaining({ outletId: ids.outletA2 }));
    expect(await AuditLogModel.count({
      where: {
        action: 'AUTHORIZATION_DENIED',
        domain: 'AUTHORIZATION',
        status: 'DENIED',
        actorUserId: users.outletA1.id,
        scopeId: ids.outletA2,
      },
    })).toBeGreaterThan(0);
    const cancelledA2 = await request(app)
      .post(`/api/v1/kots/${createA2.body.data.id}/transition`)
      .set({
        ...contextHeaders(contextA2),
        Authorization: ['Bearer', tokenA2].join(' '),
        'Idempotency-Key': randomUUID(),
      })
      .send({ toStatus: 'CANCELLED' });
    expect(cancelledA2.status).toBe(200);
    expect(cancelledA2.body.data.status).toBe('CANCELLED');
    expect((await KotModel.findByPk(createA2.body.data.id))?.status).toBe('CANCELLED');
    expect(await KotStatusHistoryModel.count({
      where: { kotId: createA2.body.data.id, fromStatus: 'IN_PROGRESS', toStatus: 'CANCELLED' },
    })).toBe(1);
    expect(await AuditLogModel.count({
      where: { action: 'KOT_CANCELLED', resourceId: createA2.body.data.id, status: 'SUCCESS' },
    })).toBe(1);

    const voidOrderResponse = await request(app)
      .post('/api/v1/orders')
      .set({ ...contextHeaders(contextA1), Authorization: ['Bearer', tokenA1].join(' '), 'Idempotency-Key': randomUUID() })
      .send(createOrderBody(contextA1, menuItemA, 1));
    expect(voidOrderResponse.status).toBe(201);
    const voidOrder = voidOrderResponse.body.data;
    const placedVoidOrder = await request(app)
      .post(`/api/v1/orders/${voidOrder.id}/place`)
      .set({ ...contextHeaders(contextA1), Authorization: ['Bearer', tokenA1].join(' ') })
      .send({});
    expect(placedVoidOrder.status).toBe(200);
    const voidableKot = await request(app)
      .post('/api/v1/kots')
      .set({ ...contextHeaders(contextA1), Authorization: ['Bearer', tokenA1].join(' '), 'Idempotency-Key': randomUUID() })
      .send({
        orderId: voidOrder.id,
        kitchenId: kitchenA1,
        items: [{ orderItemId: voidOrder.items[0].id, stationId: stationA1 }],
      });
    expect(voidableKot.status).toBe(201);
    const deniedVoid = await request(app)
      .post(`/api/v1/kots/${voidableKot.body.data.id}/void`)
      .set({ ...contextHeaders(contextA1), Authorization: ['Bearer', tokenRestricted].join(' ') })
      .send({ reason: 'Restricted user must not void KOTs' });
    expect(deniedVoid.status).toBe(403);
    expect((await KotModel.findByPk(voidableKot.body.data.id))?.status).toBe('QUEUED');
    const voidedKot = await request(app)
      .post(`/api/v1/kots/${voidableKot.body.data.id}/void`)
      .set({
        ...contextHeaders(contextA1),
        Authorization: ['Bearer', tokenA1].join(' '),
        'Idempotency-Key': randomUUID(),
      })
      .send({ reason: 'Duplicate kitchen ticket' });
    expect(voidedKot.status).toBe(200);
    expect(voidedKot.body.data.status).toBe('VOIDED');
    expect(voidedKot.body.data.voidReason).toBe('Duplicate kitchen ticket');
    expect(await KotStatusHistoryModel.count({
      where: { kotId: voidableKot.body.data.id, fromStatus: 'QUEUED', toStatus: 'VOIDED', reason: 'Duplicate kitchen ticket' },
    })).toBe(1);
    expect(await AuditLogModel.count({
      where: { action: 'KOT_VOIDED', resourceId: voidableKot.body.data.id, status: 'SUCCESS' },
    })).toBe(1);
    expect(await AuditLogModel.count({
      where: { action: 'KOT_CREATED', resourceId: createdA1.body.data.id, status: 'SUCCESS' },
    })).toBe(1);
    expect(await KotIdempotencyKeyModel.count({
      where: { outletId: ids.outletA1, idempotencyKey },
    })).toBe(1);
  });

  async function createKitchenFixture(
    context: OrderContext,
    kitchenId: string,
    stationId: string,
    code: string,
  ): Promise<void> {
    await KitchenModel.create({
      id: kitchenId,
      organizationId: context.organizationId,
      workspaceId: context.workspaceId,
      restaurantId: context.restaurantId,
      outletId: context.outletId,
      code: `P054-${code}`,
      name: `Prompt 054 Kitchen ${code}`,
      description: null,
      status: 'ACTIVE',
      isDefault: true,
    });
    await KitchenStationModel.create({
      id: stationId,
      organizationId: context.organizationId,
      workspaceId: context.workspaceId,
      restaurantId: context.restaurantId,
      outletId: context.outletId,
      kitchenId,
      code: `P054-${code}-GENERAL`,
      name: `Prompt 054 Station ${code}`,
      description: null,
      stationType: 'GENERAL',
      status: 'ACTIVE',
      displayOrder: 0,
    });
  }

  async function login(email: string): Promise<string> {
    const response = await request(app).post('/api/v1/auth/login').send({ email, password });
    if (response.status !== 200) {
      throw new Error(`Acceptance login failed with HTTP ${response.status} (${response.body?.error?.code ?? 'unknown'}: ${response.body?.error?.message ?? 'no message'}).`);
    }
    return response.body.data.accessToken as string;
  }

  async function seedFixture(connection: Sequelize): Promise<void> {
    await OrganizationModel.bulkCreate([
      { id: ids.organizationA, name: 'Prompt 053 Organization A', code: `P053-A-${ids.organizationA.slice(0, 8)}`, status: 'ACTIVE' },
      { id: ids.organizationB, name: 'Prompt 053 Organization B', code: `P053-B-${ids.organizationB.slice(0, 8)}`, status: 'ACTIVE' },
    ]);
    await WorkspaceModel.bulkCreate([
      { id: ids.workspaceA, organizationId: ids.organizationA, name: 'Prompt 053 Workspace A', code: `P053-WA-${ids.workspaceA.slice(0, 8)}`, status: 'ACTIVE' },
      { id: ids.workspaceA2, organizationId: ids.organizationA, name: 'Prompt 053 Workspace A2', code: `P053-WA2-${ids.workspaceA2.slice(0, 8)}`, status: 'ACTIVE' },
      { id: ids.workspaceB, organizationId: ids.organizationB, name: 'Prompt 053 Workspace B', code: `P053-WB-${ids.workspaceB.slice(0, 8)}`, status: 'ACTIVE' },
    ]);
    await RestaurantModel.bulkCreate([
      { id: ids.restaurantA, workspaceId: ids.workspaceA, name: 'Prompt 053 Restaurant A', code: `P053-RA-${ids.restaurantA.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' },
      { id: ids.restaurantA2, workspaceId: ids.workspaceA, name: 'Prompt 053 Restaurant A2', code: `P053-RA2-${ids.restaurantA2.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' },
      { id: ids.restaurantA3, workspaceId: ids.workspaceA2, name: 'Prompt 053 Restaurant A3', code: `P053-RA3-${ids.restaurantA3.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' },
      { id: ids.restaurantB, workspaceId: ids.workspaceB, name: 'Prompt 053 Restaurant B', code: `P053-RB-${ids.restaurantB.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' },
    ]);
    await OutletModel.bulkCreate([
      createOutlet(ids.outletA1, ids.restaurantA, 'A1'),
      createOutlet(ids.outletA2, ids.restaurantA, 'A2'),
      createOutlet(ids.outletA3, ids.restaurantA2, 'A3'),
      createOutlet(ids.outletA4, ids.restaurantA3, 'A4'),
      createOutlet(ids.outletB1, ids.restaurantB, 'B1'),
    ]);

    await RestaurantSettingsModel.bulkCreate([
      createRestaurantSettings(ids.restaurantA),
      createRestaurantSettings(ids.restaurantA2),
      createRestaurantSettings(ids.restaurantA3),
      createRestaurantSettings(ids.restaurantB),
    ]);
    await OutletSettingsModel.bulkCreate([
      createOutletSettings(ids.outletA1),
      createOutletSettings(ids.outletA2),
      createOutletSettings(ids.outletA3),
      createOutletSettings(ids.outletA4),
      createOutletSettings(ids.outletB1),
    ]);

    const allPermissions = await PermissionModel.findAll({ where: { code: permissions, status: 'ACTIVE' } });
    if (allPermissions.length !== permissions.length) {
      throw new Error('The migrated permission catalog is missing POS Orders outlet capabilities.');
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const userValues = [
      { user: users.outletA1, organizationId: ids.organizationA, restaurantId: ids.restaurantA, outletId: ids.outletA1, grants: permissions },
      { user: users.outletA2, organizationId: ids.organizationA, restaurantId: ids.restaurantA, outletId: ids.outletA2, grants: permissions },
      { user: users.restricted, organizationId: ids.organizationA, restaurantId: ids.restaurantA, outletId: ids.outletA1, grants: ['orders.read.outlet', 'menu-items.read.outlet'] },
      { user: users.organizationB, organizationId: ids.organizationB, restaurantId: ids.restaurantB, outletId: ids.outletB1, grants: permissions },
    ];
    for (const { user, organizationId, restaurantId, outletId, grants } of userValues) {
      await UserModel.create({
        id: user.id,
        organizationId,
        email: user.email,
        firstName: 'POS',
        lastName: user.email.split('@')[0],
        displayName: user.email,
        phone: null,
        passwordHash,
        status: 'ACTIVE',
      });
      await RoleModel.create({
        id: user.roleId,
        organizationId,
        name: `POS role ${user.email}`,
        code: `P053-${user.id.slice(0, 8)}`,
        description: 'Isolated Prompt 053 runtime fixture.',
        status: 'ACTIVE',
      });
      await UserRoleAssignmentModel.create({
        userId: user.id,
        roleId: user.roleId,
        scopeType: 'OUTLET',
        scopeId: outletId,
      });
      if (grants.includes('kitchen.read.restaurant')) {
        const kitchenReadRoleId = randomUUID();
        await RoleModel.create({
          id: kitchenReadRoleId,
          organizationId,
          name: `Kitchen read role ${user.email}`,
          code: `P054-KITCHEN-${user.id.slice(0, 8)}`,
          description: 'Restaurant-scoped kitchen listing for the KOT acceptance fixture.',
          status: 'ACTIVE',
        });
        await UserRoleAssignmentModel.create({
          userId: user.id,
          roleId: kitchenReadRoleId,
          scopeType: 'RESTAURANT',
          scopeId: restaurantId,
        });
        const kitchenReadPermission = allPermissions.find((permission) => permission.code === 'kitchen.read.restaurant');
        if (!kitchenReadPermission) throw new Error('The migrated permission catalog is missing restaurant-scoped kitchen read.');
        await RolePermissionModel.create({
          roleId: kitchenReadRoleId,
          permissionId: kitchenReadPermission.id,
        });
      }
      const grantsForRole = allPermissions.filter((permission) => grants.includes(permission.code));
      await RolePermissionModel.bulkCreate(grantsForRole.map((permission) => ({
        roleId: user.roleId,
        permissionId: permission.id,
      })));
    }

    const catalogByRestaurant = new Map<string, { menuId: string; categoryId: string }>();
    menuItemA = await createMenuItem(ids.restaurantA, 'P053-A-AVAILABLE', catalogByRestaurant);
    unavailableItemA = await createMenuItem(ids.restaurantA, 'P053-A-UNAVAILABLE', catalogByRestaurant);
    menuItemA2 = await createMenuItem(ids.restaurantA2, 'P053-A2', catalogByRestaurant);
    menuItemA3 = await createMenuItem(ids.restaurantA3, 'P053-A3', catalogByRestaurant);
    menuItemB = await createMenuItem(ids.restaurantB, 'P053-B1', catalogByRestaurant);
    await MenuItemAvailabilityModel.create({
      menuItemId: unavailableItemA,
      outletId: ids.outletA1,
      isAvailable: false,
      reason: 'Not stocked at A1',
      availableFrom: null,
      availableTo: null,
    });
    await MenuItemPriceModel.bulkCreate([
      { menuItemId: menuItemA, outletId: ids.outletA1, price: '12.50', compareAtPrice: null, currency: 'USD', effectiveFrom: null, effectiveTo: null, isDefault: true, status: 'ACTIVE' },
      { menuItemId: menuItemA, outletId: ids.outletA2, price: '12.50', compareAtPrice: null, currency: 'USD', effectiveFrom: null, effectiveTo: null, isDefault: true, status: 'ACTIVE' },
      { menuItemId: unavailableItemA, outletId: ids.outletA1, price: '5.00', compareAtPrice: null, currency: 'USD', effectiveFrom: null, effectiveTo: null, isDefault: true, status: 'ACTIVE' },
      { menuItemId: menuItemA2, outletId: ids.outletA3, price: '12.50', compareAtPrice: null, currency: 'USD', effectiveFrom: null, effectiveTo: null, isDefault: true, status: 'ACTIVE' },
      { menuItemId: menuItemA3, outletId: ids.outletA4, price: '12.50', compareAtPrice: null, currency: 'USD', effectiveFrom: null, effectiveTo: null, isDefault: true, status: 'ACTIVE' },
      { menuItemId: menuItemB, outletId: ids.outletB1, price: '12.50', compareAtPrice: null, currency: 'USD', effectiveFrom: null, effectiveTo: null, isDefault: true, status: 'ACTIVE' },
    ]);
    await connection.query('SELECT 1');
  }

  async function createMenuItem(
    restaurantId: string,
    sku: string,
    catalogByRestaurant: Map<string, { menuId: string; categoryId: string }>,
  ): Promise<string> {
    let catalog = catalogByRestaurant.get(restaurantId);
    if (!catalog) {
      const menu = await MenuModel.create({
        restaurantId,
        name: `Menu ${sku}`,
        code: `MENU-${sku}`,
        description: null,
        status: 'ACTIVE',
        isDefault: true,
        displayOrder: 0,
        validFrom: null,
        validTo: null,
      });
      const category = await MenuCategoryModel.create({
        restaurantId,
        menuId: menu.id,
        parentCategoryId: null,
        name: `Category ${sku}`,
        code: `CAT-${sku}`,
        description: null,
        imageUrl: null,
        displayOrder: 0,
        status: 'ACTIVE',
      });
      catalog = { menuId: menu.id, categoryId: category.id };
      catalogByRestaurant.set(restaurantId, catalog);
    }
    const item = await MenuItemModel.create({
      restaurantId,
      menuId: catalog.menuId,
      categoryId: catalog.categoryId,
      sku,
      name: `Item ${sku}`,
      shortName: null,
      description: `POS test item ${sku}`,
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
    return item.id;
  }
});

function createOutlet(id: string, restaurantId: string, code: string) {
  return {
    id,
    restaurantId,
    name: `Prompt 053 outlet ${code}`,
    code: `P053-${code}-${id.slice(0, 8)}`,
    addressLine1: '1 Acceptance Way',
    addressLine2: null,
    city: 'Test City',
    state: null,
    country: 'US',
    postalCode: null,
    phone: null,
    email: null,
    status: 'ACTIVE' as const,
    timezone: 'UTC',
    currency: 'USD',
  };
}

function createRestaurantSettings(restaurantId: string) {
  return {
    restaurantId,
    status: 'ACTIVE' as const,
    currency: 'USD',
    timezone: 'UTC',
    locale: 'en-US',
    serviceConfiguration: { dineIn: true, takeaway: true, delivery: true, pickup: true },
    orderNumberConfiguration: { prefix: 'POS-', startingNumber: 1, resetFrequency: 'NEVER' },
    taxConfiguration: null,
  };
}

function createOutletSettings(outletId: string) {
  return {
    outletId,
    status: 'ACTIVE' as const,
    currency: 'USD',
    timezone: 'UTC',
    serviceConfiguration: { dineIn: true, takeaway: true, delivery: true, pickup: true },
    orderNumberConfiguration: { prefix: `POS-${outletId.slice(0, 4)}-`, startingNumber: 1, resetFrequency: 'NEVER' },
  };
}
