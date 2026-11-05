import request from 'supertest';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { Sequelize } from 'sequelize';
import { createApp } from '../../src/app';
import { createDatabaseManager, DatabaseManager } from '../../src/infrastructure/database/sequelize';
import { AppConfig } from '../../src/config/app.config';
import { OrganizationModel, WorkspaceModel, RestaurantModel, OutletModel } from '../../src/modules/tenancy/infrastructure/models';
import { UserModel, RoleModel, PermissionModel, UserRoleAssignmentModel, RolePermissionModel } from '../../src/modules/access/infrastructure/models';
import { RestaurantSettingsModel, OutletSettingsModel } from '../../src/modules/restaurant-admin/infrastructure/models';
import { MenuModel, MenuCategoryModel, MenuItemModel, MenuItemPriceModel } from '../../src/modules/catalog/infrastructure/models';
import { CustomerModel } from '../../src/modules/customers/infrastructure/models';
import { OrderModel } from '../../src/modules/orders/infrastructure/models';
import { LoyaltyAccountModel, LoyaltyProgramModel, LoyaltyTransactionModel } from '../../src/modules/loyalty/infrastructure/models';
import { AuditLogModel } from '../../src/modules/audit/infrastructure/models';

const describeIfRuntime = process.env.LOYALTY_RUNTIME === '1' ? describe : describe.skip;
const ids = {
  organization: '60000000-0000-4000-8000-000000000001', workspace: '60000000-0000-4000-8000-000000000002', restaurant: '60000000-0000-4000-8000-000000000003', outlet: '60000000-0000-4000-8000-000000000004', user: '60000000-0000-4000-8000-000000000005', role: '60000000-0000-4000-8000-000000000006', customer: '60000000-0000-4000-8000-000000000007', menu: '60000000-0000-4000-8000-000000000008', category: '60000000-0000-4000-8000-000000000009', item: '60000000-0000-4000-8000-000000000010',
};

