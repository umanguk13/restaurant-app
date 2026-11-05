import request from 'supertest';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { QueryTypes, Sequelize } from 'sequelize';
import { createApp } from '../../src/app';
import { AppConfig } from '../../src/config/app.config';
import { createDatabaseManager, DatabaseManager } from '../../src/infrastructure/database/sequelize';
import { OrganizationModel, OutletModel, RestaurantModel, WorkspaceModel } from '../../src/modules/tenancy/infrastructure/models';
import { PermissionModel, RoleModel, RolePermissionModel, UserModel, UserRoleAssignmentModel } from '../../src/modules/access/infrastructure/models';
import { InventoryCategoryModel, InventoryItemModel, InventoryUnitModel, InventoryReorderConfigModel, StockBalanceModel, StockMovementModel, InventoryIdempotencyKeyModel } from '../../src/modules/inventory/infrastructure/models';
import { AuditLogModel } from '../../src/modules/audit/infrastructure/models';

const runRuntime = process.env.INVENTORY_RUNTIME === '1' ? describe : describe.skip;
const id = () => randomUUID();

function runtimeConfig(): AppConfig {
  const url = process.env.INVENTORY_RUNTIME_DATABASE_URL;
  if (!url) throw new Error('INVENTORY_RUNTIME_DATABASE_URL must point to a fresh, migrated PostgreSQL database.');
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
      accessSecret: '056r-runtime-access-secret-2026-012345',
      refreshSecret: '056r-runtime-refresh-secret-2026-012345',
      issuer: 'restaurant-api',
      audience: 'restaurant-web',
      accessTokenExpiresIn: '15m',
      refreshTokenExpiresIn: '30d',
    },
    database: {
      enabled: true,
      url,
      poolMax: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    },
  } as AppConfig;
}

