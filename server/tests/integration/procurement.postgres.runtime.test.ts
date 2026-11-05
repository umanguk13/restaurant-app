import { randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../../src/app';
import { loadConfig } from '../../src/config/env';
import { createDatabaseManager, DatabaseManager } from '../../src/infrastructure/database/sequelize';
import { OrganizationModel, WorkspaceModel, RestaurantModel, OutletModel } from '../../src/modules/tenancy/infrastructure/models';
import { UserModel, RoleModel, PermissionModel, RolePermissionModel, UserRoleAssignmentModel } from '../../src/modules/access/infrastructure/models';
import { InventoryCategoryModel, InventoryUnitModel, InventoryItemModel, StockBalanceModel, StockMovementModel } from '../../src/modules/inventory/infrastructure/models';
import { SupplierModel, PurchaseOrderModel, PurchaseOrderItemModel, GoodsReceiptModel } from '../../src/modules/procurement/infrastructure/models';
import { AuditLogModel } from '../../src/modules/audit/infrastructure/models';

const runtime = process.env.PROCUREMENT_RUNTIME === '1' ? describe : describe.skip;

runtime('Purchase-order and goods-receipt PostgreSQL HTTP acceptance', () => {
  jest.setTimeout(120000);
  const ids = Object.fromEntries([
    'organization', 'workspace', 'restaurant', 'outlet', 'otherOutlet', 'foreignRestaurant',
    'foreignOutlet', 'user', 'reader', 'role', 'readerRole', 'unit', 'category', 'item', 'supplier', 'foreignSupplier',
  ].map((key) => [key, randomUUID()]));
  let manager: DatabaseManager;
  let app: ReturnType<typeof createApp>;
  let token: string;
  let readerToken: string;
  let poId: string;
  let lineId: string;
  let receiptId: string;
  const postKey = randomUUID();
  const password = 'Synthetic067R2Pass!';
  const base = '/api/v1/procurement';
  const headers = (accessToken = token, outletId = ids['outlet']) => ({
    Authorization: `Bearer ${accessToken}`,
    'x-organization-id': ids['organization'],
    'x-workspace-id': ids['workspace'],
    'x-restaurant-id': ids['restaurant'],
    'x-outlet-id': outletId,
  });

  beforeAll(async () => {
    const url = process.env.PROCUREMENT_RUNTIME_DATABASE_URL;
    if (!url || !/^restaurant_prompt067r2_[a-z0-9_]+$/.test(new URL(url).pathname.slice(1))) {
      throw new Error('PROCUREMENT_RUNTIME_DATABASE_URL must explicitly identify a disposable restaurant_prompt067r2_* database.');
    }
    const config = loadConfig({
      NODE_ENV: 'test', DATABASE_URL: url, LOG_LEVEL: 'silent', REDIS_ENABLED: 'false',
      JWT_ACCESS_SECRET: '067r2-runtime-access-synthetic-0123456789',
      JWT_REFRESH_SECRET: '067r2-runtime-refresh-synthetic-9876543210',
    });
    manager = createDatabaseManager(config.database);
    app = createApp({ config, databaseManager: manager });
    await manager.authenticate();
    await OrganizationModel.create({ id: ids['organization'], code: ids['organization'], name: 'R2 Runtime', status: 'ACTIVE' });
    await WorkspaceModel.create({ id: ids['workspace'], organizationId: ids['organization'], code: 'R2', name: 'Runtime', status: 'ACTIVE' });
    for (const key of ['restaurant', 'foreignRestaurant']) {
      await RestaurantModel.create({ id: ids[key], workspaceId: ids['workspace'], code: key, name: key, status: 'ACTIVE', currency: 'USD', timezone: 'UTC', locale: 'en-US', legalName: null });
    }
    for (const key of ['outlet', 'otherOutlet', 'foreignOutlet']) {
      await OutletModel.create({
        id: ids[key], restaurantId: key === 'foreignOutlet' ? ids['foreignRestaurant'] : ids['restaurant'],
        code: key, name: key, status: 'ACTIVE', addressLine1: '1 Test Street', city: 'Test', country: 'US',
        timezone: 'UTC', currency: 'USD', addressLine2: null, state: null, postalCode: null, phone: null, email: null,
      });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    for (const key of ['user', 'reader']) {
      const roleId = key === 'user' ? ids['role'] : ids['readerRole'];
      await UserModel.create({
        id: ids[key], organizationId: ids['organization'], email: `${ids[key]}@example.com`,
        firstName: 'Runtime', lastName: key, status: 'ACTIVE', passwordHash, displayName: null, phone: null,
      });
      await RoleModel.create({ id: roleId, organizationId: ids['organization'], code: key, name: key, status: 'ACTIVE', description: null });
      await UserRoleAssignmentModel.create({ userId: ids[key], roleId, scopeType: 'OUTLET', scopeId: ids['outlet'] });
      const permissions = await PermissionModel.findAll({ where: { domain: ['procurement-purchase-orders', 'procurement-goods-receipts'], status: 'ACTIVE' } });
      await RolePermissionModel.bulkCreate(permissions.filter((p) => key === 'user' || p.action === 'READ').map((p) => ({ roleId, permissionId: p.id })));
    }
    // Approval is a restaurant-level capability; read-only users never receive this assignment.
    await UserRoleAssignmentModel.create({ userId: ids['user'], roleId: ids['role'], scopeType: 'RESTAURANT', scopeId: ids['restaurant'] });
    await InventoryCategoryModel.create({ id: ids['category'], restaurantId: ids['restaurant'], code: 'RAW', name: 'Raw', status: 'ACTIVE', description: null });
    await InventoryUnitModel.create({
      id: ids['unit'], restaurantId: ids['restaurant'], code: 'KG', name: 'Kilogram', symbol: 'kg',
      unitType: 'WEIGHT', baseUnitCode: null, conversionFactor: '1', precision: 6, status: 'ACTIVE',
    });
    await InventoryItemModel.create({
      id: ids['item'], restaurantId: ids['restaurant'], outletId: ids['outlet'], categoryId: ids['category'], unitId: ids['unit'],
      sku: 'R2-RICE', name: 'Rice', description: null, itemType: 'RAW_MATERIAL', status: 'ACTIVE',
      minimumStockLevel: '0', reorderLevel: '5', reorderQuantity: '10', maximumStockLevel: null,
      trackBatch: false, trackExpiry: false, isPerishable: false, defaultCost: '2', barcode: null,
    });
    await StockBalanceModel.create({
      inventoryItemId: ids['item'], outletId: ids['outlet'], quantityOnHand: '20', quantityAvailable: '20',
      quantityReserved: '0', averageCost: '2', version: 1, lastMovementAt: null,
    });
    for (const key of ['supplier', 'foreignSupplier']) {
      await SupplierModel.create({
        id: ids[key], restaurantId: key === 'supplier' ? ids['restaurant'] : ids['foreignRestaurant'],
        code: key, name: key, currencyCode: 'USD', status: 'ACTIVE',
        legalName: null, contactPerson: null, email: null, phone: null, alternatePhone: null,
        addressLine1: null, addressLine2: null, city: null, state: null, postalCode: null, country: null,
        taxIdentifier: null, paymentTerms: null, creditLimit: null, notes: null,
      });
    }
    const login = async (key: string) => {
      const result = await request(app).post('/api/v1/auth/login').send({ email: `${ids[key]}@example.com`, password });
      expect(result.status).toBe(200);
      return result.body.data.accessToken as string;
    };
    token = await login('user');
    readerToken = await login('reader');
  });

  afterAll(async () => { await manager?.close(); });

  it('persists supported draft edits and calculates authoritative totals', async () => {
    const created = await request(app).post(`${base}/purchase-orders`).set(headers()).set('Idempotency-Key', randomUUID()).send({
      restaurantId: ids['restaurant'], outletId: ids['outlet'], supplierId: ids['supplier'],
      orderDate: '2026-10-14', currencyCode: 'USD',
      items: [{ inventoryItemId: ids['item'], unitId: ids['unit'], orderedQuantity: '5', unitCost: '4' }],
    });
    expect(created.status).toBe(201);
    poId = created.body.data.id;
    const updated = await request(app).patch(`${base}/purchase-orders/${poId}`).set(headers()).send({
      notes: 'Runtime persisted header', shippingAmount: '2.5', termsAndConditions: 'Net 30', expectedDeliveryDate: '2026-10-20',
      items: [{ inventoryItemId: ids['item'], unitId: ids['unit'], orderedQuantity: '6', unitCost: '4', notes: 'Runtime persisted line' }],
    });
    expect(updated.status).toBe(200);
    expect(Number(updated.body.data.totalAmount)).toBe(26.5);
    const persisted = await PurchaseOrderModel.findByPk(poId);
    expect(persisted?.notes).toBe('Runtime persisted header');
    expect(Number(persisted?.totalAmount)).toBe(26.5);
    const lines = await PurchaseOrderItemModel.findAll({ where: { purchaseOrderId: poId } });
    expect(lines).toHaveLength(1);
    expect(Number(lines[0].orderedQuantity)).toBe(6);
    expect(lines[0].notes).toBe('Runtime persisted line');
    lineId = lines[0].id;
    const cleared = await request(app).patch(`${base}/purchase-orders/${poId}`).set(headers()).send({
      notes: null, termsAndConditions: null, expectedDeliveryDate: null,
    });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data).toMatchObject({ notes: null, termsAndConditions: null, expectedDeliveryDate: null });
    expect(Number(cleared.body.data.totalAmount)).toBe(26.5);
    lineId = cleared.body.data.items[0].id;
  });

  it('rejects invalid values, forged totals, and a supplier owned by another restaurant without changing the draft', async () => {
    const invalidCreate = await request(app).post(`${base}/purchase-orders`).set(headers()).send({
      restaurantId: ids['restaurant'], outletId: ids['outlet'], supplierId: ids['supplier'],
      orderDate: '2026-10-14', currencyCode: 'USD', shippingAmount: '-1',
      items: [{ inventoryItemId: ids['item'], unitId: ids['unit'], orderedQuantity: '5', unitCost: '4' }],
    });
    expect(invalidCreate.status).toBe(400);
    for (const input of [
      { shippingAmount: '-1' }, { totalAmount: '0' }, { supplierId: ids['foreignSupplier'] },
      { items: [{ inventoryItemId: ids['item'], unitId: ids['unit'], orderedQuantity: '-1', unitCost: '4' }] },
    ]) {
      const response = await request(app).patch(`${base}/purchase-orders/${poId}`).set(headers()).send(input);
      expect({ input, status: response.status, body: response.body }).toMatchObject({ status: 400 });
    }
    expect(Number((await PurchaseOrderModel.findByPk(poId))?.totalAmount)).toBe(26.5);
  });

  it('denies read-only mutations, cross-restaurant reads, and forged foreign context', async () => {
    const denied = await request(app).patch(`${base}/purchase-orders/${poId}`).set(headers(readerToken)).send({ notes: 'Forbidden' });
    expect(denied.status).toBe(403);
    const forged = await request(app).patch(`${base}/purchase-orders/${poId}`).set(headers(readerToken, ids['foreignOutlet'])).send({ notes: 'Forged' });
    expect(forged.status).toBe(403);
    const foreign = await request(app).get(`${base}/suppliers/${ids['foreignSupplier']}`).set(headers());
    expect(foreign.status).toBe(403);
  });

  it('filters the outlet list and follows the existing submit/approve lifecycle', async () => {
    const list = await request(app).get(`${base}/purchase-orders`).query({ restaurantId: ids['restaurant'], outletId: ids['otherOutlet'] }).set(headers(token, ids['otherOutlet']));
    expect(list.status).toBe(200);
    expect(list.body.data).toEqual([]);
    expect((await request(app).post(`${base}/purchase-orders/${poId}/submit`).set(headers()).send({})).status).toBe(200);
    expect((await request(app).post(`${base}/purchase-orders/${poId}/approve`).set(headers()).send({})).status).toBe(200);
    const denied = await request(app).patch(`${base}/purchase-orders/${poId}`).set(headers()).send({ notes: 'Not editable' });
    expect(denied.status).toBe(400);
    expect((await PurchaseOrderModel.findByPk(poId))?.status).toBe('APPROVED');
  });

  const createReceipt = async () => {
    const result = await request(app).post(`${base}/goods-receipts`).set(headers()).set('Idempotency-Key', randomUUID()).send({
      restaurantId: ids['restaurant'], outletId: ids['outlet'], purchaseOrderId: poId, receivedAt: new Date().toISOString(),
      items: [{ purchaseOrderItemId: lineId, inventoryItemId: ids['item'], receivedQuantity: '6', acceptedQuantity: '6', rejectedQuantity: '0', unitCost: '4' }],
    });
    expect({ status: result.status, body: result.body }).toMatchObject({ status: 201 });
    return result.body.data.id as string;
  };

  it('posts stock, weighted-average cost, canonical movement and audit atomically', async () => {
    receiptId = await createReceipt();
    const posted = await request(app).post(`${base}/goods-receipts/${receiptId}/post`).set(headers()).set('Idempotency-Key', postKey).send({});
    expect(posted.status).toBe(200);
    expect(posted.body.data.status).toBe('POSTED');
    const stock = await StockBalanceModel.findOne({ where: { inventoryItemId: ids['item'], outletId: ids['outlet'] } });
    expect(Number(stock?.quantityOnHand)).toBe(26);
    expect(Number(stock?.averageCost)).toBeCloseTo(64 / 26, 5);
    const movements = await StockMovementModel.findAll({ where: { referenceId: receiptId } });
    expect(movements).toHaveLength(1);
    expect(Number(movements[0].quantity)).toBe(6);
    expect(Number(movements[0].balanceAfter)).toBe(26);
    expect(await AuditLogModel.count({ where: { resourceId: receiptId, action: 'GOODS_RECEIPT_POSTED' } })).toBe(1);
  });

  it('replays the original post key and rejects a new-key duplicate without a second movement', async () => {
    const replay = await request(app).post(`${base}/goods-receipts/${receiptId}/post`).set(headers()).set('Idempotency-Key', postKey).send({});
    expect(replay.status).toBe(200);
    expect(replay.body.data.status).toBe('POSTED');
    const duplicate = await request(app).post(`${base}/goods-receipts/${receiptId}/post`).set(headers()).set('Idempotency-Key', randomUUID()).send({});
    expect(duplicate.status).toBe(400);
    expect(await StockMovementModel.count({ where: { referenceId: receiptId } })).toBe(1);
  });

  it('rejects a failed receipt command without partial stock, movement or audit changes', async () => {
    const before = await StockMovementModel.count({ where: { inventoryItemId: ids['item'] } });
    const invalid = await request(app).post(`${base}/goods-receipts`).set(headers()).send({
      restaurantId: ids['restaurant'], outletId: ids['outlet'], purchaseOrderId: poId, receivedAt: new Date().toISOString(),
      items: [{ purchaseOrderItemId: lineId, inventoryItemId: ids['item'], receivedQuantity: '7', acceptedQuantity: '7', rejectedQuantity: '0', unitCost: '4' }],
    });
    expect(invalid.status).toBe(400);
    expect(await StockMovementModel.count({ where: { inventoryItemId: ids['item'] } })).toBe(before);
    expect(await GoodsReceiptModel.count({ where: { purchaseOrderId: poId } })).toBe(1);
    expect(Number((await StockBalanceModel.findOne({ where: { inventoryItemId: ids['item'] } }))?.quantityOnHand)).toBe(26);
  });

  it('cancels a posted receipt with the established stock reversal and canonical PO state', async () => {
    const cancelled = await request(app).post(`${base}/goods-receipts/${receiptId}/cancel`).set(headers()).set('Idempotency-Key', randomUUID()).send({ reason: 'Runtime cancellation' });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.status).toBe('CANCELLED');
    expect(Number((await StockBalanceModel.findOne({ where: { inventoryItemId: ids['item'] } }))?.quantityOnHand)).toBe(20);
    expect(Number((await PurchaseOrderItemModel.findByPk(lineId))?.receivedQuantity)).toBe(0);
    expect((await PurchaseOrderModel.findByPk(poId))?.status).toBe('APPROVED');
    expect(await StockMovementModel.count({ where: { referenceId: receiptId } })).toBe(2);
  });

  it('serializes concurrent posting and rolls back an over-receipt post without partial mutations', async () => {
    const concurrentReceipt = await createReceipt();
    const excessReceipt = await createReceipt();
    const results = await Promise.all([randomUUID(), randomUUID()].map((key) =>
      request(app).post(`${base}/goods-receipts/${concurrentReceipt}/post`).set(headers()).set('Idempotency-Key', key).send({})));
    expect(results.map((result) => result.status).sort()).toEqual([200, 400]);
    expect(await StockMovementModel.count({ where: { referenceId: concurrentReceipt } })).toBe(1);
    const failedKey = randomUUID();
    const failed = await request(app).post(`${base}/goods-receipts/${excessReceipt}/post`).set(headers()).set('Idempotency-Key', failedKey).send({});
    expect(failed.status).toBe(400);
    expect((await GoodsReceiptModel.findByPk(excessReceipt))?.status).toBe('DRAFT');
    expect(await StockMovementModel.count({ where: { referenceId: excessReceipt } })).toBe(0);
    expect(await AuditLogModel.count({ where: { resourceId: excessReceipt, action: 'GOODS_RECEIPT_POSTED' } })).toBe(0);
    expect(Number((await StockBalanceModel.findOne({ where: { inventoryItemId: ids['item'] } }))?.quantityOnHand)).toBe(26);
    const [keys] = await manager.connect()!.query('SELECT id FROM procurement_idempotency_keys WHERE idempotency_key = :key', { replacements: { key: failedKey } });
    expect(keys).toHaveLength(0);
  });
});
