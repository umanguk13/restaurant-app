import request from 'supertest';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import jwt from 'jsonwebtoken';
import { Op, Sequelize } from 'sequelize';
import { createApp } from '../../src/app';
import { AppConfig } from '../../src/config/app.config';
import { createDatabaseManager, DatabaseManager } from '../../src/infrastructure/database/sequelize';
import { OrganizationModel, OutletModel, RestaurantModel, WorkspaceModel } from '../../src/modules/tenancy/infrastructure/models';
import { OutletSettingsModel, RestaurantSettingsModel } from '../../src/modules/restaurant-admin/infrastructure/models';
import { PermissionModel, RoleModel, RolePermissionModel, UserModel, UserRoleAssignmentModel } from '../../src/modules/access/infrastructure/models';
import { OrderModel } from '../../src/modules/orders/infrastructure/models';
import { InventoryCategoryModel, InventoryItemModel, InventoryUnitModel, StockBalanceModel, StockMovementModel } from '../../src/modules/inventory/infrastructure/models';
import { CustomerModel } from '../../src/modules/customers/infrastructure/models';
import { PaymentModel } from '../../src/modules/payments/infrastructure/models';
import { LoyaltyTransactionModel } from '../../src/modules/loyalty/infrastructure/models';
import { GoodsReceiptItemModel, GoodsReceiptModel, PurchaseOrderItemModel, PurchaseOrderModel, SupplierModel } from '../../src/modules/procurement/infrastructure/models';
import { ReportDefinitionModel, ReportExecutionModel } from '../../src/modules/reporting/infrastructure/models';
import { AuditLogModel } from '../../src/modules/audit/infrastructure/models';

