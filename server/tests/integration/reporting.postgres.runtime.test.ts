import request from 'supertest';
import bcrypt from 'bcryptjs';
import { Sequelize } from 'sequelize';
import { createApp } from '../../src/app';
import { createDatabaseManager, DatabaseManager } from '../../src/infrastructure/database/sequelize';
import { AppConfig } from '../../src/config/app.config';
import { OrganizationModel, WorkspaceModel, RestaurantModel, OutletModel } from '../../src/modules/tenancy/infrastructure/models';
import { UserModel, RoleModel, PermissionModel, UserRoleAssignmentModel, RolePermissionModel } from '../../src/modules/access/infrastructure/models';
import { CustomerModel } from '../../src/modules/customers/infrastructure/models';
import { OrderModel } from '../../src/modules/orders/infrastructure/models';
import { LoyaltyProgramModel, LoyaltyAccountModel, LoyaltyTransactionModel } from '../../src/modules/loyalty/infrastructure/models';
import { InventoryCategoryModel, InventoryUnitModel, InventoryItemModel, StockBalanceModel } from '../../src/modules/inventory/infrastructure/models';
import { PaymentModel, RefundModel } from '../../src/modules/payments/infrastructure/models';
import { PurchaseOrderItemModel, PurchaseOrderModel, SupplierModel } from '../../src/modules/procurement/infrastructure/models';
import { ReportDefinitionModel, ReportExecutionModel } from '../../src/modules/reporting/infrastructure/models';