function config(): AppConfig {
  return { serviceName: 'restaurant-api', serviceVersion: '1.0.0', environment: 'test', host: '127.0.0.1', port: 3000, apiPrefix: '/api', apiVersion: 'v1', corsOrigin: [], corsCredentials: true, jsonBodyLimit: '1mb', swaggerEnabled: false, logLevel: 'silent', auth: { passwordSaltRounds: 10, accessSecret: '12345678901234567890123456789012', refreshSecret: 'abcdefghijklmnopqrstuvwxyz123456', issuer: 'restaurant-api', audience: 'restaurant-web', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' }, database: { enabled: true, host: process.env.DB_HOST ?? 'localhost', port: Number(process.env.DB_PORT ?? 55432), name: process.env.DB_NAME ?? 'restaurant_loyalty_036f', user: process.env.DB_USER ?? 'postgres', password: process.env.DB_PASSWORD ?? '', poolMax: 20, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 } };
}

async function fixture(sequelize: Sequelize): Promise<void> {
  await OrganizationModel.create({ id: ids.organization, name: 'Loyalty 036F Organization', code: 'LOY-036F-ORG', status: 'ACTIVE' });
  await WorkspaceModel.create({ id: ids.workspace, organizationId: ids.organization, name: 'Loyalty 036F Workspace', code: 'LOY-036F-WORKSPACE', status: 'ACTIVE' });
  await RestaurantModel.create({ id: ids.restaurant, workspaceId: ids.workspace, name: 'Loyalty 036F Restaurant', code: 'LOY-036F-RESTAURANT', legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
  await OutletModel.create({ id: ids.outlet, restaurantId: ids.restaurant, name: 'Loyalty 036F Outlet', code: 'LOY-036F-OUTLET', addressLine1: '1 Runtime Street', addressLine2: null, city: 'Runtime City', state: null, country: 'US', postalCode: '00000', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
  await RestaurantSettingsModel.create({ restaurantId: ids.restaurant, status: 'ACTIVE', currency: 'USD', timezone: 'UTC', locale: 'en-US', serviceConfiguration: { dineIn: true }, orderNumberConfiguration: { prefix: '036F-', startingNumber: 1, resetFrequency: 'NEVER' }, taxConfiguration: { defaultTaxRate: 0 } } as never);
  await OutletSettingsModel.create({ outletId: ids.outlet, status: 'ACTIVE', currency: 'USD', timezone: 'UTC', qrConfiguration: { qrOrderingEnabled: false } } as never);
  await UserModel.create({ id: ids.user, organizationId: ids.organization, email: 'loyalty-036f@example.com', firstName: 'Loyalty', lastName: '036F', displayName: 'Loyalty 036F', phone: null, passwordHash: await bcrypt.hash('Loyalty036F123!', 10), status: 'ACTIVE' });
  await RoleModel.create({ id: ids.role, organizationId: ids.organization, name: 'Loyalty 036F Manager', code: 'LOY-036F-MANAGER', description: null, status: 'ACTIVE' });
  const permissions = await PermissionModel.findAll({ where: { domain: ['orders', 'loyalty-programs', 'loyalty-accounts', 'loyalty-transactions', 'loyalty-rewards'], scope: 'RESTAURANT', status: 'ACTIVE' } });
  await UserRoleAssignmentModel.create({ userId: ids.user, roleId: ids.role, scopeType: 'RESTAURANT', scopeId: ids.restaurant });
  await RolePermissionModel.bulkCreate(permissions.map((permission) => ({ roleId: ids.role, permissionId: permission.id })) as never[]);
  await CustomerModel.create({ id: ids.customer, organizationId: ids.organization, workspaceId: ids.workspace, restaurantId: ids.restaurant, customerNumber: 'CUS-036F-000001', firstName: 'Runtime', lastName: 'Customer', displayName: null, phone: null, email: 'customer-036f@example.com', dateOfBirth: null, gender: null, notes: null, status: 'ACTIVE' });
  await MenuModel.create({ id: ids.menu, restaurantId: ids.restaurant, name: 'Loyalty 036F Menu', code: 'LOY-036F-MENU', description: null, status: 'ACTIVE', isDefault: true, displayOrder: 1, validFrom: null, validTo: null });
  await MenuCategoryModel.create({ id: ids.category, restaurantId: ids.restaurant, menuId: ids.menu, parentCategoryId: null, name: 'Runtime Items', code: 'LOY-036F-CATEGORY', description: null, imageUrl: null, displayOrder: 1, status: 'ACTIVE' });
  await MenuItemModel.create({ id: ids.item, restaurantId: ids.restaurant, menuId: ids.menu, categoryId: ids.category, sku: 'LOY-036F-ITEM', name: 'Runtime Item', shortName: null, description: null, imageUrl: null, status: 'ACTIVE', itemType: 'FOOD', isVegetarian: true, isVegan: false, isAvailable: true, displayOrder: 1, preparationTimeMinutes: 5, calorieInfo: null, taxCategoryId: null });
  await MenuItemPriceModel.create({ menuItemId: ids.item, outletId: ids.outlet, price: '500.00', compareAtPrice: null, currency: 'USD', effectiveFrom: null, effectiveTo: null, isDefault: true, status: 'ACTIVE' });
  await sequelize.query('SELECT 1');
}

describeIfRuntime('Loyalty 036F full PostgreSQL acceptance', () => {
  let manager: DatabaseManager;
  let app: ReturnType<typeof createApp>;
  let sequelize: Sequelize;
  let token: string;
  let programId: string;
  let accountId: string;
  const headers = { 'x-organization-id': ids.organization, 'x-workspace-id': ids.workspace, 'x-restaurant-id': ids.restaurant };
  const auth = () => ({ ...headers, Authorization: `Bearer ${token}` });

  async function createCompletedOrder(discount = '0.00'): Promise<any> {
    const created = await request(app).post('/api/v1/orders').set(auth()).send({ organizationId: ids.organization, workspaceId: ids.workspace, restaurantId: ids.restaurant, outletId: ids.outlet, orderType: 'DINE_IN', source: 'POS', currency: 'USD', customerId: ids.customer, items: [{ menuItemId: ids.item, quantity: 2 }], discounts: discount === '0.00' ? [] : [{ name: 'Runtime Discount', type: 'FIXED', value: discount }] });
    expect(created.status).toBe(201);
    const orderId = created.body.data.id;
    for (const toStatus of ['PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED']) {
      const transitioned = await request(app).post(`/api/v1/orders/${orderId}/status`).set(auth()).send({ toStatus });
      expect(transitioned.status).toBe(200);
    }
    return OrderModel.findByPk(orderId);
  }

  beforeAll(async () => {
    const current = config();
    manager = createDatabaseManager(current.database);
    app = createApp({ config: current, databaseManager: manager });
    sequelize = manager.connect()!;
    await fixture(sequelize);
    const login = await request(app).post('/api/v1/auth/login').send({ email: 'loyalty-036f@example.com', password: 'Loyalty036F123!' });
    expect(login.status).toBe(200);
    token = login.body.data.accessToken;
    const program = await request(app).post('/api/v1/loyalty/programs').set(auth()).send({ name: '036F Rewards', pointsPerCurrencyUnit: '1.00', currencyUnit: 'USD', minimumRedeemPoints: 10, maximumRedeemPointsPerOrder: 2000 });
    expect(program.status).toBe(201);
    programId = program.body.data.id;
    const account = await request(app).post('/api/v1/loyalty/accounts').set(auth()).send({ customerId: ids.customer, loyaltyProgramId: programId });
    expect(account.status).toBe(201);
    accountId = account.body.data.id;
  });

  afterAll(async () => { await manager.close(); });

  it('creates a real completed Order and earns from discounted subtotal before tax', async () => {
    const order = await createCompletedOrder('100.00');
    expect(order.customerId).toBe(ids.customer);
    expect(order.restaurantId).toBe(ids.restaurant);
    expect(order.outletId).toBe(ids.outlet);
    expect(order.status).toBe('COMPLETED');
    expect(order.subtotal).toBe('1000.00');
    expect(order.discountTotal).toBe('100.00');
    expect(order.taxTotal).toBe('0.00');
    const expectedPoints = Math.floor((Number(order.subtotal) - Number(order.discountTotal)) * 1);
    const earned = await request(app).post(`/api/v1/loyalty/orders/${order.id}/earn`).set(auth()).send();
    expect(earned.status).toBe(201);
    const row = await LoyaltyTransactionModel.findOne({ where: { loyaltyAccountId: accountId, referenceType: 'ORDER', referenceId: order.id, type: 'EARN' } });
    expect(row?.points).toBe(expectedPoints);
    expect(row?.balanceBefore).toBe(0);
    expect(row?.balanceAfter).toBe(expectedPoints);
    expect((await LoyaltyAccountModel.findByPk(accountId))?.lifetimeEarnedPoints).toBe(expectedPoints);
  });

  it('protects sequential and ten-way same-order earning from duplicate financial effects', async () => {
    const order = await createCompletedOrder();
    const first = await request(app).post(`/api/v1/loyalty/orders/${order.id}/earn`).set(auth()).send();
    const second = await request(app).post(`/api/v1/loyalty/orders/${order.id}/earn`).set(auth()).send();
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    const before = await LoyaltyAccountModel.findByPk(accountId);
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => request(app).post(`/api/v1/loyalty/orders/${order.id}/earn`).set(auth()).send()));
    const fulfilled = results.filter((result) => result.status === 'fulfilled').length;
    const rows = await LoyaltyTransactionModel.findAll({ where: { loyaltyAccountId: accountId, referenceType: 'ORDER', referenceId: order.id, type: 'EARN' } });
    const after = await LoyaltyAccountModel.findByPk(accountId);
    expect(fulfilled).toBe(10);
    expect(rows).toHaveLength(1);
    expect(after?.pointsBalance).toBe(before?.pointsBalance);
    expect(after?.lifetimeEarnedPoints).toBe(before?.lifetimeEarnedPoints);
  });

  it('earns ten independent Orders concurrently and preserves the ledger chain', async () => {
    const orders = await Promise.all(Array.from({ length: 10 }, () => createCompletedOrder()));
    const before = await LoyaltyAccountModel.findByPk(accountId);
    const results = await Promise.allSettled(orders.map((order) => request(app).post(`/api/v1/loyalty/orders/${order.id}/earn`).set(auth()).send()));
    expect(results.every((result) => result.status === 'fulfilled' && result.value.status === 201)).toBe(true);
    const rows = await LoyaltyTransactionModel.findAll({ where: { loyaltyAccountId: accountId, referenceType: 'ORDER', type: 'EARN' }, order: [['createdAt', 'ASC']] });
    const earnedRows = rows.filter((row) => orders.some((order) => order.id === row.referenceId));
    const expectedPoints = orders.reduce((total, order) => total + Math.floor(Number(order.subtotal) - Number(order.discountTotal)), 0);
    const after = await LoyaltyAccountModel.findByPk(accountId);
    expect(earnedRows).toHaveLength(10);
    expect(after!.pointsBalance - before!.pointsBalance).toBe(expectedPoints);
    expect(after!.lifetimeEarnedPoints - before!.lifetimeEarnedPoints).toBe(expectedPoints);
    for (const row of earnedRows) expect(row.balanceAfter - row.balanceBefore).toBe(row.points);
  });

  it('serializes ten concurrent redemptions without negative balances', async () => {
    await request(app).post(`/api/v1/loyalty/accounts/${accountId}/earn`).set(auth()).send({ points: 5000, description: 'Redemption seed' });
    const before = await LoyaltyAccountModel.findByPk(accountId);
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => request(app).post(`/api/v1/loyalty/accounts/${accountId}/redeem`).set(auth()).send({ points: 1500, description: '036F concurrent redemption' })));
    const responses = results.filter((result): result is PromiseFulfilledResult<request.Response> => result.status === 'fulfilled').map((result) => result.value);
    const successes = responses.filter((response) => response.status === 201);
    const account = await LoyaltyAccountModel.findByPk(accountId);
    const redemptions = await LoyaltyTransactionModel.findAll({ where: { loyaltyAccountId: accountId, type: 'REDEEM' } });
    expect(successes.length).toBeLessThanOrEqual(10);
    expect(account!.pointsBalance).toBeGreaterThanOrEqual(0);
    expect(redemptions.reduce((total, row) => total + Math.abs(row.points), 0)).toBe(before!.pointsBalance - account!.pointsBalance);
    for (const row of redemptions) expect(row.balanceAfter - row.balanceBefore).toBe(row.points);
  });

  it('rolls back account creation and all point mutations, then recovers normally', async () => {
    const rollbackCustomerId = randomUUID();
    await CustomerModel.create({ id: rollbackCustomerId, organizationId: ids.organization, workspaceId: ids.workspace, restaurantId: ids.restaurant, customerNumber: 'CUS-036F-ROLLBACK', firstName: 'Rollback', lastName: 'Customer', displayName: null, phone: null, email: null, dateOfBirth: null, gender: null, notes: null, status: 'ACTIVE' });
    const beforeAccounts = await LoyaltyAccountModel.count({ where: { customerId: rollbackCustomerId } });
    const beforeCounter = (await sequelize.query('SELECT current_number FROM loyalty_account_counters WHERE restaurant_id = :restaurantId', { replacements: { restaurantId: ids.restaurant }, type: 'SELECT' }) as Array<{ current_number: number }>)[0].current_number;
    const beforeAudits = await AuditLogModel.count({ where: { domain: 'LOYALTY', resourceType: 'LOYALTY_ACCOUNT', action: 'CREATE' } });
    process.env.LOYALTY_FORCE_CREATE_FAILURE = '1';
    try {
      const failed = await request(app).post('/api/v1/loyalty/accounts').set(auth()).send({ customerId: rollbackCustomerId, loyaltyProgramId: programId });
      expect(failed.status).toBe(503);
    } finally { delete process.env.LOYALTY_FORCE_CREATE_FAILURE; }
    expect(await LoyaltyAccountModel.count({ where: { customerId: rollbackCustomerId } })).toBe(beforeAccounts);
    expect((await sequelize.query('SELECT current_number FROM loyalty_account_counters WHERE restaurant_id = :restaurantId', { replacements: { restaurantId: ids.restaurant }, type: 'SELECT' }) as Array<{ current_number: number }>)[0].current_number).toBe(beforeCounter);
    expect(await AuditLogModel.count({ where: { domain: 'LOYALTY', resourceType: 'LOYALTY_ACCOUNT', action: 'CREATE' } })).toBe(beforeAudits);
    const recoveredAccount = await request(app).post('/api/v1/loyalty/accounts').set(auth()).send({ customerId: rollbackCustomerId, loyaltyProgramId: programId });
    expect(recoveredAccount.status).toBe(201);

    const rollbackOrder = await createCompletedOrder();
    const beforeBalance = (await LoyaltyAccountModel.findByPk(accountId))!.pointsBalance;
    const beforeTransactions = await LoyaltyTransactionModel.count({ where: { loyaltyAccountId: accountId } });
    const beforeMutationAudits = await AuditLogModel.count({ where: { domain: 'LOYALTY', resourceType: 'LOYALTY_TRANSACTION', action: 'CREATE' } });
    for (const type of ['EARN', 'REDEEM', 'ADJUSTMENT_CREDIT']) {
      await sequelize.query('CREATE OR REPLACE FUNCTION runtime_loyalty_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.type = \'EARN\' OR NEW.type = \'REDEEM\' OR NEW.type = \'ADJUSTMENT_CREDIT\' THEN RAISE EXCEPTION \'runtime loyalty rollback\'; END IF; RETURN NEW; END; $$;');
      await sequelize.query('DROP TRIGGER IF EXISTS runtime_loyalty_failure_trigger ON loyalty_transactions');
      await sequelize.query('CREATE TRIGGER runtime_loyalty_failure_trigger BEFORE INSERT ON loyalty_transactions FOR EACH ROW EXECUTE FUNCTION runtime_loyalty_failure()');
      try {
        const failed = type === 'EARN'
          ? await request(app).post(`/api/v1/loyalty/orders/${rollbackOrder.id}/earn`).set(auth()).send()
          : type === 'REDEEM'
            ? await request(app).post(`/api/v1/loyalty/accounts/${accountId}/redeem`).set(auth()).send({ points: 10, description: 'rollback redeem' })
            : await request(app).post(`/api/v1/loyalty/accounts/${accountId}/adjust`).set(auth()).send({ points: 10, description: 'rollback adjustment' });
        expect(failed.status).toBe(503);
      } finally {
        await sequelize.query('DROP TRIGGER IF EXISTS runtime_loyalty_failure_trigger ON loyalty_transactions');
        await sequelize.query('DROP FUNCTION IF EXISTS runtime_loyalty_failure()');
      }
      expect((await LoyaltyAccountModel.findByPk(accountId))!.pointsBalance).toBe(beforeBalance);
      expect(await LoyaltyTransactionModel.count({ where: { loyaltyAccountId: accountId } })).toBe(beforeTransactions);
      expect(await AuditLogModel.count({ where: { domain: 'LOYALTY', resourceType: 'LOYALTY_TRANSACTION', action: 'CREATE' } })).toBe(beforeMutationAudits);
    }
    const recoveredEarn = await request(app).post(`/api/v1/loyalty/orders/${rollbackOrder.id}/earn`).set(auth()).send();
    expect(recoveredEarn.status).toBe(201);
  });

  it('enforces HTTP authentication, capability, scope, program, and account-state boundaries', async () => {
    const order = await createCompletedOrder();
    const before = await LoyaltyAccountModel.findByPk(accountId);
    expect((await request(app).post(`/api/v1/loyalty/orders/${order.id}/earn`).set(headers).send()).status).toBe(401);
    expect((await request(app).post(`/api/v1/loyalty/orders/${order.id}/earn`).set({ ...headers, Authorization: 'Bearer malformed' }).send()).status).toBe(401);
    expect((await request(app).post(`/api/v1/loyalty/orders/${order.id}/earn`).set({ ...headers, Authorization: `Bearer ${token}` }).send({ organizationId: randomUUID(), workspaceId: randomUUID(), restaurantId: randomUUID() })).status).toBe(201);
    const afterValid = await LoyaltyAccountModel.findByPk(accountId);
    expect(afterValid!.pointsBalance).toBe(before!.pointsBalance + 1000);
    for (const override of ['x-organization-id', 'x-workspace-id', 'x-restaurant-id']) {
      const response = await request(app).get(`/api/v1/loyalty/accounts/${accountId}`).set({ ...headers, Authorization: `Bearer ${token}`, [override]: randomUUID() });
      expect(response.status).toBe(200);
      expect(response.body.data.restaurantId).toBe(ids.restaurant);
    }
    const beforeInactive = await LoyaltyAccountModel.findByPk(accountId);
    await request(app).patch(`/api/v1/loyalty/programs/${programId}`).set(auth()).send({ status: 'INACTIVE' });
    const inactive = await request(app).post(`/api/v1/loyalty/orders/${order.id}/earn`).set(auth()).send();
    expect([400, 404]).toContain(inactive.status);
    await request(app).patch(`/api/v1/loyalty/programs/${programId}`).set(auth()).send({ status: 'ACTIVE' });
    expect((await LoyaltyAccountModel.findByPk(accountId))!.pointsBalance).toBe(beforeInactive!.pointsBalance);
    await request(app).patch(`/api/v1/loyalty/accounts/${accountId}`).set(auth()).send({ status: 'CLOSED' });
    const closedEarn = await request(app).post(`/api/v1/loyalty/accounts/${accountId}/earn`).set(auth()).send({ points: 10, description: 'closed account' });
    expect(closedEarn.status).toBe(400);
    await request(app).patch(`/api/v1/loyalty/accounts/${accountId}`).set(auth()).send({ status: 'ACTIVE' });
    expect((await LoyaltyAccountModel.findByPk(accountId))!.pointsBalance).toBe(beforeInactive!.pointsBalance);
  });

  it('verifies PostgreSQL ledger and relationship integrity', async () => {
    const accounts = await LoyaltyAccountModel.findAll();
    const transactions = await LoyaltyTransactionModel.findAll();
    expect(accounts.every((account) => account.pointsBalance >= 0)).toBe(true);
    expect(transactions.every((transaction) => transaction.balanceAfter - transaction.balanceBefore === transaction.points)).toBe(true);
    for (const account of accounts) {
      const accountTransactions = transactions.filter((transaction) => transaction.loyaltyAccountId === account.id);
      expect(account.pointsBalance).toBe(accountTransactions.reduce((total, transaction) => total + transaction.points, 0));
      expect(account.lifetimeEarnedPoints).toBe(accountTransactions.filter((transaction) => transaction.type === 'EARN' || transaction.type === 'ADJUSTMENT_CREDIT').reduce((total, transaction) => total + transaction.points, 0));
      expect(account.lifetimeRedeemedPoints).toBe(accountTransactions.filter((transaction) => transaction.type === 'REDEEM' || transaction.type === 'ADJUSTMENT_DEBIT').reduce((total, transaction) => total + Math.abs(transaction.points), 0));
    }
    const duplicateOrders = await sequelize.query("SELECT loyalty_account_id, reference_id, COUNT(*)::int AS count FROM loyalty_transactions WHERE type = 'EARN' AND reference_type = 'ORDER' GROUP BY loyalty_account_id, reference_id HAVING COUNT(*) > 1", { type: 'SELECT' });
    expect(duplicateOrders).toHaveLength(0);
    const orphanAccounts = await sequelize.query('SELECT a.id FROM loyalty_accounts a LEFT JOIN customers c ON c.id = a.customer_id WHERE c.id IS NULL', { type: 'SELECT' });
    expect(orphanAccounts).toHaveLength(0);
  });

  it('reverses a real Order earning without mutating the original row', async () => {
    const order = await createCompletedOrder();
    const earned = await request(app).post(`/api/v1/loyalty/orders/${order.id}/earn`).set(auth()).send();
    expect(earned.status).toBe(201);
    const original = await LoyaltyTransactionModel.findOne({ where: { loyaltyAccountId: accountId, referenceId: order.id, type: 'EARN' } });
    expect(original).not.toBeNull();
    const before = await LoyaltyAccountModel.findByPk(accountId);
    const reversed = await request(app).post(`/api/v1/loyalty/transactions/${original!.id}/reverse`).set(auth()).send({ reason: '036F runtime reversal' });
    expect(reversed.status).toBe(201);
    const duplicate = await request(app).post(`/api/v1/loyalty/transactions/${original!.id}/reverse`).set(auth()).send({ reason: 'duplicate' });
    expect(duplicate.status).toBe(201);
    const reversalRows = await LoyaltyTransactionModel.findAll({ where: { loyaltyAccountId: accountId, type: 'REVERSAL', referenceId: original!.id } });
    const after = await LoyaltyAccountModel.findByPk(accountId);
    expect(reversalRows).toHaveLength(1);
    expect(reversalRows[0].points).toBe(-original!.points);
    expect(after!.pointsBalance).toBe(before!.pointsBalance - original!.points);
    expect(after!.lifetimeEarnedPoints).toBe(before!.lifetimeEarnedPoints - original!.points);
    expect(original!.points).toBe(1000);
    expect((await AuditLogModel.count({ where: { domain: 'LOYALTY', resourceType: 'LOYALTY_TRANSACTION' } })).valueOf()).toBeGreaterThan(0);
  });
});