const describeIfRuntime = process.env.REPORTING_RUNTIME === '1' ? describe : describe.skip;
const dbConfig = (): AppConfig => ({ serviceName: 'restaurant-api', serviceVersion: '1.0.0', environment: 'test', host: '127.0.0.1', port: 3000, apiPrefix: '/api', apiVersion: 'v1', corsOrigin: [], corsCredentials: true, jsonBodyLimit: '1mb', swaggerEnabled: false, logLevel: 'silent', auth: { passwordSaltRounds: 10, accessSecret: '12345678901234567890123456789012', refreshSecret: 'abcdefghijklmnopqrstuvwxyz123456', issuer: 'restaurant-api', audience: 'restaurant-web', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' }, database: { enabled: true, host: process.env.DB_HOST ?? 'localhost', port: Number(process.env.DB_PORT ?? 5432), name: process.env.DB_NAME ?? 'restaurant_reporting_037c', user: process.env.DB_USER ?? 'postgres', password: process.env.DB_PASSWORD ?? '', poolMax: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 } });

const identifiers = { organizationId: randomUUID(), workspaceId: randomUUID(), restaurantId: randomUUID(), outletId: randomUUID(), userId: randomUUID(), roleId: randomUUID(), limitedUserId: randomUUID(), limitedRoleId: randomUUID(), unrelatedUserId: randomUUID(), unrelatedRoleId: randomUUID(), inactiveUserId: randomUUID(), organizationBId: randomUUID(), workspaceBId: randomUUID(), restaurantBId: randomUUID(), outletBId: randomUUID(), userBId: randomUUID(), roleBId: randomUUID(), inventoryCategoryId: randomUUID(), inventoryUnitId: randomUUID(), inventoryItemAId: randomUUID(), inventoryItemBId: randomUUID(), orderBId: randomUUID(), boundaryOrderIds: [randomUUID(), randomUUID(), randomUUID()] };
const boundaryRecords = [
  { id: identifiers.boundaryOrderIds[0], number: 'BOUNDARY-A', timestamp: '2025-12-31T18:29:59.999Z' },
  { id: identifiers.boundaryOrderIds[1], number: 'BOUNDARY-B', timestamp: '2025-12-31T18:30:00.000Z' },
  { id: identifiers.boundaryOrderIds[2], number: 'BOUNDARY-C', timestamp: '2025-12-31T18:30:00.001Z' },
];
function completedOrder(id: string, orderNumber: string, outletId: string, restaurantId: string, organizationId: string, workspaceId: string, userId: string, timestamp: string) {
  const instant = new Date(timestamp);
  return { id, organizationId, workspaceId, restaurantId, outletId, orderNumber, orderType: 'TAKEAWAY' as const, status: 'COMPLETED' as const, customerId: null, tableId: null, orderingSessionId: null, source: 'POS' as const, currency: 'INR', subtotal: '1.00', discountTotal: '0.00', taxTotal: '0.00', serviceChargeTotal: '0.00', roundingAdjustment: '0.00', grandTotal: '1.00', notes: null, placedAt: instant, confirmedAt: instant, completedAt: instant, cancelledAt: null, cancelReason: null, createdBy: userId, updatedBy: userId, createdAt: instant, updatedAt: instant };
}

async function sourceSnapshot(restaurantId: string): Promise<string[]> {
  const [inventoryItems, purchaseOrders, receipts] = await Promise.all([
    InventoryItemModel.findAll({ attributes: ['id'], where: { restaurantId } }),
    PurchaseOrderModel.findAll({ attributes: ['id'], where: { restaurantId } }),
    GoodsReceiptModel.findAll({ attributes: ['id'], where: { restaurantId } }),
  ]);
  const snapshots = await Promise.all([
    OrderModel.findAll({ where: { restaurantId }, order: [['id', 'ASC']] }),
    PaymentModel.findAll({ where: { restaurantId }, order: [['id', 'ASC']] }),
    InventoryItemModel.findAll({ where: { restaurantId }, order: [['id', 'ASC']] }),
    StockBalanceModel.findAll({ where: { inventoryItemId: { [Op.in]: inventoryItems.map((item) => item.id) } }, order: [['id', 'ASC']] }),
    StockMovementModel.findAll({ where: { restaurantId }, order: [['id', 'ASC']] }),
    SupplierModel.findAll({ where: { restaurantId }, order: [['id', 'ASC']] }),
    PurchaseOrderModel.findAll({ where: { restaurantId }, order: [['id', 'ASC']] }),
    PurchaseOrderItemModel.findAll({ where: { purchaseOrderId: { [Op.in]: purchaseOrders.map((order) => order.id) } }, order: [['id', 'ASC']] }),
    GoodsReceiptModel.findAll({ where: { restaurantId }, order: [['id', 'ASC']] }),
    GoodsReceiptItemModel.findAll({ where: { goodsReceiptId: { [Op.in]: receipts.map((receipt) => receipt.id) } }, order: [['id', 'ASC']] }),
    CustomerModel.findAll({ where: { restaurantId }, order: [['id', 'ASC']] }),
    LoyaltyTransactionModel.findAll({ where: { restaurantId }, order: [['id', 'ASC']] }),
  ]);
  return snapshots.map((rows) => JSON.stringify(rows.map((row) => row.toJSON())));
}

describeIfRuntime('reporting PostgreSQL business timezone runtime', () => {
  let manager: DatabaseManager;
  let sequelize: Sequelize;
  let app: ReturnType<typeof createApp>;
  let token: string;
  let limitedToken: string;
  let unrelatedToken: string;
  let inactiveToken: string;
  let tokenB: string;
  let salesDefinitionId: string;
  let procurementDefinitionId: string;
  let salesDefinitionBId: string;
  let executionAId: string;
  let executionBId: string;
  let lifecycleCreateResponse: request.Response;
  const password = 'TimezoneAcceptance123!';

  beforeAll(async () => {
    const config = dbConfig();
    manager = createDatabaseManager(config.database);
    app = createApp({ config, databaseManager: manager });
    sequelize = manager.connect()!;

    await OrganizationModel.create({ id: identifiers.organizationId, name: '037C Timezone Organization', code: `037C-TZ-${identifiers.organizationId.slice(0, 8)}`, status: 'ACTIVE' });
    await WorkspaceModel.create({ id: identifiers.workspaceId, organizationId: identifiers.organizationId, name: '037C Timezone Workspace', code: `037C-TZ-${identifiers.workspaceId.slice(0, 8)}`, status: 'ACTIVE' });
    await RestaurantModel.create({ id: identifiers.restaurantId, workspaceId: identifiers.workspaceId, name: '037C UTC Restaurant', code: `037C-TZ-${identifiers.restaurantId.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'INR', locale: 'en-IN' });
    await OutletModel.create({ id: identifiers.outletId, restaurantId: identifiers.restaurantId, name: '037C Kolkata Outlet', code: `037C-TZ-${identifiers.outletId.slice(0, 8)}`, addressLine1: '1 Acceptance Way', addressLine2: null, city: 'Kolkata', state: 'West Bengal', country: 'IN', postalCode: '700001', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'INR' });
    await RestaurantSettingsModel.create({ restaurantId: identifiers.restaurantId, status: 'ACTIVE', currency: 'INR', timezone: 'UTC', locale: 'en-IN' } as never);
    await OutletSettingsModel.create({ outletId: identifiers.outletId, status: 'ACTIVE', currency: 'INR', timezone: 'Asia/Kolkata' } as never);
    await UserModel.create({ id: identifiers.userId, organizationId: identifiers.organizationId, email: `037c-tz-${identifiers.userId}@example.com`, firstName: 'Timezone', lastName: 'Acceptance', displayName: 'Timezone Acceptance', phone: null, passwordHash: await bcrypt.hash(password, 10), status: 'ACTIVE' });
    await RoleModel.create({ id: identifiers.roleId, organizationId: identifiers.organizationId, name: '037C Reporting Administrator', code: `037C-TZ-ROLE-${identifiers.roleId.slice(0, 8)}`, description: null, status: 'ACTIVE' });
    const permissions = await PermissionModel.findAll({ where: { domain: ['reporting-reports', 'reporting-definitions', 'reporting-metrics'], scope: 'RESTAURANT', status: 'ACTIVE' } });
    await UserRoleAssignmentModel.create({ userId: identifiers.userId, roleId: identifiers.roleId, scopeType: 'RESTAURANT', scopeId: identifiers.restaurantId });
    await RolePermissionModel.bulkCreate(permissions.map((permission) => ({ roleId: identifiers.roleId, permissionId: permission.id })) as never[]);
    const procurementPermissions = await PermissionModel.findAll({ where: { domain: ['procurement-suppliers', 'procurement-purchase-orders', 'procurement-goods-receipts'], scope: ['RESTAURANT', 'OUTLET'], status: 'ACTIVE' } });
    expect(procurementPermissions.length).toBeGreaterThan(0);
    await RolePermissionModel.bulkCreate(procurementPermissions.map((permission) => ({ roleId: identifiers.roleId, permissionId: permission.id })) as never[]);
    const inventoryPermissions = await PermissionModel.findAll({ where: { domain: ['inventory', 'inventory-stock', 'inventory-movements'], action: ['READ', 'CONSUME', 'ADJUST'], scope: ['RESTAURANT', 'OUTLET'], status: 'ACTIVE' } });
    await RolePermissionModel.bulkCreate(inventoryPermissions.map((permission) => ({ roleId: identifiers.roleId, permissionId: permission.id })) as never[]);
    await UserModel.create({ id: identifiers.limitedUserId, organizationId: identifiers.organizationId, email: `037c-limited-${identifiers.limitedUserId}@example.com`, firstName: 'Limited', lastName: 'Reporting', displayName: 'Limited Reporting', phone: null, passwordHash: await bcrypt.hash(password, 10), status: 'ACTIVE' });
    await RoleModel.create({ id: identifiers.limitedRoleId, organizationId: identifiers.organizationId, name: '037C Limited Reporting', code: `037C-LIMITED-${identifiers.limitedRoleId.slice(0, 8)}`, description: null, status: 'ACTIVE' });
    await UserRoleAssignmentModel.create({ userId: identifiers.limitedUserId, roleId: identifiers.limitedRoleId, scopeType: 'RESTAURANT', scopeId: identifiers.restaurantId });
    await UserModel.create({ id: identifiers.unrelatedUserId, organizationId: identifiers.organizationId, email: `037c-unrelated-${identifiers.unrelatedUserId}@example.com`, firstName: 'Unrelated', lastName: 'Capability', displayName: 'Unrelated Capability', phone: null, passwordHash: await bcrypt.hash(password, 10), status: 'ACTIVE' });
    await RoleModel.create({ id: identifiers.unrelatedRoleId, organizationId: identifiers.organizationId, name: '037C Unrelated Capability', code: `037C-UNRELATED-${identifiers.unrelatedRoleId.slice(0, 8)}`, description: null, status: 'ACTIVE' });
    await UserRoleAssignmentModel.create({ userId: identifiers.unrelatedUserId, roleId: identifiers.unrelatedRoleId, scopeType: 'RESTAURANT', scopeId: identifiers.restaurantId });
    const unrelatedPermission = await PermissionModel.findOne({ where: { domain: 'orders', action: 'READ', scope: 'RESTAURANT', status: 'ACTIVE' } });
    expect(unrelatedPermission).not.toBeNull();
    if (unrelatedPermission) await RolePermissionModel.create({ roleId: identifiers.unrelatedRoleId, permissionId: unrelatedPermission.id });
    await UserModel.create({ id: identifiers.inactiveUserId, organizationId: identifiers.organizationId, email: `037c-inactive-${identifiers.inactiveUserId}@example.com`, firstName: 'Inactive', lastName: 'Reporting', displayName: 'Inactive Reporting', phone: null, passwordHash: await bcrypt.hash(password, 10), status: 'ACTIVE' });
    await UserRoleAssignmentModel.create({ userId: identifiers.inactiveUserId, roleId: identifiers.roleId, scopeType: 'RESTAURANT', scopeId: identifiers.restaurantId });
    await OrganizationModel.create({ id: identifiers.organizationBId, name: '037C Tenant B Organization', code: `037C-B-${identifiers.organizationBId.slice(0, 8)}`, status: 'ACTIVE' });
    await WorkspaceModel.create({ id: identifiers.workspaceBId, organizationId: identifiers.organizationBId, name: '037C Tenant B Workspace', code: `037C-B-${identifiers.workspaceBId.slice(0, 8)}`, status: 'ACTIVE' });
    await RestaurantModel.create({ id: identifiers.restaurantBId, workspaceId: identifiers.workspaceBId, name: '037C Tenant B Restaurant', code: `037C-B-${identifiers.restaurantBId.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
    await OutletModel.create({ id: identifiers.outletBId, restaurantId: identifiers.restaurantBId, name: '037C Tenant B Outlet', code: `037C-B-${identifiers.outletBId.slice(0, 8)}`, addressLine1: '1 Tenant B Way', addressLine2: null, city: 'Honolulu', state: 'Hawaii', country: 'US', postalCode: '96801', phone: null, email: null, status: 'ACTIVE', timezone: 'Pacific/Honolulu', currency: 'USD' });
    await RestaurantSettingsModel.create({ restaurantId: identifiers.restaurantBId, status: 'ACTIVE', currency: 'USD', timezone: 'UTC', locale: 'en-US' } as never);
    await OutletSettingsModel.create({ outletId: identifiers.outletBId, status: 'ACTIVE', currency: 'USD', timezone: 'Pacific/Honolulu' } as never);
    await UserModel.create({ id: identifiers.userBId, organizationId: identifiers.organizationBId, email: `037c-tenant-b-${identifiers.userBId}@example.com`, firstName: 'Tenant', lastName: 'B', displayName: 'Tenant B Reporting', phone: null, passwordHash: await bcrypt.hash(password, 10), status: 'ACTIVE' });
    await RoleModel.create({ id: identifiers.roleBId, organizationId: identifiers.organizationBId, name: '037C Tenant B Reporting', code: `037C-B-ROLE-${identifiers.roleBId.slice(0, 8)}`, description: null, status: 'ACTIVE' });
    await UserRoleAssignmentModel.create({ userId: identifiers.userBId, roleId: identifiers.roleBId, scopeType: 'RESTAURANT', scopeId: identifiers.restaurantBId });
    await RolePermissionModel.bulkCreate(permissions.map((permission) => ({ roleId: identifiers.roleBId, permissionId: permission.id })) as never[]);
    await InventoryCategoryModel.create({ id: identifiers.inventoryCategoryId, restaurantId: identifiers.restaurantId, code: `037C-CAT-${identifiers.inventoryCategoryId.slice(0, 8)}`, name: 'Acceptance Goods', description: null, status: 'ACTIVE' });
    await InventoryUnitModel.create({ id: identifiers.inventoryUnitId, restaurantId: identifiers.restaurantId, code: `037C-EA-${identifiers.inventoryUnitId.slice(0, 8)}`, name: 'Each', symbol: 'ea', unitType: 'COUNT', baseUnitCode: null, conversionFactor: '1.000000', precision: 0, status: 'ACTIVE' });
    const inventoryItem = (id: string, sku: string, name: string) => ({ id, restaurantId: identifiers.restaurantId, outletId: identifiers.outletId, categoryId: identifiers.inventoryCategoryId, unitId: identifiers.inventoryUnitId, sku, name, description: null, itemType: 'RAW_MATERIAL' as const, status: 'ACTIVE' as const, minimumStockLevel: '0.000000', reorderLevel: '0.000000', reorderQuantity: '1.000000', maximumStockLevel: null, trackBatch: false, trackExpiry: false, isPerishable: false, defaultCost: '1.000000', barcode: null });
    await InventoryItemModel.create(inventoryItem(identifiers.inventoryItemAId, `037C-A-${identifiers.inventoryItemAId.slice(0, 8)}`, 'Acceptance Item A'));
    await InventoryItemModel.create(inventoryItem(identifiers.inventoryItemBId, `037C-B-${identifiers.inventoryItemBId.slice(0, 8)}`, 'Acceptance Item B'));
    await OrderModel.bulkCreate(boundaryRecords.map((record) => completedOrder(record.id, record.number, identifiers.outletId, identifiers.restaurantId, identifiers.organizationId, identifiers.workspaceId, identifiers.userId, record.timestamp)) as never[]);
    await OrderModel.create(completedOrder(identifiers.orderBId, 'TENANT-B-ORDER', identifiers.outletBId, identifiers.restaurantBId, identifiers.organizationBId, identifiers.workspaceBId, identifiers.userBId, '2026-01-01T12:00:00.000Z'));

    const login = await request(app).post('/api/v1/auth/login').send({ email: `037c-tz-${identifiers.userId}@example.com`, password });
    expect(login.status).toBe(200);
    token = login.body.data.accessToken;
    const limitedLogin = await request(app).post('/api/v1/auth/login').send({ email: `037c-limited-${identifiers.limitedUserId}@example.com`, password });
    const unrelatedLogin = await request(app).post('/api/v1/auth/login').send({ email: `037c-unrelated-${identifiers.unrelatedUserId}@example.com`, password });
    const inactiveLogin = await request(app).post('/api/v1/auth/login').send({ email: `037c-inactive-${identifiers.inactiveUserId}@example.com`, password });
    const tenantBLogin = await request(app).post('/api/v1/auth/login').send({ email: `037c-tenant-b-${identifiers.userBId}@example.com`, password });
    expect(limitedLogin.status).toBe(200);
    expect(unrelatedLogin.status).toBe(200);
    expect(inactiveLogin.status).toBe(200);
    expect(tenantBLogin.status).toBe(200);
    limitedToken = limitedLogin.body.data.accessToken;
    unrelatedToken = unrelatedLogin.body.data.accessToken;
    inactiveToken = inactiveLogin.body.data.accessToken;
    tokenB = tenantBLogin.body.data.accessToken;
    await UserModel.update({ status: 'INACTIVE' }, { where: { id: identifiers.inactiveUserId } });
    const authB = { Authorization: `Bearer ${tokenB}`, 'x-organization-id': identifiers.organizationBId, 'x-workspace-id': identifiers.workspaceBId, 'x-restaurant-id': identifiers.restaurantBId };
    const definitionsB = await request(app).get('/api/v1/reporting/definitions').set(authB);
    expect(definitionsB.status).toBe(200);
    salesDefinitionBId = (definitionsB.body.data as Array<{ id: string; code: string }>).find((definition) => definition.code === 'SALES_SUMMARY')!.id;
    const executionB = await request(app).post(`/api/v1/reporting/definitions/${salesDefinitionBId}/execute`).set(authB).send({ parameters: { dateFrom: '2026-01-01', dateTo: '2026-01-01' } });
    expect(executionB.status).toBe(201);
    executionBId = executionB.body.execution.id;
    expect(executionB.body.rows[0].orderCount).toBe(1);
    const auth = { Authorization: `Bearer ${token}`, 'x-organization-id': identifiers.organizationId, 'x-workspace-id': identifiers.workspaceId, 'x-restaurant-id': identifiers.restaurantId };
    lifecycleCreateResponse = await request(app).post('/api/v1/reporting/definitions').set(auth).send({ code: 'PROCUREMENT_SUMMARY', name: '037C Lifecycle Procurement' });
    const definitions = await request(app).get('/api/v1/reporting/definitions').set(auth);
    expect(definitions.status).toBe(200);
    const metricDetail = await request(app).get('/api/v1/reporting/metrics/TOTAL_SALES').set(auth);
    expect(metricDetail.status).toBe(200);
    expect(metricDetail.body.data.code).toBe('TOTAL_SALES');
    salesDefinitionId = (definitions.body.data as Array<{ id: string; code: string }>).find((definition) => definition.code === 'SALES_SUMMARY')!.id;
    procurementDefinitionId = (definitions.body.data as Array<{ id: string; code: string }>).find((definition) => definition.code === 'PROCUREMENT_SUMMARY')!.id;
  });

  afterAll(async () => {
    await manager.close();
  });

  it('creates, reads, updates, and deactivates a controlled definition', async () => {
    expect(lifecycleCreateResponse.status).toBe(201);
    const auth = { Authorization: `Bearer ${token}`, 'x-organization-id': identifiers.organizationId, 'x-workspace-id': identifiers.workspaceId, 'x-restaurant-id': identifiers.restaurantId };
    const definitionId = lifecycleCreateResponse.body.data.id as string;
    const duplicate = await request(app).post('/api/v1/reporting/definitions').set(auth).send({ code: 'PROCUREMENT_SUMMARY' });
    expect(duplicate.status).toBe(409);
    expect((await request(app).get(`/api/v1/reporting/definitions/${definitionId}`).set(auth)).status).toBe(200);
    const updated = await request(app).patch(`/api/v1/reporting/definitions/${definitionId}`).set(auth).send({ name: '037C Lifecycle Procurement Updated' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.name).toBe('037C Lifecycle Procurement Updated');
    expect((await request(app).delete(`/api/v1/reporting/definitions/${definitionId}`).set(auth)).status).toBe(200);
    const executionsBeforeInactiveAttempt = await ReportExecutionModel.count({ where: { restaurantId: identifiers.restaurantId } });
    const inactiveExecution = await request(app).post(`/api/v1/reporting/definitions/${definitionId}/execute`).set(auth).send({ parameters: { dateFrom: '2026-01-01', dateTo: '2026-01-01' } });
    expect(inactiveExecution.status).toBe(400);
    expect(await ReportExecutionModel.count({ where: { restaurantId: identifiers.restaurantId } })).toBe(executionsBeforeInactiveAttempt);
    const auditRows = await AuditLogModel.findAll({ where: { restaurantId: identifiers.restaurantId, resourceType: 'REPORT_DEFINITION', resourceId: definitionId }, order: [['createdAt', 'ASC']] });
    expect(auditRows.map((row) => row.action)).toEqual(['CREATE', 'UPDATE', 'DELETE']);
    for (const audit of auditRows) {
      expect(audit.domain).toBe('REPORTING');
      expect(audit.status).toBe('SUCCESS');
      expect(audit.actorUserId).toBe(identifiers.userId);
      expect(audit.organizationId).toBe(identifiers.organizationId);
      expect(audit.workspaceId).toBe(identifiers.workspaceId);
      expect(audit.restaurantId).toBe(identifiers.restaurantId);
      expect(audit.scopeType).toBe('RESTAURANT');
      expect(audit.scopeId).toBe(identifiers.restaurantId);
      expect(audit.createdAt).toEqual(expect.any(Date));
      expect(JSON.stringify(audit.metadata)).not.toMatch(/authorization|password|refresh.?token|jwt|secret|database.?credential|raw.?sql/i);
    }
  });

  it('uses outlet timezone precedence and exact persisted local-day boundaries through HTTP', async () => {
    const auth = { Authorization: `Bearer ${token}`, 'x-organization-id': identifiers.organizationId, 'x-workspace-id': identifiers.workspaceId, 'x-restaurant-id': identifiers.restaurantId };
    const execute = async (dateFrom: string, dateTo: string, outletId?: string) => {
      const response = await request(app).post(`/api/v1/reporting/definitions/${salesDefinitionId}/execute`).set(auth).send({ parameters: { dateFrom, dateTo, ...(outletId ? { outletId } : {}) } });
      if (response.status !== 201) throw new Error(JSON.stringify(response.body));
      expect(response.body.execution.status).toBe('COMPLETED');
      executionAId = response.body.execution.id as string;
      const audit = await AuditLogModel.findOne({ where: { resourceType: 'REPORT_EXECUTION', resourceId: response.body.execution.id } });
      expect(audit).not.toBeNull();
      expect(audit!.action).toBe('CREATE');
      expect(audit!.resourceType).toBe('REPORT_EXECUTION');
      expect(audit!.status).toBe('SUCCESS');
      expect(audit!.actorUserId).toBe(identifiers.userId);
      expect(audit!.organizationId).toBe(identifiers.organizationId);
      expect(audit!.workspaceId).toBe(identifiers.workspaceId);
      expect(audit!.restaurantId).toBe(identifiers.restaurantId);
      expect(audit!.outletId).toBe(response.body.execution.outletId);
      expect(audit!.createdAt).toEqual(expect.any(Date));
      expect(JSON.stringify(audit!.metadata)).not.toMatch(/authorization|password|refresh.?token|jwt|secret|database.?credential|raw.?sql/i);
      return response.body.rows[0].orderCount as number;
    };

    const before = await sourceSnapshot(identifiers.restaurantId);
    expect(await execute('2026-01-01', '2026-01-01', identifiers.outletId)).toBe(2);
    expect(await execute('2025-12-31', '2025-12-31', identifiers.outletId)).toBe(1);
    expect(await execute('2026-01-02', '2026-01-02', identifiers.outletId)).toBe(0);
    expect(await execute('2025-12-31', '2026-01-01', identifiers.outletId)).toBe(3);
    expect(await execute('2026-01-01', '2026-01-01')).toBe(0);
    expect(await OrderModel.count({ where: { id: identifiers.boundaryOrderIds } })).toBe(3);
    expect(await ReportDefinitionModel.count({ where: { restaurantId: identifiers.restaurantId } })).toBe(7);
    expect(await sourceSnapshot(identifiers.restaurantId)).toEqual(before);
  });

  it('persists failed execution without success audit or source-domain mutation and then recovers', async () => {
    const auth = { Authorization: `Bearer ${token}`, 'x-organization-id': identifiers.organizationId, 'x-workspace-id': identifiers.workspaceId, 'x-restaurant-id': identifiers.restaurantId };
    const before = await sourceSnapshot(identifiers.restaurantId);
    const previousFlag = process.env.REPORTING_FORCE_EXECUTION_FAILURE;
    process.env.REPORTING_FORCE_EXECUTION_FAILURE = '1';
    let failure: request.Response;
    try {
      failure = await request(app).post(`/api/v1/reporting/definitions/${salesDefinitionId}/execute`).set(auth).send({ parameters: { dateFrom: '2026-01-01', dateTo: '2026-01-01', outletId: identifiers.outletId } });
    } finally {
      if (previousFlag === undefined) delete process.env.REPORTING_FORCE_EXECUTION_FAILURE;
      else process.env.REPORTING_FORCE_EXECUTION_FAILURE = previousFlag;
    }

    expect(failure!.status).toBe(503);
    expect(failure!.body.error.code).toBe('DATABASE_ERROR');
    expect(failure!.body.requestId).toBeTruthy();
    const failedExecution = await ReportExecutionModel.findOne({ where: { restaurantId: identifiers.restaurantId, status: 'FAILED' }, order: [['createdAt', 'DESC']] });
    expect(failedExecution).not.toBeNull();
    expect(failedExecution!.completedAt).toEqual(expect.any(Date));
    expect(failedExecution!.errorCode).toBe('DATABASE_ERROR');
    expect(failedExecution!.executionMetadata).toBeNull();
    expect(failedExecution!.rowCount).toBe(0);
    expect(await AuditLogModel.count({ where: { resourceType: 'REPORT_EXECUTION', resourceId: failedExecution!.id, status: 'SUCCESS' } })).toBe(0);
    expect(await sourceSnapshot(identifiers.restaurantId)).toEqual(before);

    const recovery = await request(app).post(`/api/v1/reporting/definitions/${salesDefinitionId}/execute`).set(auth).send({ parameters: { dateFrom: '2026-01-01', dateTo: '2026-01-01', outletId: identifiers.outletId } });
    expect(recovery.status).toBe(201);
    expect(recovery.body.execution.status).toBe('COMPLETED');
    expect(await sourceSnapshot(identifiers.restaurantId)).toEqual(before);
  });

  it('reports exact Procurement quantities and values from posted source-domain receipts', async () => {
    const auth = { Authorization: `Bearer ${token}`, 'x-organization-id': identifiers.organizationId, 'x-workspace-id': identifiers.workspaceId, 'x-restaurant-id': identifiers.restaurantId, 'x-outlet-id': identifiers.outletId };
    expect((await request(app).patch(`/api/v1/reporting/definitions/${procurementDefinitionId}`).set(auth).send({ status: 'ACTIVE' })).status).toBe(200);
    await StockBalanceModel.create({ inventoryItemId: identifiers.inventoryItemAId, outletId: identifiers.outletId, quantityOnHand: '5', quantityReserved: '0', quantityAvailable: '5', averageCost: '2', lastMovementAt: null, version: 0 });
    await StockBalanceModel.create({ inventoryItemId: identifiers.inventoryItemBId, outletId: identifiers.outletId, quantityOnHand: '30', quantityReserved: '0', quantityAvailable: '30', averageCost: '3', lastMovementAt: null, version: 0 });
    const supplierResponse = await request(app).post('/api/v1/procurement/suppliers').set(auth).send({ restaurantId: identifiers.restaurantId, code: `037C-SUP-${randomUUID().slice(0, 8)}`, name: '037C Acceptance Supplier', currencyCode: 'INR' });
    expect(supplierResponse.status).toBe(201);
    const supplierId = supplierResponse.body.data.id as string;
    const purchaseOrder = await request(app).post('/api/v1/procurement/purchase-orders').set(auth).set('Idempotency-Key', randomUUID()).send({ restaurantId: identifiers.restaurantId, outletId: identifiers.outletId, supplierId, orderDate: '2026-09-30', currencyCode: 'INR', items: [{ inventoryItemId: identifiers.inventoryItemAId, unitId: identifiers.inventoryUnitId, orderedQuantity: '10', unitCost: '10' }, { inventoryItemId: identifiers.inventoryItemBId, unitId: identifiers.inventoryUnitId, orderedQuantity: '20', unitCost: '5' }] });
    expect(purchaseOrder.status).toBe(201);
    const purchaseOrderId = purchaseOrder.body.data.id as string;
    const purchaseOrderItems = purchaseOrder.body.data.items as Array<{ id: string; inventoryItemId: string }>;
    const itemA = purchaseOrderItems.find((item) => item.inventoryItemId === identifiers.inventoryItemAId)!;
    const itemB = purchaseOrderItems.find((item) => item.inventoryItemId === identifiers.inventoryItemBId)!;
    expect((await request(app).post(`/api/v1/procurement/purchase-orders/${purchaseOrderId}/submit`).set(auth).set('Idempotency-Key', randomUUID()).send({})).status).toBe(200);
    expect((await request(app).post(`/api/v1/procurement/purchase-orders/${purchaseOrderId}/approve`).set(auth).set('Idempotency-Key', randomUUID()).send({})).status).toBe(200);
    const forgedScope = await request(app).get('/api/v1/procurement/purchase-orders').set(auth).query({ restaurantId: identifiers.restaurantBId, outletId: identifiers.outletBId });
    expect(forgedScope.status).toBe(200);
    expect((forgedScope.body.data as Array<{ id: string }>).map((order) => order.id)).toContain(purchaseOrderId);
    const receipt = await request(app).post('/api/v1/procurement/goods-receipts').set(auth).set('Idempotency-Key', randomUUID()).send({ restaurantId: identifiers.restaurantId, outletId: identifiers.outletId, purchaseOrderId, receivedAt: '2026-09-30T12:00:00.000Z', items: [{ purchaseOrderItemId: itemA.id, inventoryItemId: identifiers.inventoryItemAId, receivedQuantity: '6', acceptedQuantity: '6', rejectedQuantity: '0', unitCost: '10' }, { purchaseOrderItemId: itemB.id, inventoryItemId: identifiers.inventoryItemBId, receivedQuantity: '20', acceptedQuantity: '20', rejectedQuantity: '0', unitCost: '5' }] });
    expect(receipt.status).toBe(201);
    const receiptId = receipt.body.data.id as string;
    await sequelize.query(`CREATE FUNCTION reject_prompt_057r_movement() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.reference_id = '${receiptId}'::uuid AND NEW.reference_type = 'GOODS_RECEIPT' THEN RAISE EXCEPTION 'Prompt 057-R rollback injection'; END IF; RETURN NEW; END $$`);
    await sequelize.query('CREATE TRIGGER reject_prompt_057r_movement BEFORE INSERT ON stock_movements FOR EACH ROW EXECUTE FUNCTION reject_prompt_057r_movement()');
    try {
      const injectedFailure = await request(app).post(`/api/v1/procurement/goods-receipts/${receiptId}/post`).set(auth).set('Idempotency-Key', randomUUID()).send({});
      expect(injectedFailure.status).toBe(503);
      expect(injectedFailure.body.error.code).toBe('DATABASE_ERROR');
      expect((await GoodsReceiptModel.findByPk(receiptId))?.status).toBe('DRAFT');
      expect(await StockBalanceModel.findOne({ where: { inventoryItemId: identifiers.inventoryItemAId, outletId: identifiers.outletId } })).toMatchObject({ quantityOnHand: '5.000000', averageCost: '2.000000' });
      expect(await StockBalanceModel.findOne({ where: { inventoryItemId: identifiers.inventoryItemBId, outletId: identifiers.outletId } })).toMatchObject({ quantityOnHand: '30.000000', averageCost: '3.000000' });
      expect(await StockMovementModel.count({ where: { referenceType: 'GOODS_RECEIPT', referenceId: receiptId } })).toBe(0);
      expect(await AuditLogModel.count({ where: { resourceType: 'GOODS_RECEIPT', resourceId: receiptId, action: 'GOODS_RECEIPT_POSTED' } })).toBe(0);
    } finally {
      await sequelize.query('DROP TRIGGER IF EXISTS reject_prompt_057r_movement ON stock_movements');
      await sequelize.query('DROP FUNCTION IF EXISTS reject_prompt_057r_movement()');
    }
    const raceKeys = [randomUUID(), randomUUID()];
    const postResults = await Promise.all(raceKeys.map((key) => request(app).post(`/api/v1/procurement/goods-receipts/${receiptId}/post`).set(auth).set('Idempotency-Key', key).send({})));
    expect(postResults.filter((response) => response.status === 200)).toHaveLength(1);
    expect(postResults.filter((response) => response.status !== 200)).toHaveLength(1);
    const successfulKey = raceKeys[postResults.findIndex((response) => response.status === 200)];
    expect((await request(app).post(`/api/v1/procurement/goods-receipts/${receiptId}/post`).set(auth).set('Idempotency-Key', successfulKey).send({})).status).toBe(200);
    expect(await StockBalanceModel.findOne({ where: { inventoryItemId: identifiers.inventoryItemAId, outletId: identifiers.outletId } })).toMatchObject({ quantityOnHand: '11.000000', quantityAvailable: '11.000000', averageCost: '6.363636' });
    expect(await StockBalanceModel.findOne({ where: { inventoryItemId: identifiers.inventoryItemBId, outletId: identifiers.outletId } })).toMatchObject({ quantityOnHand: '50.000000', quantityAvailable: '50.000000', averageCost: '3.800000' });
    expect(await StockMovementModel.count({ where: { referenceType: 'GOODS_RECEIPT', referenceId: receiptId, movementType: 'PURCHASE_RECEIPT' } })).toBe(2);
    expect(await AuditLogModel.count({ where: { resourceType: 'GOODS_RECEIPT', resourceId: receiptId, action: 'GOODS_RECEIPT_POSTED' } })).toBe(1);

    const sourceBefore = await sourceSnapshot(identifiers.restaurantId);
    const execute = async (parameters: Record<string, string>) => {
      const response = await request(app).post(`/api/v1/reporting/definitions/${procurementDefinitionId}/execute`).set(auth).send({ parameters: { dateFrom: '2026-01-01', dateTo: '2026-12-31', ...parameters } });
      expect(response.status).toBe(201);
      return response.body.rows[0] as Record<string, number>;
    };
    const expected = { purchaseOrderCount: 1, orderedQuantity: 30, orderedValue: 200, orderedItemValue: 200, receivedQuantity: 26, receivedValue: 160, outstandingQuantity: 4, outstandingValue: 40 };
    expect(await execute({ outletId: identifiers.outletId })).toMatchObject(expected);
    expect(await execute({ outletId: identifiers.outletId, supplierId })).toMatchObject(expected);
    expect(await execute({ outletId: identifiers.outletId, supplierId: randomUUID() })).toMatchObject({ purchaseOrderCount: 0, orderedQuantity: 0, orderedValue: 0, receivedQuantity: 0, outstandingQuantity: 0 });
    expect(await execute({ outletId: identifiers.outletBId })).toMatchObject({ purchaseOrderCount: 0, orderedQuantity: 0, orderedValue: 0 });
    expect(await PurchaseOrderModel.count({ where: { id: purchaseOrderId, restaurantId: identifiers.restaurantId } })).toBe(1);
    expect(await sourceSnapshot(identifiers.restaurantId)).toEqual(sourceBefore);

    const consume = await request(app).post('/api/v1/inventory/stock/consume').set(auth).set('Idempotency-Key', randomUUID()).send({ inventoryItemId: identifiers.inventoryItemAId, outletId: identifiers.outletId, quantity: '10', referenceType: 'MANUAL', reason: 'Prompt 057-R cancellation safety check' });
    expect(consume.status).toBe(201);
    const unsafeCancel = await request(app).post(`/api/v1/procurement/goods-receipts/${receiptId}/cancel`).set(auth).set('Idempotency-Key', randomUUID()).send({});
    expect(unsafeCancel.status).toBe(400);
    expect(unsafeCancel.body.error.code).toBe('BUSINESS_RULE_VIOLATION');
    expect((await GoodsReceiptModel.findByPk(receiptId))?.status).toBe('POSTED');
    expect(await StockMovementModel.count({ where: { referenceType: 'GOODS_RECEIPT_CANCELLATION', referenceId: receiptId } })).toBe(0);
    const restore = await request(app).post('/api/v1/inventory/stock/adjust').set(auth).set('Idempotency-Key', randomUUID()).send({ inventoryItemId: identifiers.inventoryItemAId, outletId: identifiers.outletId, quantity: '6', direction: 'IN', reason: 'Restore stock after cancellation safety check' });
    expect(restore.status).toBe(201);
    expect((await request(app).post(`/api/v1/procurement/goods-receipts/${receiptId}/cancel`).set(auth).set('Idempotency-Key', randomUUID()).send({})).status).toBe(200);
    expect((await GoodsReceiptModel.findByPk(receiptId))?.status).toBe('CANCELLED');
    expect(await StockBalanceModel.findOne({ where: { inventoryItemId: identifiers.inventoryItemAId, outletId: identifiers.outletId } })).toMatchObject({ quantityOnHand: '1.000000', quantityAvailable: '1.000000' });
    expect(await StockBalanceModel.findOne({ where: { inventoryItemId: identifiers.inventoryItemBId, outletId: identifiers.outletId } })).toMatchObject({ quantityOnHand: '30.000000', quantityAvailable: '30.000000' });
    expect(await StockMovementModel.count({ where: { referenceType: 'GOODS_RECEIPT_CANCELLATION', referenceId: receiptId, movementType: 'ADJUSTMENT_OUT' } })).toBe(2);
    expect(await AuditLogModel.count({ where: { resourceType: 'GOODS_RECEIPT', resourceId: receiptId, action: 'GOODS_RECEIPT_CANCELLED' } })).toBe(1);
  });

  it('reconciles original receipt value on cancellation and preserves cost through paired movements', async () => {
    const auth = { Authorization: `Bearer ${token}`, 'x-organization-id': identifiers.organizationId, 'x-workspace-id': identifiers.workspaceId, 'x-restaurant-id': identifiers.restaurantId, 'x-outlet-id': identifiers.outletId };
    const inventoryItemId = randomUUID();
    const supplierCode = `058R3-${randomUUID().slice(0, 8)}`;
    await InventoryItemModel.create({
      id: inventoryItemId,
      restaurantId: identifiers.restaurantId,
      outletId: identifiers.outletId,
      categoryId: identifiers.inventoryCategoryId,
      unitId: identifiers.inventoryUnitId,
      sku: supplierCode,
      name: 'R3 Cost Reconciliation Rice',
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
      defaultCost: '4',
      barcode: null,
    } as never);
    await StockBalanceModel.create({
      inventoryItemId,
      outletId: identifiers.outletId,
      quantityOnHand: '10',
      quantityReserved: '0',
      quantityAvailable: '10',
      averageCost: '4',
      lastMovementAt: null,
      version: 1,
    } as never);
    await StockMovementModel.create({
      restaurantId: identifiers.restaurantId,
      outletId: identifiers.outletId,
      inventoryItemId,
      movementType: 'OPENING_BALANCE',
      quantity: '10',
      unitCost: '4',
      totalCost: '40',
      balanceBefore: '0',
      balanceAfter: '10',
      referenceType: 'OPENING_STOCK',
      referenceId: inventoryItemId,
      reason: 'R3 costing runtime opening balance',
      notes: null,
      batchNumber: null,
      lotNumber: null,
      expiryDate: null,
      idempotencyKey: null,
      actorUserId: identifiers.userId,
    } as never);
    const supplierResponse = await request(app).post('/api/v1/procurement/suppliers').set(auth).send({
      restaurantId: identifiers.restaurantId,
      code: supplierCode,
      name: 'R3 Cost Reconciliation Supplier',
      currencyCode: 'INR',
    });
    expect(supplierResponse.status).toBe(201);

    const createReceipt = async (unitCost: string, sequence: number) => {
      const order = await request(app).post('/api/v1/procurement/purchase-orders')
        .set(auth).set('Idempotency-Key', randomUUID())
        .send({
          restaurantId: identifiers.restaurantId,
          outletId: identifiers.outletId,
          supplierId: supplierResponse.body.data.id,
          orderDate: '2026-10-06',
          currencyCode: 'INR',
          items: [{ inventoryItemId, unitId: identifiers.inventoryUnitId, orderedQuantity: '5', unitCost }],
        });
      expect(order.status).toBe(201);
      const orderId = order.body.data.id as string;
      const orderItemId = order.body.data.items[0].id as string;
      expect((await request(app).post(`/api/v1/procurement/purchase-orders/${orderId}/submit`).set(auth).set('Idempotency-Key', randomUUID()).send({})).status).toBe(200);
      expect((await request(app).post(`/api/v1/procurement/purchase-orders/${orderId}/approve`).set(auth).set('Idempotency-Key', randomUUID()).send({})).status).toBe(200);
      const receipt = await request(app).post('/api/v1/procurement/goods-receipts').set(auth).set('Idempotency-Key', randomUUID()).send({
        restaurantId: identifiers.restaurantId,
        outletId: identifiers.outletId,
        purchaseOrderId: orderId,
        receivedAt: `2026-10-06T12:0${sequence}:00.000Z`,
        items: [{ purchaseOrderItemId: orderItemId, inventoryItemId, receivedQuantity: '5', acceptedQuantity: '5', rejectedQuantity: '0', unitCost }],
      });
      expect(receipt.status).toBe(201);
      expect((await request(app).post(`/api/v1/procurement/goods-receipts/${receipt.body.data.id}/post`).set(auth).set('Idempotency-Key', randomUUID()).send({})).status).toBe(200);
      return { receiptId: receipt.body.data.id as string, orderId };
    };

    const first = await createReceipt('10', 1);
    expect(await StockBalanceModel.findOne({ where: { inventoryItemId, outletId: identifiers.outletId } }))
      .toMatchObject({ quantityOnHand: '15.000000', averageCost: '6.000000' });
    const second = await createReceipt('2', 2);
    expect(await StockBalanceModel.findOne({ where: { inventoryItemId, outletId: identifiers.outletId } }))
      .toMatchObject({ quantityOnHand: '20.000000', averageCost: '5.000000' });

    const consume = await request(app).post('/api/v1/inventory/stock/consume').set(auth)
      .set('Idempotency-Key', randomUUID()).send({ inventoryItemId, outletId: identifiers.outletId, quantity: '16', referenceType: 'MANUAL', reason: 'R3 cancellation availability check' });
    expect(consume.status).toBe(201);
    const beforeRejectedCancel = await StockBalanceModel.findOne({ where: { inventoryItemId, outletId: identifiers.outletId } });
    const rejected = await request(app).post(`/api/v1/procurement/goods-receipts/${second.receiptId}/cancel`)
      .set(auth).set('Idempotency-Key', randomUUID()).send({});
    expect(rejected.status).toBe(400);
    expect(rejected.body.error.code).toBe('BUSINESS_RULE_VIOLATION');
    expect((await GoodsReceiptModel.findByPk(second.receiptId))?.status).toBe('POSTED');
    expect(await StockBalanceModel.findOne({ where: { inventoryItemId, outletId: identifiers.outletId } }))
      .toMatchObject({ quantityOnHand: beforeRejectedCancel?.quantityOnHand, averageCost: beforeRejectedCancel?.averageCost });
    expect(await StockMovementModel.count({ where: { referenceType: 'GOODS_RECEIPT_CANCELLATION', referenceId: second.receiptId } })).toBe(0);
    expect(await AuditLogModel.count({ where: {
      action: 'GOODS_RECEIPT_CANCELLED',
      resourceType: 'GOODS_RECEIPT',
      resourceId: second.receiptId,
      actorUserId: identifiers.userId,
    } })).toBe(0);

    const restore = await request(app).post('/api/v1/inventory/stock/adjust').set(auth).set('Idempotency-Key', randomUUID())
      .send({ inventoryItemId, outletId: identifiers.outletId, quantity: '16', direction: 'IN', reason: 'Restore R3 cancellation test stock', unitCost: '5' });
    expect(restore.status).toBe(201);
    const cancellation = await request(app).post(`/api/v1/procurement/goods-receipts/${second.receiptId}/cancel`)
      .set(auth).set('Idempotency-Key', randomUUID()).send({});
    expect(cancellation.status).toBe(200);
    expect((await GoodsReceiptModel.findByPk(second.receiptId))?.status).toBe('CANCELLED');
    expect(await StockBalanceModel.findOne({ where: { inventoryItemId, outletId: identifiers.outletId } }))
      .toMatchObject({ quantityOnHand: '15.000000', quantityReserved: '0.000000', quantityAvailable: '15.000000', averageCost: '6.000000' });
    expect(await StockMovementModel.count({ where: { referenceType: 'GOODS_RECEIPT', referenceId: first.receiptId, movementType: 'PURCHASE_RECEIPT' } })).toBe(1);
    expect(await StockMovementModel.count({ where: { referenceType: 'GOODS_RECEIPT', referenceId: second.receiptId, movementType: 'PURCHASE_RECEIPT' } })).toBe(1);
    expect(await StockMovementModel.findOne({ where: { referenceType: 'GOODS_RECEIPT_CANCELLATION', referenceId: second.receiptId } }))
      .toMatchObject({ movementType: 'ADJUSTMENT_OUT', quantity: '5.000000', unitCost: '2.000000', totalCost: '10.000000', balanceBefore: '20.000000', balanceAfter: '15.000000', actorUserId: identifiers.userId });
    expect(await AuditLogModel.count({ where: { action: 'GOODS_RECEIPT_CANCELLED', resourceId: second.receiptId, actorUserId: identifiers.userId, status: 'SUCCESS' } })).toBe(1);

    for (let index = 0; index < 56; index += 1) {
      const inbound = await request(app).post('/api/v1/inventory/stock/adjust').set(auth).set('Idempotency-Key', randomUUID())
        .send({ inventoryItemId, outletId: identifiers.outletId, quantity: '1', direction: 'IN', reason: `R3 pagination inbound ${index + 1}`, unitCost: '6' });
      expect(inbound.status).toBe(201);
      const outbound = await request(app).post('/api/v1/inventory/stock/adjust').set(auth).set('Idempotency-Key', randomUUID())
        .send({ inventoryItemId, outletId: identifiers.outletId, quantity: '1', direction: 'OUT', reason: `R3 pagination outbound ${index + 1}` });
      expect(outbound.status).toBe(201);
    }
    expect(await StockBalanceModel.findOne({ where: { inventoryItemId, outletId: identifiers.outletId } }))
      .toMatchObject({ quantityOnHand: '15.000000', quantityAvailable: '15.000000', averageCost: '6.000000' });
    expect(await StockMovementModel.count({ where: { inventoryItemId } })).toBe(118);
  }, 120_000);

  it('does not allow a foreign outlet to select its timezone or return its report rows', async () => {
    const foreignOrganizationId = randomUUID();
    const foreignWorkspaceId = randomUUID();
    const foreignRestaurantId = randomUUID();
    const foreignOutletId = randomUUID();
    await OrganizationModel.create({ id: foreignOrganizationId, name: '037C Foreign Organization', code: `037C-F-${foreignOrganizationId.slice(0, 8)}`, status: 'ACTIVE' });
    await WorkspaceModel.create({ id: foreignWorkspaceId, organizationId: foreignOrganizationId, name: '037C Foreign Workspace', code: `037C-F-${foreignWorkspaceId.slice(0, 8)}`, status: 'ACTIVE' });
    await RestaurantModel.create({ id: foreignRestaurantId, workspaceId: foreignWorkspaceId, name: '037C Foreign Restaurant', code: `037C-F-${foreignRestaurantId.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'Pacific/Honolulu', currency: 'INR', locale: 'en-IN' });
    await OutletModel.create({ id: foreignOutletId, restaurantId: foreignRestaurantId, name: '037C Foreign Outlet', code: `037C-F-${foreignOutletId.slice(0, 8)}`, addressLine1: '1 Foreign Way', addressLine2: null, city: 'Honolulu', state: 'Hawaii', country: 'US', postalCode: '96801', phone: null, email: null, status: 'ACTIVE', timezone: 'Pacific/Honolulu', currency: 'USD' });
    await OutletSettingsModel.create({ outletId: foreignOutletId, status: 'ACTIVE', currency: 'USD', timezone: 'Pacific/Honolulu' } as never);
    const response = await request(app).post(`/api/v1/reporting/definitions/${salesDefinitionId}/execute`).set({ Authorization: `Bearer ${token}`, 'x-organization-id': identifiers.organizationId, 'x-workspace-id': identifiers.workspaceId, 'x-restaurant-id': identifiers.restaurantId }).send({ parameters: { dateFrom: '2026-01-01', dateTo: '2026-01-01', outletId: foreignOutletId } });
    expect(response.status).toBe(201);
    expect(response.body.rows[0].orderCount).toBe(0);
    expect(response.body.execution.restaurantId).toBe(identifiers.restaurantId);
  });

  it('normalizes authentication failures across every protected Reporting route family', async () => {
    const routes = [
      { method: 'GET', path: '/api/v1/reporting/definitions' },
      { method: 'POST', path: '/api/v1/reporting/definitions', body: { code: 'SALES_SUMMARY' } },
      { method: 'GET', path: `/api/v1/reporting/definitions/${salesDefinitionId}` },
      { method: 'PATCH', path: `/api/v1/reporting/definitions/${salesDefinitionId}`, body: { name: 'Unauthorized' } },
      { method: 'DELETE', path: `/api/v1/reporting/definitions/${salesDefinitionId}` },
      { method: 'POST', path: `/api/v1/reporting/definitions/${salesDefinitionId}/execute`, body: { parameters: { dateFrom: '2026-01-01', dateTo: '2026-01-01' } } },
      { method: 'GET', path: '/api/v1/reporting/executions' },
      { method: 'GET', path: `/api/v1/reporting/executions/${executionBId}` },
      { method: 'GET', path: '/api/v1/reporting/metrics' },
      { method: 'GET', path: '/api/v1/reporting/metrics/TOTAL_SALES' },
      { method: 'GET', path: '/api/v1/reporting/kpis', query: { dateFrom: '2026-01-01', dateTo: '2026-01-01' } },
    ];
    const decoded = jwt.decode(token) as jwt.JwtPayload & { sessionId: string };
    const expiredToken = jwt.sign({ tokenType: 'access', organizationId: identifiers.organizationId, sessionId: decoded.sessionId }, '12345678901234567890123456789012', { subject: identifiers.userId, jwtid: decoded.sessionId, expiresIn: '-1s', issuer: 'restaurant-api', audience: 'restaurant-web' });
    const cases = [
      { name: 'missing', header: undefined, status: 401, code: 'UNAUTHORIZED' },
      { name: 'malformed', header: 'Bearer', status: 401, code: 'UNAUTHORIZED' },
      { name: 'invalid', header: 'Bearer not.a.valid.jwt', status: 401, code: 'TOKEN_INVALID' },
      { name: 'expired', header: `Bearer ${expiredToken}`, status: 401, code: 'TOKEN_EXPIRED' },
      { name: 'inactive', header: `Bearer ${inactiveToken}`, status: 403, code: 'ACCOUNT_INACTIVE' },
    ];
    const tenantHeaders = { 'x-organization-id': identifiers.organizationId, 'x-workspace-id': identifiers.workspaceId, 'x-restaurant-id': identifiers.restaurantId };
    const invoke = async (route: (typeof routes)[number], authorization?: string) => {
      const testRequest = route.method === 'GET' ? request(app).get(route.path) : route.method === 'POST' ? request(app).post(route.path) : route.method === 'PATCH' ? request(app).patch(route.path) : request(app).delete(route.path);
      testRequest.set(tenantHeaders);
      if (authorization !== undefined) testRequest.set('Authorization', authorization);
      if (route.query) testRequest.query(route.query);
      if (route.body) testRequest.send(route.body);
      return testRequest;
    };

    for (const route of routes) {
      for (const authCase of cases) {
        const response = await invoke(route, authCase.header);
        expect(response.status).toBe(authCase.status);
        expect(response.body.error).toMatchObject({ code: authCase.code, message: expect.any(String), details: expect.any(Object) });
        expect(response.body.requestId).toBeTruthy();
        const body = JSON.stringify(response.body);
        expect(body).not.toContain(token);
        expect(body).not.toContain(password);
        expect(body).not.toMatch(/-----BEGIN|stack|database_url|db_password/i);
      }
    }
  });

  it('denies missing and unrelated capabilities on every protected route without mutation', async () => {
    const routes = [
      { method: 'GET', path: '/api/v1/reporting/definitions' },
      { method: 'POST', path: '/api/v1/reporting/definitions', body: { code: 'SALES_SUMMARY' } },
      { method: 'GET', path: `/api/v1/reporting/definitions/${salesDefinitionId}` },
      { method: 'PATCH', path: `/api/v1/reporting/definitions/${salesDefinitionId}`, body: { name: 'Denied update' } },
      { method: 'DELETE', path: `/api/v1/reporting/definitions/${salesDefinitionId}` },
      { method: 'POST', path: `/api/v1/reporting/definitions/${salesDefinitionId}/execute`, body: { parameters: { dateFrom: '2026-01-01', dateTo: '2026-01-01' } } },
      { method: 'GET', path: '/api/v1/reporting/executions' },
      { method: 'GET', path: `/api/v1/reporting/executions/${executionBId}` },
      { method: 'GET', path: '/api/v1/reporting/metrics' },
      { method: 'GET', path: '/api/v1/reporting/metrics/TOTAL_SALES' },
      { method: 'GET', path: '/api/v1/reporting/kpis', query: { dateFrom: '2026-01-01', dateTo: '2026-01-01' } },
    ];
    const tenantHeaders = { 'x-organization-id': identifiers.organizationId, 'x-workspace-id': identifiers.workspaceId, 'x-restaurant-id': identifiers.restaurantId };
    const invoke = async (route: (typeof routes)[number], authorization: string) => {
      const testRequest = route.method === 'GET' ? request(app).get(route.path) : route.method === 'POST' ? request(app).post(route.path) : route.method === 'PATCH' ? request(app).patch(route.path) : request(app).delete(route.path);
      testRequest.set({ ...tenantHeaders, Authorization: authorization });
      if (route.query) testRequest.query(route.query);
      if (route.body) testRequest.send(route.body);
      return testRequest;
    };
    const definitionsBefore = await ReportDefinitionModel.count({ where: { restaurantId: identifiers.restaurantId } });
    const executionsBefore = await ReportExecutionModel.count({ where: { restaurantId: identifiers.restaurantId } });
    const sourceBefore = await sourceSnapshot(identifiers.restaurantId);

    for (const deniedToken of [limitedToken, unrelatedToken]) {
      for (const route of routes) {
        const response = await invoke(route, `Bearer ${deniedToken}`);
        expect(response.status).toBe(403);
        expect(response.body.error).toMatchObject({ code: 'FORBIDDEN', message: expect.any(String), details: expect.any(Object) });
        expect(response.body.requestId).toBeTruthy();
      }
    }

    expect(await ReportDefinitionModel.count({ where: { restaurantId: identifiers.restaurantId } })).toBe(definitionsBefore);
    expect(await ReportExecutionModel.count({ where: { restaurantId: identifiers.restaurantId } })).toBe(executionsBefore);
    expect(await sourceSnapshot(identifiers.restaurantId)).toEqual(sourceBefore);
    expect(await AuditLogModel.count({ where: { organizationId: identifiers.organizationId, actorUserId: [identifiers.limitedUserId, identifiers.unrelatedUserId], domain: 'AUTHORIZATION', action: 'AUTHORIZATION_DENIED', status: 'DENIED' } })).toBeGreaterThan(0);
  });

  it('isolates Tenant A and B resources and prevents client scope overrides', async () => {
    const authA = { Authorization: `Bearer ${token}`, 'x-organization-id': identifiers.organizationId, 'x-workspace-id': identifiers.workspaceId, 'x-restaurant-id': identifiers.restaurantId };
    const authB = { Authorization: `Bearer ${tokenB}`, 'x-organization-id': identifiers.organizationBId, 'x-workspace-id': identifiers.workspaceBId, 'x-restaurant-id': identifiers.restaurantBId };
    const definitionsBefore = await ReportDefinitionModel.count();
    const executionsBefore = await ReportExecutionModel.count();
    expect((await request(app).get('/api/v1/reporting/definitions').set(authA)).status).toBe(200);
    expect((await request(app).get('/api/v1/reporting/definitions').set(authB)).status).toBe(200);
    expect((await request(app).get(`/api/v1/reporting/definitions/${salesDefinitionBId}`).set(authA)).status).toBe(404);
    expect((await request(app).get(`/api/v1/reporting/definitions/${salesDefinitionId}`).set(authB)).status).toBe(404);
    expect((await request(app).patch(`/api/v1/reporting/definitions/${salesDefinitionBId}`).set(authA).send({ name: 'Cross tenant update' })).status).toBe(404);
    expect((await request(app).delete(`/api/v1/reporting/definitions/${salesDefinitionBId}`).set(authA)).status).toBe(404);
    expect((await request(app).patch(`/api/v1/reporting/definitions/${salesDefinitionId}`).set(authB).send({ name: 'Cross tenant update' })).status).toBe(404);
    expect((await request(app).delete(`/api/v1/reporting/definitions/${salesDefinitionId}`).set(authB)).status).toBe(404);
    expect((await request(app).get(`/api/v1/reporting/executions/${executionBId}`).set(authA)).status).toBe(404);
    expect((await request(app).get(`/api/v1/reporting/executions/${executionAId}`).set(authB)).status).toBe(404);
    const historyA = await request(app).get('/api/v1/reporting/executions').set(authA);
    const historyB = await request(app).get('/api/v1/reporting/executions').set(authB);
    expect(historyA.status).toBe(200);
    expect(historyB.status).toBe(200);
    expect(historyA.body.data.every((execution: { restaurantId: string }) => execution.restaurantId === identifiers.restaurantId)).toBe(true);
    expect(historyB.body.data.every((execution: { restaurantId: string }) => execution.restaurantId === identifiers.restaurantBId)).toBe(true);
    expect((await request(app).post(`/api/v1/reporting/definitions/${salesDefinitionBId}/execute`).set(authA).send({ parameters: { dateFrom: '2026-01-01', dateTo: '2026-01-01' } })).status).toBe(404);
    expect((await request(app).post(`/api/v1/reporting/definitions/${salesDefinitionId}/execute`).set(authB).send({ parameters: { dateFrom: '2026-01-01', dateTo: '2026-01-01' } })).status).toBe(404);

    const organizationOverride = await request(app).get('/api/v1/reporting/definitions').set({ ...authA, 'x-organization-id': identifiers.organizationBId });
    expect(organizationOverride.status).toBe(403);
    expect(organizationOverride.body.error.code).toBe('FORBIDDEN');
    const workspaceOverride = await request(app).get('/api/v1/reporting/definitions').set({ ...authA, 'x-workspace-id': identifiers.workspaceBId });
    expect(workspaceOverride.status).toBe(403);
    expect(workspaceOverride.body.error.code).toBe('FORBIDDEN');
    expect((await request(app).get('/api/v1/reporting/definitions').set({ ...authA, 'x-restaurant-id': identifiers.restaurantBId })).status).toBe(403);
    expect((await request(app).get('/api/v1/reporting/definitions').set(authA).query({ restaurantId: identifiers.restaurantBId })).status).toBe(400);
    expect((await request(app).post('/api/v1/reporting/definitions').set(authA).send({ code: 'SALES_SUMMARY', organizationId: identifiers.organizationBId, workspaceId: identifiers.workspaceBId, restaurantId: identifiers.restaurantBId })).status).toBe(400);
    for (const unsafeDefinition of [
      { code: 'SALES_SUMMARY', sql: 'SELECT 1' },
      { code: 'SALES_SUMMARY', query: 'UPDATE orders SET status = \'CANCELLED\'' },
      { code: 'SALES_SUMMARY', queryDefinition: { sql: 'DROP TABLE orders' } },
      { code: 'SALES_SUMMARY', queryType: 'RAW_SQL' },
      { code: 'SALES_SUMMARY', reportType: 'CUSTOM' },
      { code: 'UNKNOWN_REPORT' },
    ]) {
      expect((await request(app).post('/api/v1/reporting/definitions').set(authA).send(unsafeDefinition)).status).toBe(400);
    }
    expect(await ReportDefinitionModel.count()).toBe(definitionsBefore);
    expect(await ReportExecutionModel.count()).toBe(executionsBefore);
  });
});