runRuntime('Inventory consumption PostgreSQL HTTP runtime', () => {
  jest.setTimeout(90000);

  const ids = {
    organizationA: id(),
    workspaceA: id(),
    restaurantA: id(),
    outletA1: id(),
    outletA2: id(),
    organizationB: id(),
    workspaceB: id(),
    restaurantB: id(),
    outletB1: id(),
    categoryA: id(),
    unitA: id(),
    categoryB: id(),
    unitB: id(),
    userA1: id(),
    userA2: id(),
    userB1: id(),
    userRestaurantA: id(),
    unauthorizedUser: id(),
    inactiveUser: id(),
    roleA1: id(),
    roleA2: id(),
    roleB1: id(),
    roleRestaurantA: id(),
    unauthorizedRole: id(),
  };

  const inventoryItemA1 = id();
  const inventoryItemA2 = id();
  const inventoryItemB1 = id();
  const inventoryItemRestaurantWide = id();
  let databaseManager: DatabaseManager;
  let app: ReturnType<typeof createApp>;
  let tokenA1: string;
  let tokenA2: string;
  let tokenB1: string;
  let tokenRestaurantA: string;
  let tokenUnauthorized: string;
  let inactiveEmail: string;

  const contextA1 = {
    organizationId: ids.organizationA,
    workspaceId: ids.workspaceA,
    restaurantId: ids.restaurantA,
    outletId: ids.outletA1,
  };
  const contextA2 = { ...contextA1, outletId: ids.outletA2 };
  const contextB1 = {
    organizationId: ids.organizationB,
    workspaceId: ids.workspaceB,
    restaurantId: ids.restaurantB,
    outletId: ids.outletB1,
  };

  async function createInventoryItem(input: {
    id: string;
    restaurantId: string;
    outletId: string | null;
    sku: string;
    openingQuantity: string;
  }): Promise<void> {
    const categoryId = input.restaurantId === ids.restaurantB ? ids.categoryB : ids.categoryA;
    const unitId = input.restaurantId === ids.restaurantB ? ids.unitB : ids.unitA;
    await InventoryItemModel.create({
      id: input.id,
      restaurantId: input.restaurantId,
      outletId: input.outletId,
      categoryId,
      unitId,
      sku: input.sku,
      name: input.sku,
      description: null,
      itemType: 'RAW_MATERIAL',
      status: 'ACTIVE',
      minimumStockLevel: '0',
      reorderLevel: '2',
      reorderQuantity: '5',
      maximumStockLevel: null,
      trackBatch: false,
      trackExpiry: false,
      isPerishable: false,
      defaultCost: '1',
      barcode: null,
    } as never);
    await StockBalanceModel.create({
      inventoryItemId: input.id,
      outletId: input.outletId ?? ids.outletA1,
      quantityOnHand: input.openingQuantity,
      quantityReserved: '0',
      quantityAvailable: input.openingQuantity,
      averageCost: '1',
      lastMovementAt: null,
      version: 1,
    } as never);
  }

  function consume(
    token: string,
    context: typeof contextA1,
    inventoryItemId: string,
    outletId = context.outletId,
    quantity = '1',
    key?: string,
    referenceType: string | null = 'MANUAL',
    referenceId: string | null = 'manual-runtime-note',
  ) {
    let call = request(app)
      .post('/api/v1/inventory/stock/consume')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', context.organizationId)
      .set('X-Workspace-Id', context.workspaceId)
      .set('X-Restaurant-Id', context.restaurantId)
      .set('X-Outlet-Id', context.outletId);
    if (key !== undefined) call = call.set('Idempotency-Key', key);
    return call.send({
      inventoryItemId,
      outletId,
      quantity,
      ...(referenceType ? { referenceType } : {}),
      ...(referenceId ? { referenceId } : {}),
    });
  }

  function adjust(
    token: string,
    context: typeof contextA1,
    input: { inventoryItemId: string; outletId: string; quantity: string; direction: 'IN' | 'OUT'; reason: string; unitCost?: string },
    key?: string,
  ) {
    let call = request(app)
      .post('/api/v1/inventory/stock/adjust')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', context.organizationId)
      .set('X-Workspace-Id', context.workspaceId)
      .set('X-Restaurant-Id', context.restaurantId)
      .set('X-Outlet-Id', context.outletId);
    if (key !== undefined) call = call.set('Idempotency-Key', key);
    return call.send(input);
  }

  function transfer(
    token: string,
    context: typeof contextA1,
    input: { inventoryItemId: string; fromOutletId: string; toOutletId: string; quantity: string },
    key?: string,
  ) {
    let call = request(app)
      .post('/api/v1/inventory/stock/transfers')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', context.organizationId)
      .set('X-Workspace-Id', context.workspaceId)
      .set('X-Restaurant-Id', context.restaurantId)
      .set('X-Outlet-Id', context.outletId);
    if (key !== undefined) call = call.set('Idempotency-Key', key);
    return call.send(input);
  }

  function getInventory(path: string, token: string, context: typeof contextA1) {
    return request(app)
      .get(path)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', context.organizationId)
      .set('X-Workspace-Id', context.workspaceId)
      .set('X-Restaurant-Id', context.restaurantId)
      .set('X-Outlet-Id', context.outletId);
  }

  function putReorderConfiguration(
    token: string,
    context: typeof contextA1,
    body: { inventoryItemId: string; reorderPoint: string; reorderQuantity: string; maximumStockLevel?: string | null; enabled: boolean },
  ) {
    return request(app)
      .put('/api/v1/inventory/reorder-config')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Organization-Id', context.organizationId)
      .set('X-Workspace-Id', context.workspaceId)
      .set('X-Restaurant-Id', context.restaurantId)
      .set('X-Outlet-Id', context.outletId)
      .send(body);
  }

  async function createUser(input: {
    userId: string;
    organizationId: string;
    email: string;
    password: string;
    status?: 'ACTIVE' | 'INACTIVE';
    roleId?: string;
    scopeId?: string;
    scopeType?: 'OUTLET' | 'RESTAURANT';
  }): Promise<string> {
    await UserModel.create({
      id: input.userId,
      organizationId: input.organizationId,
      email: input.email,
      firstName: 'Runtime',
      lastName: 'Operator',
      displayName: null,
      phone: null,
      passwordHash: await bcrypt.hash(input.password, 10),
      status: input.status ?? 'ACTIVE',
    });
    if (input.roleId && input.scopeId) {
      await UserRoleAssignmentModel.create({
        userId: input.userId,
        roleId: input.roleId,
        scopeType: input.scopeType ?? 'OUTLET',
        scopeId: input.scopeId,
      });
    }
    const login = await request(app).post('/api/v1/auth/login').send({
      email: input.email,
      password: input.password,
    });
    if (input.status === 'INACTIVE') {
      expect(login.status).toBe(403);
      return '';
    }
    expect(login.status).toBe(200);
    return login.body.data.accessToken as string;
  }

  beforeAll(async () => {
    const config = runtimeConfig();
    databaseManager = createDatabaseManager(config.database);
    app = createApp({ config, databaseManager });
    databaseManager.connect();
    await databaseManager.authenticate();

    await OrganizationModel.create({ id: ids.organizationA, name: 'Runtime Organization A', code: `056A-${ids.organizationA.slice(0, 8)}`, status: 'ACTIVE' });
    await WorkspaceModel.create({ id: ids.workspaceA, organizationId: ids.organizationA, name: 'Runtime Workspace A', code: `056WA-${ids.workspaceA.slice(0, 8)}`, status: 'ACTIVE' });
    await RestaurantModel.create({ id: ids.restaurantA, workspaceId: ids.workspaceA, name: 'Runtime Restaurant A', code: `056RA-${ids.restaurantA.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
    await OutletModel.create({ id: ids.outletA1, restaurantId: ids.restaurantA, name: 'Outlet A1', code: `056A1-${ids.outletA1.slice(0, 8)}`, addressLine1: '1 Runtime Way', addressLine2: null, city: 'Test', state: null, country: 'US', postalCode: '00000', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
    await OutletModel.create({ id: ids.outletA2, restaurantId: ids.restaurantA, name: 'Outlet A2', code: `056A2-${ids.outletA2.slice(0, 8)}`, addressLine1: '2 Runtime Way', addressLine2: null, city: 'Test', state: null, country: 'US', postalCode: '00000', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });

    await OrganizationModel.create({ id: ids.organizationB, name: 'Runtime Organization B', code: `056B-${ids.organizationB.slice(0, 8)}`, status: 'ACTIVE' });
    await WorkspaceModel.create({ id: ids.workspaceB, organizationId: ids.organizationB, name: 'Runtime Workspace B', code: `056WB-${ids.workspaceB.slice(0, 8)}`, status: 'ACTIVE' });
    await RestaurantModel.create({ id: ids.restaurantB, workspaceId: ids.workspaceB, name: 'Runtime Restaurant B', code: `056RB-${ids.restaurantB.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
    await OutletModel.create({ id: ids.outletB1, restaurantId: ids.restaurantB, name: 'Outlet B1', code: `056B1-${ids.outletB1.slice(0, 8)}`, addressLine1: '3 Runtime Way', addressLine2: null, city: 'Test', state: null, country: 'US', postalCode: '00000', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });

    await InventoryCategoryModel.create({ id: ids.categoryA, restaurantId: ids.restaurantA, code: 'RUNTIME', name: 'Runtime', description: null, status: 'ACTIVE' });
    await InventoryUnitModel.create({ id: ids.unitA, restaurantId: ids.restaurantA, code: 'EA', name: 'Each', symbol: 'ea', unitType: 'COUNT', baseUnitCode: null, conversionFactor: '1', precision: 0, status: 'ACTIVE' });
    await InventoryCategoryModel.create({ id: ids.categoryB, restaurantId: ids.restaurantB, code: 'RUNTIME', name: 'Runtime B', description: null, status: 'ACTIVE' });
    await InventoryUnitModel.create({ id: ids.unitB, restaurantId: ids.restaurantB, code: 'EA', name: 'Each', symbol: 'ea', unitType: 'COUNT', baseUnitCode: null, conversionFactor: '1', precision: 0, status: 'ACTIVE' });
    await RoleModel.bulkCreate([
      { id: ids.roleA1, organizationId: ids.organizationA, name: 'A1 Consumer', code: `056A1-${ids.roleA1.slice(0, 8)}`, description: null, status: 'ACTIVE' },
      { id: ids.roleA2, organizationId: ids.organizationA, name: 'A2 Consumer', code: `056A2-${ids.roleA2.slice(0, 8)}`, description: null, status: 'ACTIVE' },
      { id: ids.roleB1, organizationId: ids.organizationB, name: 'B1 Consumer', code: `056B1-${ids.roleB1.slice(0, 8)}`, description: null, status: 'ACTIVE' },
      { id: ids.roleRestaurantA, organizationId: ids.organizationA, name: 'Restaurant A Reader', code: `056RA-${ids.roleRestaurantA.slice(0, 8)}`, description: null, status: 'ACTIVE' },
      { id: ids.unauthorizedRole, organizationId: ids.organizationA, name: 'No Inventory Access', code: `056N-${ids.unauthorizedRole.slice(0, 8)}`, description: null, status: 'ACTIVE' },
    ] as never[]);

    const [consumePermission, adjustPermission, transferPermission, inventoryReadPermission, stockReadPermission, movementReadPermission, reorderReadPermission, reorderManagePermission] = await Promise.all([
      PermissionModel.findOne({ where: { domain: 'inventory-stock', action: 'CONSUME', scope: 'OUTLET', status: 'ACTIVE' } }),
      PermissionModel.findOne({ where: { domain: 'inventory-stock', action: 'ADJUST', scope: 'OUTLET', status: 'ACTIVE' } }),
      PermissionModel.findOne({ where: { domain: 'inventory-stock', action: 'TRANSFER', scope: 'RESTAURANT', status: 'ACTIVE' } }),
      PermissionModel.findOne({ where: { domain: 'inventory', action: 'READ', scope: 'RESTAURANT', status: 'ACTIVE' } }),
      PermissionModel.findOne({ where: { domain: 'inventory-stock', action: 'READ', scope: 'RESTAURANT', status: 'ACTIVE' } }),
      PermissionModel.findOne({ where: { domain: 'inventory-movements', action: 'READ', scope: 'RESTAURANT', status: 'ACTIVE' } }),
      PermissionModel.findOne({ where: { domain: 'inventory-reorder', action: 'READ', scope: 'OUTLET', status: 'ACTIVE' } }),
      PermissionModel.findOne({ where: { domain: 'inventory-reorder', action: 'MANAGE', scope: 'OUTLET', status: 'ACTIVE' } }),
    ]);
    if (!consumePermission || !adjustPermission || !transferPermission || !inventoryReadPermission || !stockReadPermission || !movementReadPermission || !reorderReadPermission || !reorderManagePermission) {
      throw new Error('Required Inventory runtime permissions are not seeded.');
    }
    await RolePermissionModel.bulkCreate([
      ...[ids.roleA1, ids.roleA2, ids.roleB1].map((roleId) => ({ roleId, permissionId: consumePermission.id })),
      { roleId: ids.roleA1, permissionId: adjustPermission.id },
      { roleId: ids.roleRestaurantA, permissionId: transferPermission.id },
      { roleId: ids.roleRestaurantA, permissionId: inventoryReadPermission.id },
      { roleId: ids.roleRestaurantA, permissionId: stockReadPermission.id },
      { roleId: ids.roleRestaurantA, permissionId: movementReadPermission.id },
      { roleId: ids.roleA1, permissionId: reorderReadPermission.id },
      { roleId: ids.roleA1, permissionId: reorderManagePermission.id },
      { roleId: ids.roleA2, permissionId: reorderReadPermission.id },
      { roleId: ids.roleB1, permissionId: reorderReadPermission.id },
    ] as never[]);

    tokenA1 = await createUser({ userId: ids.userA1, organizationId: ids.organizationA, email: `runtime-a1-${ids.userA1.slice(0, 8)}@example.com`, password: 'RuntimeA1Pass123!', roleId: ids.roleA1, scopeId: ids.outletA1 });
    tokenRestaurantA = await createUser({
      userId: ids.userRestaurantA,
      organizationId: ids.organizationA,
      email: `runtime-reader-${ids.userRestaurantA.slice(0, 8)}@example.com`,
      password: 'RuntimeReaderPass123!',
      roleId: ids.roleRestaurantA,
      scopeId: ids.restaurantA,
      scopeType: 'RESTAURANT',
    });
    tokenA2 = await createUser({ userId: ids.userA2, organizationId: ids.organizationA, email: `runtime-a2-${ids.userA2.slice(0, 8)}@example.com`, password: 'RuntimeA2Pass123!', roleId: ids.roleA2, scopeId: ids.outletA2 });
    tokenB1 = await createUser({ userId: ids.userB1, organizationId: ids.organizationB, email: `runtime-b1-${ids.userB1.slice(0, 8)}@example.com`, password: 'RuntimeB1Pass123!', roleId: ids.roleB1, scopeId: ids.outletB1 });
    tokenUnauthorized = await createUser({ userId: ids.unauthorizedUser, organizationId: ids.organizationA, email: `runtime-no-access-${ids.unauthorizedUser.slice(0, 8)}@example.com`, password: 'RuntimeNoAccess123!', roleId: ids.unauthorizedRole, scopeId: ids.outletA1 });
    inactiveEmail = `runtime-inactive-${ids.inactiveUser.slice(0, 8)}@example.com`;
    await createUser({ userId: ids.inactiveUser, organizationId: ids.organizationA, email: inactiveEmail, password: 'RuntimeInactive123!', status: 'INACTIVE' });

    await createInventoryItem({ id: inventoryItemA1, restaurantId: ids.restaurantA, outletId: ids.outletA1, sku: 'A1-STOCK', openingQuantity: '100' });
    await createInventoryItem({ id: inventoryItemA2, restaurantId: ids.restaurantA, outletId: ids.outletA2, sku: 'A2-STOCK', openingQuantity: '10' });
    await createInventoryItem({ id: inventoryItemB1, restaurantId: ids.restaurantB, outletId: ids.outletB1, sku: 'B1-STOCK', openingQuantity: '10' });
    await createInventoryItem({ id: inventoryItemRestaurantWide, restaurantId: ids.restaurantA, outletId: null, sku: 'A-REST-WIDE', openingQuantity: '10' });
  });

  afterAll(async () => {
    await databaseManager?.close();
  });

  it('persists authorized explicit consumption, stock balance, ledger, actor, and audit in PostgreSQL', async () => {
    const itemId = id();
    await createInventoryItem({ id: itemId, restaurantId: ids.restaurantA, outletId: ids.outletA1, sku: `SUCCESS-${itemId.slice(0, 8)}`, openingQuantity: '10' });
    const response = await consume(tokenA1, contextA1, itemId, ids.outletA1, '2', `success-${id()}`);

    if (response.status !== 201) throw new Error(`Consumption response: ${JSON.stringify(response.body)}`);
    expect(response.status).toBe(201);
    const balance = await StockBalanceModel.findOne({ where: { inventoryItemId: itemId, outletId: ids.outletA1 } });
    expect(balance?.quantityOnHand).toBe('8.000000');
    const movement = await StockMovementModel.findOne({ where: { inventoryItemId: itemId, movementType: 'SALE_CONSUMPTION' } });
    expect(movement).toMatchObject({ quantity: '2.000000', balanceBefore: '10.000000', balanceAfter: '8.000000', referenceType: 'MANUAL', referenceId: 'manual-runtime-note', actorUserId: ids.userA1 });
    expect(await AuditLogModel.count({ where: { action: 'STOCK_CONSUMED', resourceId: movement?.id, outletId: ids.outletA1, actorUserId: ids.userA1 } })).toBe(1);
  });

  it('rolls back balance and idempotency when PostgreSQL rejects movement creation', async () => {
    const itemId = id();
    const key = `rollback-${id()}`;
    const referenceId = 'R2-ROLLBACK-FAILURE';
    const sequelize = databaseManager.getSequelize();
    if (!sequelize) throw new Error('PostgreSQL runtime database is unavailable.');
    await createInventoryItem({ id: itemId, restaurantId: ids.restaurantA, outletId: ids.outletA1, sku: `ROLLBACK-${itemId.slice(0, 8)}`, openingQuantity: '10' });

    await sequelize.query('DROP TRIGGER IF EXISTS inventory_r2_test_fail_movement ON stock_movements');
    await sequelize.query('DROP FUNCTION IF EXISTS inventory_r2_test_fail_movement()');
    await sequelize.query(`
      CREATE FUNCTION inventory_r2_test_fail_movement() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.reference_id = '${referenceId}' THEN
          RAISE EXCEPTION 'R2 runtime rollback injection';
        END IF;
        RETURN NEW;
      END;
      $$;
    `);
    await sequelize.query(`
      CREATE TRIGGER inventory_r2_test_fail_movement
      BEFORE INSERT ON stock_movements
      FOR EACH ROW EXECUTE FUNCTION inventory_r2_test_fail_movement();
    `);

    try {
      const response = await consume(tokenA1, contextA1, itemId, ids.outletA1, '2', key, 'MANUAL', referenceId);
      expect(response.status).toBe(503);
      expect(response.body.error.code).toBe('DATABASE_ERROR');
      expect((await StockBalanceModel.findOne({ where: { inventoryItemId: itemId, outletId: ids.outletA1 } }))?.quantityOnHand).toBe('10.000000');
      expect(await StockMovementModel.count({ where: { inventoryItemId: itemId, outletId: ids.outletA1, movementType: 'SALE_CONSUMPTION' } })).toBe(0);
      expect(await InventoryIdempotencyKeyModel.count({ where: { restaurantId: ids.restaurantA, outletId: ids.outletA1, idempotencyKey: key } })).toBe(0);
      const audits = await sequelize.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM audit_logs
         WHERE action = 'STOCK_CONSUMED' AND outlet_id = :outletId
           AND metadata->>'referenceId' = :referenceId`,
        { replacements: { outletId: ids.outletA1, referenceId }, type: QueryTypes.SELECT },
      );
      expect(audits[0]?.count).toBe('0');
    } finally {
      await sequelize.query('DROP TRIGGER IF EXISTS inventory_r2_test_fail_movement ON stock_movements');
      await sequelize.query('DROP FUNCTION IF EXISTS inventory_r2_test_fail_movement()');
    }
  });

  it('replays the same idempotency key and payload without a second deduction or ledger entry', async () => {
    const itemId = id();
    await createInventoryItem({ id: itemId, restaurantId: ids.restaurantA, outletId: ids.outletA1, sku: `REPLAY-${itemId.slice(0, 8)}`, openingQuantity: '10' });
    const key = `replay-${id()}`;
    const first = await consume(tokenA1, contextA1, itemId, ids.outletA1, '2', key);
    const replay = await consume(tokenA1, contextA1, itemId, ids.outletA1, '2', key);

    expect(first.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(replay.body.data.movementIds).toEqual(first.body.data.movementIds);
    expect((await StockBalanceModel.findOne({ where: { inventoryItemId: itemId, outletId: ids.outletA1 } }))?.quantityOnHand).toBe('8.000000');
    expect(await StockMovementModel.count({ where: { inventoryItemId: itemId, movementType: 'SALE_CONSUMPTION' } })).toBe(1);
  });

  it('rejects same-key requests with different quantities or inventory items', async () => {
    const firstItemId = id();
    const secondItemId = id();
    await createInventoryItem({ id: firstItemId, restaurantId: ids.restaurantA, outletId: ids.outletA1, sku: `CONFLICT-1-${firstItemId.slice(0, 8)}`, openingQuantity: '10' });
    await createInventoryItem({ id: secondItemId, restaurantId: ids.restaurantA, outletId: ids.outletA1, sku: `CONFLICT-2-${secondItemId.slice(0, 8)}`, openingQuantity: '10' });
    const quantityKey = `quantity-conflict-${id()}`;
    expect((await consume(tokenA1, contextA1, firstItemId, ids.outletA1, '1', quantityKey)).status).toBe(201);
    expect((await consume(tokenA1, contextA1, firstItemId, ids.outletA1, '2', quantityKey)).status).toBe(409);
    const itemKey = `item-conflict-${id()}`;
    expect((await consume(tokenA1, contextA1, firstItemId, ids.outletA1, '1', itemKey)).status).toBe(201);
    const itemConflict = await consume(tokenA1, contextA1, secondItemId, ids.outletA1, '1', itemKey);
    expect(itemConflict.status).toBe(409);
    expect(itemConflict.body.error.code).toBe('RESOURCE_CONFLICT');
  });

  it('allows different idempotency keys to create independent operations', async () => {
    const itemId = id();
    await createInventoryItem({ id: itemId, restaurantId: ids.restaurantA, outletId: ids.outletA1, sku: `INDEPENDENT-${itemId.slice(0, 8)}`, openingQuantity: '10' });
    const first = await consume(tokenA1, contextA1, itemId, ids.outletA1, '2', `independent-1-${id()}`);
    const second = await consume(tokenA1, contextA1, itemId, ids.outletA1, '3', `independent-2-${id()}`);

    expect([first.status, second.status]).toEqual([201, 201]);
    expect((await StockBalanceModel.findOne({ where: { inventoryItemId: itemId, outletId: ids.outletA1 } }))?.quantityOnHand).toBe('5.000000');
    expect(await StockMovementModel.count({ where: { inventoryItemId: itemId, movementType: 'SALE_CONSUMPTION' } })).toBe(2);
  });

  it('rejects insufficient stock without a partial balance, movement, idempotency result, or success audit', async () => {
    const itemId = id();
    await createInventoryItem({ id: itemId, restaurantId: ids.restaurantA, outletId: ids.outletA1, sku: `SHORT-${itemId.slice(0, 8)}`, openingQuantity: '5' });
    const key = `insufficient-${id()}`;
    const auditCountBefore = await AuditLogModel.count({ where: { action: 'STOCK_CONSUMED', actorUserId: ids.userA1, outletId: ids.outletA1 } });
    const response = await consume(tokenA1, contextA1, itemId, ids.outletA1, '6', key);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('BUSINESS_RULE_VIOLATION');
    expect((await StockBalanceModel.findOne({ where: { inventoryItemId: itemId, outletId: ids.outletA1 } }))?.quantityOnHand).toBe('5.000000');
    expect(await StockMovementModel.count({ where: { inventoryItemId: itemId, movementType: 'SALE_CONSUMPTION' } })).toBe(0);
    expect(await InventoryIdempotencyKeyModel.count({ where: { idempotencyKey: key } })).toBe(0);
    expect(await AuditLogModel.count({ where: { action: 'STOCK_CONSUMED', actorUserId: ids.userA1, outletId: ids.outletA1 } })).toBe(auditCountBefore);
  });

  it('serializes concurrent consumption against the same balance without overselling', async () => {
    const itemId = id();
    await createInventoryItem({ id: itemId, restaurantId: ids.restaurantA, outletId: ids.outletA1, sku: `RACE-${itemId.slice(0, 8)}`, openingQuantity: '10' });
    const results = await Promise.all([
      consume(tokenA1, contextA1, itemId, ids.outletA1, '6', `race-1-${id()}`),
      consume(tokenA1, contextA1, itemId, ids.outletA1, '6', `race-2-${id()}`),
    ]);

    expect(results.filter((result) => result.status === 201)).toHaveLength(1);
    expect(results.filter((result) => result.status === 400)).toHaveLength(1);
    expect((await StockBalanceModel.findOne({ where: { inventoryItemId: itemId, outletId: ids.outletA1 } }))?.quantityOnHand).toBe('4.000000');
    expect(await StockMovementModel.count({ where: { inventoryItemId: itemId, movementType: 'SALE_CONSUMPTION' } })).toBe(1);
    const movement = await StockMovementModel.findOne({ where: { inventoryItemId: itemId, movementType: 'SALE_CONSUMPTION' } });
    expect(await AuditLogModel.count({ where: { action: 'STOCK_CONSUMED', resourceId: movement?.id } })).toBe(1);
  });

  it('rejects foreign outlet inventory and restaurant-wide inventory at an unselected outlet', async () => {
    expect((await consume(tokenA1, contextA1, inventoryItemA2, ids.outletA2)).status).toBe(403);
    expect((await consume(tokenA1, contextA1, inventoryItemRestaurantWide, ids.outletA2)).status).toBe(403);
  });

  it('rejects cross-restaurant and cross-organization items even when tenant headers are forged', async () => {
    expect((await consume(tokenA1, contextA1, inventoryItemB1, ids.outletB1)).status).toBe(403);
    const forgedOrganization = await consume(tokenA1, { ...contextA1, organizationId: ids.organizationB }, inventoryItemA1);
    expect(forgedOrganization.status).toBe(403);
    const forgedWorkspace = await consume(tokenA1, { ...contextA1, workspaceId: ids.workspaceB }, inventoryItemA1);
    expect(forgedWorkspace.status).toBe(403);
    const forgedRestaurant = await consume(tokenA1, { ...contextA1, restaurantId: ids.restaurantB }, inventoryItemA1);
    expect(forgedRestaurant.status).toBe(403);
    const forgedOutlet = await consume(tokenA1, { ...contextA1, outletId: ids.outletB1 }, inventoryItemA1);
    expect(forgedOutlet.status).toBe(403);
  });

  it('allows the authorized A2 operator at A2 but denies A2 access to A1-restricted inventory', async () => {
    const a2 = await consume(tokenA2, contextA2, inventoryItemA2, ids.outletA2);
    expect(a2.status).toBe(201);
    expect((await consume(tokenA2, contextA2, inventoryItemA1, ids.outletA2)).status).toBeGreaterThanOrEqual(400);
  });

  it('allows the B1 operator to consume B1 inventory but denies access to A1 inventory', async () => {
    expect((await consume(tokenB1, contextB1, inventoryItemB1, ids.outletB1)).status).toBe(201);
    expect((await consume(tokenB1, contextB1, inventoryItemA1, ids.outletA1)).status).toBe(403);
  });

  it('denies unauthenticated, unauthorized, and inactive operators', async () => {
    expect((await request(app).post('/api/v1/inventory/stock/consume').send({})).status).toBe(401);
    expect((await consume(tokenUnauthorized, contextA1, inventoryItemA1)).status).toBe(403);
    const inactive = await request(app).post('/api/v1/auth/login').send({
      email: inactiveEmail,
      password: 'RuntimeInactive123!',
    });
    expect(inactive.status).toBe(403);
  });

  it('accepts manual traceability metadata only and validates idempotency key length', async () => {
    const itemId = id();
    await createInventoryItem({ id: itemId, restaurantId: ids.restaurantA, outletId: ids.outletA1, sku: `SOURCE-${itemId.slice(0, 8)}`, openingQuantity: '10' });
    const invalidSource = await consume(tokenA1, contextA1, itemId, ids.outletA1, '1', `source-${id()}`, 'KOT');
    expect(invalidSource.status).toBe(400);
    const noReference = await consume(tokenA1, contextA1, itemId, ids.outletA1, '1', `manual-no-ref-${id()}`, null, null);
    expect(noReference.status).toBe(201);
    const invalidKey = await request(app)
      .post('/api/v1/inventory/stock/consume')
      .set('Authorization', `Bearer ${tokenA1}`)
      .set('X-Organization-Id', ids.organizationA)
      .set('X-Workspace-Id', ids.workspaceA)
      .set('X-Restaurant-Id', ids.restaurantA)
      .set('X-Outlet-Id', ids.outletA1)
      .set('Idempotency-Key', 'x'.repeat(121))
      .send({ inventoryItemId: itemId, outletId: ids.outletA1, quantity: '1' });
    expect(invalidKey.status).toBe(400);
  });

  it('does not create a success audit for rejected stock operations', async () => {
    const itemId = id();
    await createInventoryItem({ id: itemId, restaurantId: ids.restaurantA, outletId: ids.outletA1, sku: `DENIED-${itemId.slice(0, 8)}`, openingQuantity: '1' });
    const auditCountBefore = await AuditLogModel.count({ where: { action: 'STOCK_CONSUMED', actorUserId: ids.userA1, outletId: ids.outletA1 } });
    const denied = await consume(tokenA1, contextA1, itemId, ids.outletA1, '2');

    expect(denied.status).toBe(400);
    expect(await AuditLogModel.count({ where: { action: 'STOCK_CONSUMED', actorUserId: ids.userA1, outletId: ids.outletA1 } })).toBe(auditCountBefore);
  });

  it('persists adjustments with weighted cost, movement traceability, audit, and idempotent replay', async () => {
    const itemId = id();
    const key = `adjust-${id()}`;
    await createInventoryItem({ id: itemId, restaurantId: ids.restaurantA, outletId: ids.outletA1, sku: `ADJUST-${itemId.slice(0, 8)}`, openingQuantity: '10' });
    await StockBalanceModel.update({
      averageCost: '4',
      quantityReserved: '3',
      quantityAvailable: '7',
    }, { where: { inventoryItemId: itemId, outletId: ids.outletA1 } });

    const reservedStockRemoval = await adjust(tokenA1, contextA1, {
      inventoryItemId: itemId, outletId: ids.outletA1, quantity: '8', direction: 'OUT', reason: 'Count correction',
    }, `reserved-${id()}`);
    expect(reservedStockRemoval.status).toBe(400);
    expect((await StockBalanceModel.findOne({ where: { inventoryItemId: itemId, outletId: ids.outletA1 } }))?.quantityOnHand).toBe('10.000000');

    const adjustmentInput = {
      inventoryItemId: itemId, outletId: ids.outletA1, quantity: '5', direction: 'IN' as const,
      reason: 'Supplier cost correction', unitCost: '10',
    };
    const first = await adjust(tokenA1, contextA1, adjustmentInput, key);
    const replay = await adjust(tokenA1, contextA1, adjustmentInput, key);
    const changedPayload = await adjust(tokenA1, contextA1, { ...adjustmentInput, quantity: '6' }, key);

    expect(first.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(replay.body.data.movementIds).toEqual(first.body.data.movementIds);
    expect(changedPayload.status).toBe(409);
    const balance = await StockBalanceModel.findOne({ where: { inventoryItemId: itemId, outletId: ids.outletA1 } });
    expect(balance).toMatchObject({
      quantityOnHand: '15.000000',
      quantityReserved: '3.000000',
      quantityAvailable: '12.000000',
      averageCost: '6.000000',
    });
    const movement = await StockMovementModel.findOne({ where: { inventoryItemId: itemId, movementType: 'ADJUSTMENT_IN' } });
    expect(movement).toMatchObject({
      quantity: '5.000000',
      unitCost: '10.000000',
      totalCost: '50.000000',
      balanceBefore: '10.000000',
      balanceAfter: '15.000000',
      reason: 'Supplier cost correction',
      actorUserId: ids.userA1,
      idempotencyKey: key,
    });
    expect(await StockMovementModel.count({ where: { inventoryItemId: itemId, movementType: 'ADJUSTMENT_IN' } })).toBe(1);
    expect(await AuditLogModel.count({ where: { action: 'STOCK_ADJUSTED', resourceId: movement?.id, actorUserId: ids.userA1 } })).toBe(1);
  });

  it('transfers only available stock and persists balanced source/destination movements', async () => {
    const itemId = id();
    await createInventoryItem({ id: itemId, restaurantId: ids.restaurantA, outletId: ids.outletA1, sku: `TRANSFER-${itemId.slice(0, 8)}`, openingQuantity: '10' });
    await StockBalanceModel.update({
      quantityReserved: '3',
      quantityAvailable: '7',
    }, { where: { inventoryItemId: itemId, outletId: ids.outletA1 } });
    await StockBalanceModel.create({
      inventoryItemId: itemId,
      outletId: ids.outletA2,
      quantityOnHand: '0',
      quantityReserved: '0',
      quantityAvailable: '0',
      averageCost: '0',
      lastMovementAt: null,
      version: 1,
    } as never);

    const reserved = await transfer(tokenRestaurantA, contextA1, {
      inventoryItemId: itemId, fromOutletId: ids.outletA1, toOutletId: ids.outletA2, quantity: '8',
    }, `reserved-transfer-${id()}`);
    expect(reserved.status).toBe(400);
    expect(await StockMovementModel.count({ where: { inventoryItemId: itemId, movementType: ['TRANSFER_OUT', 'TRANSFER_IN'] } })).toBe(0);

    const completed = await transfer(tokenRestaurantA, contextA1, {
      inventoryItemId: itemId, fromOutletId: ids.outletA1, toOutletId: ids.outletA2, quantity: '3',
    }, `transfer-${id()}`);
    expect(completed.status).toBe(201);
    const source = await StockBalanceModel.findOne({ where: { inventoryItemId: itemId, outletId: ids.outletA1 } });
    const destination = await StockBalanceModel.findOne({ where: { inventoryItemId: itemId, outletId: ids.outletA2 } });
    expect(source).toMatchObject({ quantityOnHand: '7.000000', quantityReserved: '3.000000', quantityAvailable: '4.000000' });
    expect(destination).toMatchObject({ quantityOnHand: '3.000000', quantityAvailable: '3.000000' });
    expect(completed.body.data.movements.map((movement: { movementType: string }) => movement.movementType).sort())
      .toEqual(['TRANSFER_IN', 'TRANSFER_OUT']);
    expect(completed.body.data.movements[0].referenceId).toBe(completed.body.data.movements[1].referenceId);
  });

  it('forces list filters to authenticated tenant context and hides foreign movement details', async () => {
    const movementA1 = await StockMovementModel.create({
      restaurantId: ids.restaurantA,
      outletId: ids.outletA1,
      inventoryItemId: inventoryItemA1,
      movementType: 'ADJUSTMENT_IN',
      quantity: '1',
      unitCost: null,
      totalCost: null,
      balanceBefore: '100',
      balanceAfter: '101',
      referenceType: 'ADJUSTMENT',
      referenceId: 'scope-a1',
      reason: 'Runtime scope test',
      notes: null,
      batchNumber: null,
      lotNumber: null,
      expiryDate: null,
      idempotencyKey: null,
      actorUserId: ids.userA1,
    } as never);
    const foreignMovement = await StockMovementModel.create({
      restaurantId: ids.restaurantB,
      outletId: ids.outletB1,
      inventoryItemId: inventoryItemB1,
      movementType: 'ADJUSTMENT_IN',
      quantity: '1',
      unitCost: null,
      totalCost: null,
      balanceBefore: '10',
      balanceAfter: '11',
      referenceType: 'ADJUSTMENT',
      referenceId: 'scope-b1',
      reason: 'Runtime foreign scope test',
      notes: null,
      batchNumber: null,
      lotNumber: null,
      expiryDate: null,
      idempotencyKey: null,
      actorUserId: ids.userB1,
    } as never);

    const stockResponse = await getInventory(
      `/api/v1/inventory/stock?restaurantId=${ids.restaurantB}&outletId=${ids.outletA2}`,
      tokenRestaurantA,
      contextA1,
    );
    expect(stockResponse.status).toBe(200);
    expect(stockResponse.body.data.length).toBeGreaterThan(0);
    expect(stockResponse.body.data.every((entry: { balance: { outletId: string } }) => entry.balance.outletId === ids.outletA1)).toBe(true);

    const categoriesResponse = await getInventory(
      `/api/v1/inventory/categories?restaurantId=${ids.restaurantB}`,
      tokenRestaurantA,
      contextA1,
    );
    expect(categoriesResponse.status).toBe(200);
    expect(categoriesResponse.body.data.every((category: { restaurantId: string }) => category.restaurantId === ids.restaurantA)).toBe(true);

    const unitsResponse = await getInventory(
      `/api/v1/inventory/units?restaurantId=${ids.restaurantB}`,
      tokenRestaurantA,
      contextA1,
    );
    expect(unitsResponse.status).toBe(200);
    expect(unitsResponse.body.data.every((unit: { restaurantId: string }) => unit.restaurantId === ids.restaurantA)).toBe(true);

    const itemStockResponse = await getInventory(
      `/api/v1/inventory/stock/${inventoryItemA1}?outletId=${ids.outletA2}`,
      tokenRestaurantA,
      contextA1,
    );
    expect(itemStockResponse.status).toBe(200);
    expect(itemStockResponse.body.data.outletId).toBe(ids.outletA1);

    const movementsResponse = await getInventory(
      `/api/v1/inventory/movements?restaurantId=${ids.restaurantB}&outletId=${ids.outletA2}&movementType=ADJUSTMENT_IN&referenceId=scope-a1`,
      tokenRestaurantA,
      contextA1,
    );
    expect(movementsResponse.status).toBe(200);
    expect(movementsResponse.body.data.length).toBe(1);
    expect(movementsResponse.body.data[0]).toMatchObject({
      id: movementA1.id,
      restaurantId: ids.restaurantA,
      outletId: ids.outletA1,
    });

    const foreignDetail = await getInventory(`/api/v1/inventory/movements/${foreignMovement.id}`, tokenRestaurantA, contextA1);
    expect(foreignDetail.status).toBe(404);
  });

  it('migrates and evaluates outlet reorder settings with deterministic paging and recommendations', async () => {
    const sequelize = databaseManager.getSequelize();
    if (!sequelize) throw new Error('PostgreSQL runtime database is unavailable.');
    const migrations = await sequelize.query<{ count: string }>(
      'SELECT count(*)::text AS count FROM schema_migrations',
      { type: QueryTypes.SELECT },
    );
    expect(Number(migrations[0]?.count)).toBeGreaterThanOrEqual(29);
    expect(await PermissionModel.count({ where: { domain: 'inventory-reorder', scope: 'OUTLET' } })).toBe(2);

    const riceId = id();
    const milkId = id();
    const oilId = id();
    const maxStockId = id();
    const disabledId = id();
    await createInventoryItem({ id: riceId, restaurantId: ids.restaurantA, outletId: ids.outletA1, sku: `RICE-${riceId.slice(0, 8)}`, openingQuantity: '4' });
    await createInventoryItem({ id: milkId, restaurantId: ids.restaurantA, outletId: ids.outletA1, sku: `MILK-${milkId.slice(0, 8)}`, openingQuantity: '15' });
    await createInventoryItem({ id: oilId, restaurantId: ids.restaurantA, outletId: ids.outletA1, sku: `OIL-${oilId.slice(0, 8)}`, openingQuantity: '5' });
    await createInventoryItem({ id: maxStockId, restaurantId: ids.restaurantA, outletId: ids.outletA1, sku: `MAX-${maxStockId.slice(0, 8)}`, openingQuantity: '4' });
    await createInventoryItem({ id: disabledId, restaurantId: ids.restaurantA, outletId: ids.outletA1, sku: `DISABLED-${disabledId.slice(0, 8)}`, openingQuantity: '0' });

    const configs = [
      { inventoryItemId: riceId, reorderPoint: '10', reorderQuantity: '20', enabled: true },
      { inventoryItemId: milkId, reorderPoint: '10', reorderQuantity: '10', enabled: true },
      { inventoryItemId: oilId, reorderPoint: '5', reorderQuantity: '15', enabled: true },
      { inventoryItemId: maxStockId, reorderPoint: '10', reorderQuantity: '10', maximumStockLevel: '30', enabled: true },
      { inventoryItemId: disabledId, reorderPoint: '10', reorderQuantity: '20', enabled: false },
    ];
    for (const config of configs) {
      const response = await putReorderConfiguration(tokenA1, contextA1, config);
      expect(response.status).toBe(200);
      expect(response.body.data.outletId).toBe(ids.outletA1);
    }

    const low = await getInventory('/api/v1/inventory/stock-alerts?page=1&pageSize=2', tokenA1, contextA1);
    expect(low.status).toBe(200);
    expect(low.body.pagination).toMatchObject({ page: 1, pageSize: 2, total: 3, totalPages: 2 });
    expect(low.body.data.map((alert: { inventoryItemId: string }) => alert.inventoryItemId)).toEqual([maxStockId, riceId]);
    expect(low.body.data.find((alert: { inventoryItemId: string }) => alert.inventoryItemId === riceId))
      .toMatchObject({ availableStock: '4.000000', status: 'LOW', recommendedReplenishmentQuantity: '20.000000' });
    const page2 = await getInventory('/api/v1/inventory/stock-alerts?page=2&pageSize=2', tokenA1, contextA1);
    expect(page2.body.data.map((alert: { inventoryItemId: string }) => alert.inventoryItemId)).toEqual([oilId]);
    expect(new Set([...low.body.data, ...page2.body.data].map((alert: { inventoryItemId: string }) => alert.inventoryItemId)).size).toBe(3);

    const normal = await getInventory('/api/v1/inventory/stock-alerts?status=NORMAL', tokenA1, contextA1);
    expect(normal.status).toBe(200);
    expect(normal.body.data).toHaveLength(1);
    expect(normal.body.data[0]).toMatchObject({ inventoryItemId: milkId, status: 'NORMAL', recommendedReplenishmentQuantity: null });

    const maxAlert = await getInventory(`/api/v1/inventory/stock-alerts?inventoryItemId=${maxStockId}`, tokenA1, contextA1);
    expect(maxAlert.body.data[0]).toMatchObject({ inventoryItemId: maxStockId, recommendedReplenishmentQuantity: '26' });

    const updated = await putReorderConfiguration(tokenA1, contextA1, { ...configs[0], reorderPoint: '3' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.reorderPoint).toBe('3.000000');
    const riceNormal = await getInventory(`/api/v1/inventory/stock-alerts?inventoryItemId=${riceId}&status=ALL`, tokenA1, contextA1);
    expect(riceNormal.body.data[0]).toMatchObject({ status: 'NORMAL', recommendedReplenishmentQuantity: null });
    await putReorderConfiguration(tokenA1, contextA1, configs[0]);

    expect(await InventoryReorderConfigModel.count({ where: { inventoryItemId: riceId, outletId: ids.outletA1 } })).toBe(1);
    expect(await AuditLogModel.count({ where: { action: 'REORDER_CONFIG_CREATED', resourceType: 'INVENTORY_REORDER_CONFIG', outletId: ids.outletA1 } })).toBeGreaterThanOrEqual(4);
    expect(await AuditLogModel.count({ where: { action: 'REORDER_CONFIG_UPDATED', resourceType: 'INVENTORY_REORDER_CONFIG', outletId: ids.outletA1 } })).toBeGreaterThanOrEqual(2);
  });

  it('enforces reorder capability, outlet scope, forged context, and audit transaction rollback', async () => {
    const sequelize = databaseManager.getSequelize();
    if (!sequelize) throw new Error('PostgreSQL runtime database is unavailable.');
    const riceId = id();
    await createInventoryItem({ id: riceId, restaurantId: ids.restaurantA, outletId: ids.outletA1, sku: `SCOPE-${riceId.slice(0, 8)}`, openingQuantity: '4' });
    const config = { inventoryItemId: riceId, reorderPoint: '10', reorderQuantity: '20', enabled: true };
    expect((await putReorderConfiguration(tokenA1, contextA1, config)).status).toBe(200);

    expect((await getInventory('/api/v1/inventory/stock-alerts', tokenUnauthorized, contextA1)).status).toBe(403);
    expect((await putReorderConfiguration(tokenA2, contextA2, { ...config, inventoryItemId: inventoryItemA2 })).status).toBe(403);
    expect((await getInventory('/api/v1/inventory/stock-alerts', tokenA1, contextA2)).status).toBe(403);
    expect((await getInventory('/api/v1/inventory/stock-alerts', tokenA1, contextB1)).status).toBe(403);
    expect((await getInventory('/api/v1/inventory/stock-alerts', tokenA1, { ...contextA1, organizationId: ids.organizationB })).status).toBe(403);
    expect((await getInventory('/api/v1/inventory/stock-alerts', tokenA1, { ...contextA1, workspaceId: ids.workspaceB })).status).toBe(403);
    expect((await getInventory('/api/v1/inventory/stock-alerts', tokenA1, { ...contextA1, restaurantId: ids.restaurantB })).status).toBe(403);
    expect((await getInventory('/api/v1/inventory/stock-alerts', tokenA1, { ...contextA1, outletId: ids.outletB1 })).status).toBe(403);
    expect((await getInventory(`/api/v1/inventory/stock-alerts?outletId=${ids.outletB1}`, tokenA1, contextA1)).status).toBe(400);
    expect((await putReorderConfiguration(tokenA1, contextA1, { ...config, inventoryItemId: inventoryItemB1 })).status).toBe(404);
    expect((await putReorderConfiguration(tokenA1, contextA1, { ...config, inventoryItemId: inventoryItemA2 })).status).toBe(404);

    const managePermission = await PermissionModel.findOne({
      where: { domain: 'inventory-reorder', action: 'MANAGE', scope: 'OUTLET', status: 'ACTIVE' },
    });
    if (!managePermission) throw new Error('Inventory reorder MANAGE permission was not seeded.');
    const manageGrant = await RolePermissionModel.findOne({ where: { roleId: ids.roleA1, permissionId: managePermission.id } });
    if (!manageGrant) throw new Error('Expected A1 MANAGE capability grant.');
    await manageGrant.destroy();
    expect((await putReorderConfiguration(tokenA1, contextA1, { ...config, reorderPoint: '9' })).status).toBe(403);
    await manageGrant.restore();
    expect((await putReorderConfiguration(tokenA1, contextA1, { ...config, reorderPoint: '9' })).status).toBe(200);

    const prior = await InventoryReorderConfigModel.findOne({ where: { inventoryItemId: riceId, outletId: ids.outletA1 } });
    if (!prior) throw new Error('Expected the A1 reorder configuration to persist.');
    const priorAuditCount = await AuditLogModel.count({ where: { action: 'REORDER_CONFIG_UPDATED', resourceId: prior.id } });
    await sequelize.query('DROP TRIGGER IF EXISTS inventory_reorder_test_fail_audit ON audit_logs');
    await sequelize.query('DROP FUNCTION IF EXISTS inventory_reorder_test_fail_audit()');
    await sequelize.query(`
      CREATE FUNCTION inventory_reorder_test_fail_audit() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.action IN ('REORDER_CONFIG_CREATED', 'REORDER_CONFIG_UPDATED') THEN
          RAISE EXCEPTION 'Prompt 059 audit rollback injection';
        END IF;
        RETURN NEW;
      END;
      $$;
    `);
    await sequelize.query(`
      CREATE TRIGGER inventory_reorder_test_fail_audit
      BEFORE INSERT ON audit_logs
      FOR EACH ROW EXECUTE FUNCTION inventory_reorder_test_fail_audit();
    `);
    try {
      const failed = await putReorderConfiguration(tokenA1, contextA1, { ...config, reorderPoint: '8' });
      expect(failed.status).toBeGreaterThanOrEqual(500);
      expect((await InventoryReorderConfigModel.findOne({ where: { inventoryItemId: riceId, outletId: ids.outletA1 } }))?.reorderPoint)
        .toBe(prior.reorderPoint);
      expect(await AuditLogModel.count({ where: { action: 'REORDER_CONFIG_UPDATED', resourceId: prior.id } })).toBe(priorAuditCount);
    } finally {
      await sequelize.query('DROP TRIGGER IF EXISTS inventory_reorder_test_fail_audit ON audit_logs');
      await sequelize.query('DROP FUNCTION IF EXISTS inventory_reorder_test_fail_audit()');
    }
  });

  it('pages more than 100 inventory items with stable scoped search and category filtering', async () => {
    const search = `PROMPT067R-${id()}`;
    const rows = Array.from({ length: 105 }, (_, index) => {
      const suffix = String(index).padStart(3, '0');
      return {
        id: id(),
        restaurantId: ids.restaurantA,
        outletId: ids.outletA1,
        categoryId: ids.categoryA,
        unitId: ids.unitA,
        sku: `${search}-${suffix}`,
        name: `${search}-${suffix}`,
        description: null,
        itemType: 'RAW_MATERIAL',
        status: 'ACTIVE',
        minimumStockLevel: '0',
        reorderLevel: '2',
        reorderQuantity: '5',
        maximumStockLevel: null,
        trackBatch: false,
        trackExpiry: false,
        isPerishable: false,
        defaultCost: '1',
        barcode: null,
      };
    });
    const foreignOutletRow = {
      ...rows[0]!,
      id: id(),
      outletId: ids.outletA2,
      sku: `${search}-FOREIGN`,
      name: `${search}-FOREIGN`,
    };
    await InventoryItemModel.bulkCreate([...rows, foreignOutletRow] as never[]);

    const idsAcrossPages: string[] = [];
    for (let page = 1; page <= 6; page += 1) {
      const response = await getInventory(
        `/api/v1/inventory/items?categoryId=${ids.categoryA}&search=${encodeURIComponent(search)}&page=${page}&pageSize=20&sortBy=name&sortOrder=asc`,
        tokenRestaurantA,
        contextA1,
      );
      expect(response.status).toBe(200);
      expect(response.body.pagination).toMatchObject({
        page,
        pageSize: 20,
        total: 105,
        totalPages: 6,
      });
      idsAcrossPages.push(...response.body.data.map((item: { id: string }) => item.id));
      expect(response.body.data.some((item: { id: string }) => item.id === foreignOutletRow.id)).toBe(false);
    }
    expect(idsAcrossPages).toHaveLength(105);
    expect(new Set(idsAcrossPages).size).toBe(105);
    expect(new Set(idsAcrossPages)).toEqual(new Set(rows.map((row) => row.id)));
  });
});