const describeIfRuntime = process.env.REPORTING_RUNTIME === '1' ? describe : describe.skip;
const ids = { organization: '80000000-0000-4000-8000-000000000001', workspace: '80000000-0000-4000-8000-000000000002', restaurant: '80000000-0000-4000-8000-000000000003', outlet: '80000000-0000-4000-8000-000000000004', user: '80000000-0000-4000-8000-000000000005', role: '80000000-0000-4000-8000-000000000006', customer: '80000000-0000-4000-8000-000000000007', program: '80000000-0000-4000-8000-000000000008', account: '80000000-0000-4000-8000-000000000009', order: '80000000-0000-4000-8000-000000000010', payment: '80000000-0000-4000-8000-000000000011', inventoryCategory: '80000000-0000-4000-8000-000000000012', inventoryUnit: '80000000-0000-4000-8000-000000000013', inventoryItem: '80000000-0000-4000-8000-000000000014', stockBalance: '80000000-0000-4000-8000-000000000015' };
function config(): AppConfig { return { serviceName: 'restaurant-api', serviceVersion: '1.0.0', environment: 'test', host: '127.0.0.1', port: 3000, apiPrefix: '/api', apiVersion: 'v1', corsOrigin: [], corsCredentials: true, jsonBodyLimit: '1mb', swaggerEnabled: false, logLevel: 'silent', auth: { passwordSaltRounds: 10, accessSecret: '12345678901234567890123456789012', refreshSecret: 'abcdefghijklmnopqrstuvwxyz123456', issuer: 'restaurant-api', audience: 'restaurant-web', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' }, database: { enabled: true, host: process.env.DB_HOST ?? 'localhost', port: Number(process.env.DB_PORT ?? 5432), name: process.env.DB_NAME ?? 'restaurant_reporting_037c', user: process.env.DB_USER ?? 'postgres', password: process.env.DB_PASSWORD ?? '', poolMax: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 } }; }
async function fixture(sequelize: Sequelize): Promise<void> { await OrganizationModel.create({ id: ids.organization, name: 'Reporting Organization', code: 'REPORT-ORG', status: 'ACTIVE' }); await WorkspaceModel.create({ id: ids.workspace, organizationId: ids.organization, name: 'Reporting Workspace', code: 'REPORT-WS', status: 'ACTIVE' }); await RestaurantModel.create({ id: ids.restaurant, workspaceId: ids.workspace, name: 'Reporting Restaurant', code: 'REPORT-REST', legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' }); await OutletModel.create({ id: ids.outlet, restaurantId: ids.restaurant, name: 'Reporting Outlet', code: 'REPORT-OUTLET', addressLine1: '1 Report Way', addressLine2: null, city: 'Report City', state: null, country: 'US', postalCode: '00000', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' }); await UserModel.create({ id: ids.user, organizationId: ids.organization, email: 'reporting@example.com', firstName: 'Reporting', lastName: 'User', displayName: 'Reporting User', phone: null, passwordHash: await bcrypt.hash('Reporting123!', 10), status: 'ACTIVE' }); await RoleModel.create({ id: ids.role, organizationId: ids.organization, name: 'Reporting Manager', code: 'REPORTING-MANAGER', description: null, status: 'ACTIVE' }); const permissions = await PermissionModel.findAll({ where: { domain: ['reporting-reports', 'reporting-definitions', 'reporting-metrics'], scope: 'RESTAURANT', status: 'ACTIVE' } }); await UserRoleAssignmentModel.create({ userId: ids.user, roleId: ids.role, scopeType: 'RESTAURANT', scopeId: ids.restaurant }); await RolePermissionModel.bulkCreate(permissions.map((permission) => ({ roleId: ids.role, permissionId: permission.id })) as never[]); await CustomerModel.create({ id: ids.customer, organizationId: ids.organization, workspaceId: ids.workspace, restaurantId: ids.restaurant, customerNumber: 'REPORT-CUS', firstName: 'Report', lastName: 'Customer', displayName: null, phone: null, email: null, dateOfBirth: null, gender: null, notes: null, status: 'ACTIVE' }); await OrderModel.create({ id: ids.order, organizationId: ids.organization, workspaceId: ids.workspace, restaurantId: ids.restaurant, outletId: ids.outlet, orderNumber: 'REPORT-ORDER-1', orderType: 'DINE_IN', status: 'COMPLETED', customerId: ids.customer, tableId: null, orderingSessionId: null, source: 'POS', currency: 'USD', subtotal: '100.00', discountTotal: '10.00', taxTotal: '9.00', serviceChargeTotal: '0.00', roundingAdjustment: '0.00', grandTotal: '99.00', notes: null, placedAt: new Date('2026-01-01T10:00:00Z'), confirmedAt: new Date('2026-01-01T10:01:00Z'), completedAt: new Date('2026-01-01T10:30:00Z'), cancelledAt: null, cancelReason: null, createdBy: ids.user, updatedBy: ids.user }); await LoyaltyProgramModel.create({ id: ids.program, organizationId: ids.organization, workspaceId: ids.workspace, restaurantId: ids.restaurant, name: 'Reporting Rewards', description: null, status: 'ACTIVE', pointsPerCurrencyUnit: '1.00', currencyUnit: 'USD', minimumRedeemPoints: 10, maximumRedeemPointsPerOrder: null, pointExpiryDays: null, allowNegativeBalance: false }); await LoyaltyAccountModel.create({ id: ids.account, organizationId: ids.organization, workspaceId: ids.workspace, restaurantId: ids.restaurant, customerId: ids.customer, loyaltyProgramId: ids.program, accountNumber: 'LOY-REPORT', status: 'ACTIVE', pointsBalance: 50, lifetimeEarnedPoints: 50, lifetimeRedeemedPoints: 0 }); await LoyaltyTransactionModel.create({ id: '80000000-0000-4000-8000-000000000011', organizationId: ids.organization, workspaceId: ids.workspace, restaurantId: ids.restaurant, loyaltyAccountId: ids.account, customerId: ids.customer, type: 'EARN', points: 50, balanceBefore: 0, balanceAfter: 50, referenceType: 'ORDER', referenceId: ids.order, description: 'report fixture', metadata: null, expiresAt: null }); await sequelize.query('SELECT 1'); }

describeIfRuntime('reporting PostgreSQL runtime', () => { let manager: DatabaseManager; let app: ReturnType<typeof createApp>; let token: string; let definitions: any[]; const headers = { 'x-organization-id': ids.organization, 'x-workspace-id': ids.workspace, 'x-restaurant-id': ids.restaurant, 'x-outlet-id': ids.outlet };
  it('recomputes changed order values and excludes cancelled or voided orders from sales', async () => {
    const auth = { ...headers, Authorization: `Bearer ${token}` };
    const order = await OrderModel.findByPk(ids.order);
    if (!order) throw new Error('Reporting order fixture is missing.');
    const statusOrderIds = [
      '80000000-0000-4000-8000-000000000022',
      '80000000-0000-4000-8000-000000000023',
    ];
    const original = {
      subtotal: order.subtotal,
      grandTotal: order.grandTotal,
    };
    const definitionsResponse = await request(app).get('/api/v1/reporting/definitions').set(auth);
    const reportDefinitions = definitionsResponse.body.data as Array<{ id: string; code: string }>;
    const execute = (code: string) => request(app)
      .post(`/api/v1/reporting/definitions/${reportDefinitions.find((definition) => definition.code === code)!.id}/execute`)
      .set(auth)
      .send({ parameters: { dateFrom: '2026-01-01', dateTo: '2026-01-01', outletId: ids.outlet } });

    try {
      const orderAttributes = order.toJSON();
      await OrderModel.bulkCreate([
        {
          ...orderAttributes,
          id: statusOrderIds[0],
          orderNumber: 'REPORT-CANCELLED',
          status: 'CANCELLED',
          completedAt: null,
          cancelledAt: new Date('2026-01-01T10:30:00Z'),
          cancelReason: 'Reporting status acceptance',
          createdAt: new Date('2026-01-01T10:00:00Z'),
        },
        {
          ...orderAttributes,
          id: statusOrderIds[1],
          orderNumber: 'REPORT-VOIDED',
          status: 'VOIDED',
          completedAt: null,
          cancelledAt: null,
          cancelReason: null,
          voidedAt: new Date('2026-01-01T10:30:00Z'),
          voidReason: 'Reporting status acceptance',
          createdAt: new Date('2026-01-01T10:00:00Z'),
        },
      ]);
      const cancelledSales = await execute('SALES_SUMMARY');
      const cancelledOrders = await execute('ORDER_SUMMARY');
      expect(cancelledSales.status).toBe(201);
      expect(cancelledSales.body.rows[0]).toMatchObject({ grossSales: 100, netSales: 99, orderCount: 1 });
      expect(cancelledOrders.body.rows[0]).toMatchObject({ totalOrders: 3, completedOrders: 1, cancelledOrders: 1 });
      const voidedSales = await execute('SALES_SUMMARY');
      const voidedOrders = await execute('ORDER_SUMMARY');
      expect(voidedSales.body.rows[0]).toMatchObject({ grossSales: 100, netSales: 99, orderCount: 1 });
      expect(voidedOrders.body.rows[0]).toMatchObject({ totalOrders: 3, completedOrders: 1, cancelledOrders: 1 });

      await order.update({
        subtotal: '125.00',
        grandTotal: '124.00',
      });
      const updatedSales = await execute('SALES_SUMMARY');
      expect(updatedSales.body.rows[0]).toMatchObject({ grossSales: 125, netSales: 124, orderCount: 1 });
    } finally {
      await order.update(original);
      await OrderModel.destroy({ where: { id: statusOrderIds } });
    }
  });
  beforeAll(async () => { const current = config(); manager = createDatabaseManager(current.database); app = createApp({ config: current, databaseManager: manager }); const sequelize = manager.connect()!; await fixture(sequelize); await InventoryCategoryModel.create({ id: ids.inventoryCategory, restaurantId: ids.restaurant, code: 'REPORT-CAT', name: 'Reporting Stock', description: null, status: 'ACTIVE' }); await InventoryUnitModel.create({ id: ids.inventoryUnit, restaurantId: ids.restaurant, code: 'EA', name: 'Each', symbol: 'ea', unitType: 'COUNT', baseUnitCode: null, conversionFactor: '1.000000', precision: 0, status: 'ACTIVE' }); await InventoryItemModel.create({ id: ids.inventoryItem, restaurantId: ids.restaurant, outletId: ids.outlet, categoryId: ids.inventoryCategory, unitId: ids.inventoryUnit, sku: 'REPORT-STOCK', name: 'Reporting Stock Item', description: null, itemType: 'RAW_MATERIAL', status: 'ACTIVE', minimumStockLevel: '5.000000', reorderLevel: '10.000000', reorderQuantity: '20.000000', maximumStockLevel: '100.000000', trackBatch: false, trackExpiry: false, isPerishable: false, defaultCost: '2.500000', barcode: null }); await StockBalanceModel.create({ id: ids.stockBalance, inventoryItemId: ids.inventoryItem, outletId: ids.outlet, quantityOnHand: '20.000000', quantityReserved: '2.000000', quantityAvailable: '18.000000', averageCost: '2.500000', lastMovementAt: null, version: 0 }); const login = await request(app).post('/api/v1/auth/login').send({ email: 'reporting@example.com', password: 'Reporting123!' }); expect(login.status).toBe(200); token = login.body.data.accessToken; });
  beforeEach(async () => { if (!(await PaymentModel.findByPk(ids.payment))) await PaymentModel.create({ id: ids.payment, organizationId: ids.organization, workspaceId: ids.workspace, restaurantId: ids.restaurant, outletId: ids.outlet, orderId: ids.order, paymentNumber: 'PAY-REPORT-1', status: 'CAPTURED', paymentMethod: 'CARD', currency: 'USD', amount: '99.00', tipAmount: '0.00', totalAmount: '99.00', receivedAmount: '99.00', changeAmount: '0.00', reference: 'REPORT-PAY', notes: null, processedAt: new Date('2026-01-01T10:31:00Z'), createdByUserId: ids.user, updatedByUserId: ids.user, createdAt: new Date('2026-01-01T10:31:00Z'), updatedAt: new Date('2026-01-01T10:31:00Z') }); });
  afterAll(async () => { await manager.close(); });
  it('reports only processed refund ledger amounts without multiplying payment totals', async () => {
    const auth = { ...headers, Authorization: `Bearer ${token}` };
    const refundIds = [
      '80000000-0000-4000-8000-000000000099',
      '80000000-0000-4000-8000-000000000098',
    ];
    await RefundModel.bulkCreate([
      {
        id: refundIds[0],
        organizationId: ids.organization,
        workspaceId: ids.workspace,
        restaurantId: ids.restaurant,
        outletId: ids.outlet,
        paymentId: ids.payment,
        orderId: ids.order,
        refundNumber: 'REFUND-REPORT-1',
        status: 'PROCESSED',
        amount: '10.00',
        reason: 'Reporting runtime refund',
        reference: null,
        createdByUserId: ids.user,
        processedAt: new Date('2026-01-01T11:00:00Z'),
        createdAt: new Date('2026-01-01T10:59:00Z'),
        updatedAt: new Date('2026-01-01T11:00:00Z'),
      },
      {
        id: refundIds[1],
        organizationId: ids.organization,
        workspaceId: ids.workspace,
        restaurantId: ids.restaurant,
        outletId: ids.outlet,
        paymentId: ids.payment,
        orderId: ids.order,
        refundNumber: 'REFUND-REPORT-PENDING',
        status: 'PENDING',
        amount: '5.00',
        reason: 'Pending refund must not be counted',
        reference: null,
        createdByUserId: ids.user,
        processedAt: null,
        createdAt: new Date('2026-01-01T11:01:00Z'),
        updatedAt: new Date('2026-01-01T11:01:00Z'),
      },
    ]);
    try {
      const definitions = await request(app).get('/api/v1/reporting/definitions').set(auth);
      const paymentDefinition = (definitions.body.data as Array<{ id: string; code: string }>)
        .find((item) => item.code === 'PAYMENT_SUMMARY')!;
      const report = await request(app).post(`/api/v1/reporting/definitions/${paymentDefinition.id}/execute`)
        .set(auth).send({ parameters: { dateFrom: '2026-01-01', dateTo: '2026-01-01', outletId: ids.outlet } });

      expect(report.status).toBe(201);
      expect(report.body.rows).toEqual([{
        paymentMethod: 'CARD',
        paymentCount: 1,
        capturedAmount: 99,
        refundedAmount: 10,
        netCollectedAmount: 89,
      }]);
    } finally {
      await RefundModel.destroy({ where: { id: refundIds } });
    }
  });
  it('allows an authorized user to read execution history detail', async () => { const auth = { ...headers, Authorization: `Bearer ${token}` }; const reportList = await request(app).get('/api/v1/reporting/definitions').set(auth); const salesDefinition = (reportList.body.data as Array<{ id: string; code: string }>).find((definition) => definition.code === 'SALES_SUMMARY')!; const execution = await request(app).post(`/api/v1/reporting/definitions/${salesDefinition.id}/execute`).set(auth).send({ parameters: { dateFrom: '2026-01-01', dateTo: '2026-01-01' } }); expect(execution.status).toBe(201); const history = await request(app).get('/api/v1/reporting/executions').set(auth); expect(history.status).toBe(200); expect(history.body.data.length).toBeGreaterThan(0); const executionId = history.body.data[0].id; const detail = await request(app).get(`/api/v1/reporting/executions/${executionId}`).set(auth); expect(detail.status).toBe(200); expect(detail.body.data.id).toBe(executionId); expect(detail.body.data.restaurantId).toBe(ids.restaurant); });
  it('returns exact results for all seven reports without changing source-domain records', async () => {
    const auth = { ...headers, Authorization: `Bearer ${token}` };
    const definitionsResponse = await request(app).get('/api/v1/reporting/definitions').set(auth);
    expect(definitionsResponse.status).toBe(200);
    const reportDefinitions = definitionsResponse.body.data as Array<{ id: string; code: string }>;
    const countSources = async () => Promise.all([
      OrderModel.count({ where: { restaurantId: ids.restaurant } }),
      PaymentModel.count({ where: { restaurantId: ids.restaurant } }),
      InventoryItemModel.count({ where: { restaurantId: ids.restaurant } }),
      StockBalanceModel.count({ where: { inventoryItemId: ids.inventoryItem } }),
      SupplierModel.count({ where: { restaurantId: ids.restaurant } }),
      PurchaseOrderModel.count({ where: { restaurantId: ids.restaurant } }),
      PurchaseOrderItemModel.count(),
      CustomerModel.count({ where: { restaurantId: ids.restaurant } }),
      LoyaltyTransactionModel.count({ where: { restaurantId: ids.restaurant } }),
    ]);
    const sourceBefore = await countSources();
    const expectedByCode: Record<string, Record<string, unknown>> = {
      SALES_SUMMARY: { grossSales: 100, discounts: 10, taxes: 9, netSales: 99, orderCount: 1, averageOrderValue: 99 },
      ORDER_SUMMARY: { orderType: 'DINE_IN', totalOrders: 1, completedOrders: 1, cancelledOrders: 0, averageOrderValue: 99 },
      PAYMENT_SUMMARY: { paymentMethod: 'CARD', paymentCount: 1, capturedAmount: 99, refundedAmount: 0, netCollectedAmount: 99 },
      INVENTORY_SUMMARY: { inventoryItemId: ids.inventoryItem, outletId: ids.outlet, quantityOnHand: 20, quantityReserved: 2, quantityAvailable: 18, averageCost: 2.5, stockValue: 45, lowStock: false },
      PROCUREMENT_SUMMARY: { purchaseOrderCount: 0, openPurchaseOrders: 0, receivedOrders: 0, orderedValue: 0, orderedQuantity: 0, orderedItemValue: 0, receivedQuantity: 0, receivedValue: 0, outstandingQuantity: 0, outstandingValue: 0 },
      CUSTOMER_SUMMARY: { totalCustomers: 1, activeCustomers: 1, inactiveCustomers: 0, newCustomers: 0, customerOrders: 1, customerSales: 99 },
      LOYALTY_SUMMARY: { activeAccounts: 1, pointsEarned: 0, pointsRedeemed: 0, pointsAdjusted: 0, currentOutstandingPoints: 50 },
    };

    for (const [code, expected] of Object.entries(expectedByCode)) {
      const definition = reportDefinitions.find((item) => item.code === code);
      const response = await request(app).post(`/api/v1/reporting/definitions/${definition!.id}/execute`).set(auth).send({ parameters: { dateFrom: '2026-01-01', dateTo: '2026-01-01', outletId: ids.outlet } });
      expect(response.status).toBe(201);
      expect(response.body.execution.status).toBe('COMPLETED');
      expect(response.body.execution.restaurantId).toBe(ids.restaurant);
      expect(response.body.rows[0]).toMatchObject(expected);
    }

    const kpis = await request(app).get('/api/v1/reporting/kpis').set(auth).query({ dateFrom: '2026-01-01', dateTo: '2026-01-01', outletId: ids.outlet });
    expect(kpis.status).toBe(200);
    expect(kpis.body.metrics).toHaveLength(16);
    expect(await countSources()).toEqual(sourceBefore);
  });
  it('returns exact values for all 16 controlled KPIs', async () => { const response = await request(app).get('/api/v1/reporting/kpis').set({ ...headers, Authorization: `Bearer ${token}` }).query({ dateFrom: '2026-01-01', dateTo: '2026-01-01' }); expect(response.status).toBe(200); expect(response.body.metrics).toHaveLength(16); expect(Object.fromEntries(response.body.metrics.map((metric: { code: string; value: number }) => [metric.code, metric.value]))).toEqual({ TOTAL_SALES: 100, NET_SALES: 99, TOTAL_ORDERS: 1, COMPLETED_ORDERS: 1, CANCELLED_ORDERS: 0, AVERAGE_ORDER_VALUE: 99, TOTAL_DISCOUNTS: 10, TOTAL_TAX: 9, CAPTURED_PAYMENTS: 99, REFUNDED_PAYMENTS: 0, ACTIVE_CUSTOMERS: 1, NEW_CUSTOMERS: 0, LOW_STOCK_ITEMS: 0, OPEN_PURCHASE_ORDERS: 0, POINTS_EARNED: 0, POINTS_REDEEMED: 0 }); });
  it('lists controlled definitions and metrics without accepting SQL', async () => { const auth = { ...headers, Authorization: `Bearer ${token}` }; const list = await request(app).get('/api/v1/reporting/definitions').set(auth); expect(list.status).toBe(200); definitions = list.body.data; expect(definitions.map((item) => item.code)).toEqual(expect.arrayContaining(['SALES_SUMMARY', 'ORDER_SUMMARY', 'PAYMENT_SUMMARY', 'INVENTORY_SUMMARY', 'PROCUREMENT_SUMMARY', 'CUSTOMER_SUMMARY', 'LOYALTY_SUMMARY'])); const metrics = await request(app).get('/api/v1/reporting/metrics').set(auth); expect(metrics.status).toBe(200); expect(metrics.body.data.map((item: any) => item.code)).toEqual(expect.arrayContaining(['TOTAL_SALES', 'POINTS_EARNED'])); const sql = await request(app).post('/api/v1/reporting/definitions').set(auth).send({ code: 'SALES_SUMMARY', sql: 'DROP TABLE orders' }); expect(sql.status).toBe(400); });
  it('executes every controlled catalog report deterministically and exposes KPI/history results', async () => { const auth = { ...headers, Authorization: `Bearer ${token}` }; for (const code of ['SALES_SUMMARY', 'ORDER_SUMMARY', 'PAYMENT_SUMMARY', 'INVENTORY_SUMMARY', 'PROCUREMENT_SUMMARY', 'CUSTOMER_SUMMARY', 'LOYALTY_SUMMARY']) { const definition = definitions.find((item) => item.code === code); const response = await request(app).post(`/api/v1/reporting/definitions/${definition.id}/execute`).set(auth).send({ parameters: { dateFrom: '2026-01-01', dateTo: '2026-01-01', outletId: ids.outlet } }); expect(response.status).toBe(201); expect(response.body.execution.status).toBe('COMPLETED'); expect(response.body.execution.rowCount).toBeGreaterThan(0); } const sales = await request(app).post(`/api/v1/reporting/definitions/${definitions.find((item) => item.code === 'SALES_SUMMARY').id}/execute`).set(auth).send({ parameters: { dateFrom: '2026-01-01', dateTo: '2026-01-01' } }); expect(sales.body.rows[0].grossSales).toBe(100); expect(sales.body.rows[0].discounts).toBe(10); expect(sales.body.rows[0].netSales).toBe(99); const history = await request(app).get('/api/v1/reporting/executions').set(auth); expect(history.status).toBe(200); expect(history.body.data.length).toBeGreaterThanOrEqual(7); const kpis = await request(app).get('/api/v1/reporting/kpis').set(auth).query({ dateFrom: '2026-01-01', dateTo: '2026-01-01' }); expect(kpis.status).toBe(200); expect(kpis.body.metrics.some((metric: any) => metric.code === 'TOTAL_SALES')).toBe(true); expect(await ReportExecutionModel.count({ where: { restaurantId: ids.restaurant } })).toBeGreaterThanOrEqual(8); process.env.REPORTING_FORCE_EXECUTION_FAILURE = '1'; const failure = await request(app).post(`/api/v1/reporting/definitions/${definitions.find((item) => item.code === 'SALES_SUMMARY').id}/execute`).set(auth).send({ parameters: { dateFrom: '2026-01-01', dateTo: '2026-01-01' } }); delete process.env.REPORTING_FORCE_EXECUTION_FAILURE; expect(failure.status).toBe(503); expect(failure.body.error.code).toBe('DATABASE_ERROR'); expect(failure.body.requestId).toBeTruthy(); const failedExecution = await ReportExecutionModel.findOne({ where: { restaurantId: ids.restaurant, status: 'FAILED' }, order: [['createdAt', 'DESC']] }); expect(failedExecution).not.toBeNull(); expect(failedExecution!.completedAt).toEqual(expect.any(Date)); expect(failedExecution!.errorCode).toBe('DATABASE_ERROR'); expect(failedExecution!.executionMetadata).toBeNull(); expect(failedExecution!.rowCount).toBe(0); const recovery = await request(app).post(`/api/v1/reporting/definitions/${definitions.find((item) => item.code === 'SALES_SUMMARY').id}/execute`).set(auth).send({ parameters: { dateFrom: '2026-01-01', dateTo: '2026-01-01' } }); expect(recovery.status).toBe(201); expect(recovery.body.execution.status).toBe('COMPLETED'); });
});
