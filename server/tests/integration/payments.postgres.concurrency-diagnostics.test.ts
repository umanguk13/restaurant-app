import { Client } from 'pg';
import { Sequelize } from 'sequelize';
import { createApp } from '../../src/app';
import { AppConfig } from '../../src/config/app.config';
import { createDatabaseManager } from '../../src/infrastructure/database/sequelize';
import { initApplicationModels } from '../../src/infrastructure/database/model-bootstrap';
import { MigrationRunner } from '../../src/infrastructure/database/migration-runner';
import { createPaymentUseCases } from '../../src/modules/payments/application/use-cases';
import { SequelizeAuditLogRepository } from '../../src/modules/audit/infrastructure/repositories';
import { createAuditService } from '../../src/modules/audit/application/audit-service';
import { SequelizeOrderRepository } from '../../src/modules/orders/infrastructure/repositories';
import { SequelizeRestaurantRepository, SequelizeOutletRepository } from '../../src/modules/tenancy/infrastructure/repositories';
import { SequelizeRestaurantSettingsRepository, SequelizeOutletSettingsRepository } from '../../src/modules/restaurant-admin/infrastructure/repositories';
import { SequelizePaymentAllocationRepository, SequelizePaymentIdempotencyRepository, SequelizePaymentNumberCounterRepository, SequelizePaymentRepository, SequelizePaymentStatusHistoryRepository, SequelizeRefundRepository, SequelizeRefundNumberCounterRepository } from '../../src/modules/payments/infrastructure/repositories';

const hasDatabaseConfig = Boolean(process.env.DATABASE_URL || (process.env.DB_HOST && process.env.DB_NAME && process.env.DB_USER));
const describeIfPostgres = hasDatabaseConfig ? describe : describe.skip;
const tenantCode = `p033e_${Date.now().toString(36)}`;

type Models = Record<string, any>;

function createConfig(databaseUrl: string): AppConfig {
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
      passwordSaltRounds: 12,
      accessSecret: 'replace-with-a-long-random-string-at-least-32-chars',
      refreshSecret: 'replace-with-a-long-random-string-at-least-32-chars',
      issuer: 'restaurant-api',
      audience: 'restaurant-web',
      accessTokenExpiresIn: '15m',
      refreshTokenExpiresIn: '30d',
    },
    database: {
      enabled: true,
      url: databaseUrl,
      poolMax: 50,
      idleTimeoutMillis: 1000,
      connectionTimeoutMillis: 5000,
    },
  };
}

function buildDatabaseUrl(databaseName: string): string {
  if (process.env.DATABASE_URL) {
    const url = new URL(process.env.DATABASE_URL);
    url.pathname = `/${databaseName}`;
    return url.toString();
  }

  const host = process.env.DB_HOST ?? 'localhost';
  const port = process.env.DB_PORT ?? '5432';
  const user = encodeURIComponent(process.env.DB_USER ?? 'postgres');
  const password = encodeURIComponent(process.env.DB_PASSWORD ?? 'postgres');
  return `postgres://${user}:${password}@${host}:${port}/${databaseName}`;
}

function buildAdminUrl(): string {
  if (process.env.DATABASE_URL) {
    const url = new URL(process.env.DATABASE_URL);
    url.pathname = '/postgres';
    return url.toString();
  }

  const host = process.env.DB_HOST ?? 'localhost';
  const port = process.env.DB_PORT ?? '5432';
  const user = encodeURIComponent(process.env.DB_USER ?? 'postgres');
  const password = encodeURIComponent(process.env.DB_PASSWORD ?? 'postgres');
  return `postgres://${user}:${password}@${host}:${port}/postgres`;
}

function uniqueSuffix(): string {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

async function recreateDatabase(databaseName: string): Promise<void> {
  const client = new Client({ connectionString: buildAdminUrl() });
  await client.connect();
  try {
    await client.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
    await client.query(`CREATE DATABASE "${databaseName}"`);
  } finally {
    await client.end();
  }
}

function getModels(sequelize: Sequelize): Models {
  return sequelize.models as Models;
}

async function seedBaseData(sequelize: Sequelize) {
  const models = getModels(sequelize);
  const organization = await models.Organization.create({ name: `Org ${tenantCode}`, code: `org_${tenantCode}`, status: 'ACTIVE' });
  const workspace = await models.Workspace.create({ organizationId: organization.id, name: `Workspace ${tenantCode}`, code: `ws_${tenantCode}`, status: 'ACTIVE' });
  const restaurant = await models.Restaurant.create({ workspaceId: workspace.id, name: `Restaurant ${tenantCode}`, code: `rest_${tenantCode}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
  const outlet = await models.Outlet.create({ restaurantId: restaurant.id, name: `Outlet A ${tenantCode}`, code: `out_${tenantCode}`, addressLine1: '1 Main St', addressLine2: null, city: 'Test City', state: null, country: 'US', postalCode: null, phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
  await models.RestaurantSettings.create({ restaurantId: restaurant.id, status: 'ACTIVE', currency: 'USD', timezone: 'UTC', locale: 'en-US', orderNumberConfiguration: { prefix: 'PAY-', startingNumber: 1, resetFrequency: 'NEVER' } });
  await models.OutletSettings.create({ outletId: outlet.id, status: 'ACTIVE', currency: 'USD', timezone: 'UTC', orderNumberConfiguration: { prefix: 'PAY-', startingNumber: 1, resetFrequency: 'NEVER' } });

  const paymentPermission = await models.Permission.findOrCreate({ where: { code: 'payments.create.restaurant' }, defaults: { code: 'payments.create.restaurant', name: 'Create payments', description: null, domain: 'payments', action: 'CREATE', scope: 'RESTAURANT', status: 'ACTIVE' } });
  const paymentReadPermission = await models.Permission.findOrCreate({ where: { code: 'payments.read.restaurant' }, defaults: { code: 'payments.read.restaurant', name: 'Read payments', description: null, domain: 'payments', action: 'READ', scope: 'RESTAURANT', status: 'ACTIVE' } });
  const role = await models.Role.create({ organizationId: organization.id, name: 'Payment Creator', code: `payment-creator-${tenantCode}`, description: null, status: 'ACTIVE' });
  await models.RolePermission.bulkCreate([{ roleId: role.id, permissionId: paymentPermission[0].id }, { roleId: role.id, permissionId: paymentReadPermission[0].id }] as any);
  const user = await models.User.create({ organizationId: organization.id, email: `creator-${tenantCode}@example.com`, firstName: 'Pay', lastName: 'Creator', displayName: null, phone: null, status: 'ACTIVE' });
  await models.UserRoleAssignment.create({ userId: user.id, roleId: role.id, scopeType: 'RESTAURANT', scopeId: restaurant.id } as any);
  const session = await models.Session.create({ userId: user.id, organizationId: organization.id, refreshTokenHash: `refresh-${tenantCode}`, status: 'ACTIVE', expiresAt: new Date(Date.now() + 60 * 60 * 1000), createdByIp: null, userAgent: null });

  return { organization, workspace, restaurant, outlet, user, session };
}

async function createOrder(sequelize: Sequelize, fixture: { organization: any; workspace: any; restaurant: any; outlet: any; user: any; }, orderNumber: string) {
  const models = getModels(sequelize);
  return models.Order.create({
    organizationId: fixture.organization.id,
    workspaceId: fixture.workspace.id,
    restaurantId: fixture.restaurant.id,
    outletId: fixture.outlet.id,
    orderNumber,
    orderType: 'DINE_IN',
    status: 'PLACED',
    customerId: null,
    tableId: null,
    orderingSessionId: null,
    source: 'POS',
    currency: 'USD',
    subtotal: '0.00',
    discountTotal: '0.00',
    taxTotal: '0.00',
    serviceChargeTotal: '0.00',
    roundingAdjustment: '0.00',
    grandTotal: '0.00',
    notes: null,
    placedAt: new Date(),
    confirmedAt: null,
    completedAt: null,
    cancelledAt: null,
    cancelReason: null,
    createdBy: fixture.user.id,
    updatedBy: fixture.user.id,
  });
}

async function buildUseCases(databaseManager: ReturnType<typeof createDatabaseManager>, config: AppConfig) {
  const sequelize = databaseManager.connect();
  if (!sequelize) throw new Error('Database not connected');
  return createPaymentUseCases({
    sequelize,
    orders: new SequelizeOrderRepository(),
    payments: new SequelizePaymentRepository(),
    paymentStatusHistory: new SequelizePaymentStatusHistoryRepository(),
    paymentAllocations: new SequelizePaymentAllocationRepository(),
    refunds: new SequelizeRefundRepository(),
    paymentCounters: new SequelizePaymentNumberCounterRepository(),
    refundCounters: new SequelizeRefundNumberCounterRepository(),
    idempotency: new SequelizePaymentIdempotencyRepository(),
    scopeLookup: { findRestaurantById: (id, transaction) => new SequelizeRestaurantRepository().findById(id, transaction), findOutletById: (id, transaction) => new SequelizeOutletRepository().findById(id, transaction) },
    settings: { findRestaurantSettings: (id, transaction) => new SequelizeRestaurantSettingsRepository().findByRestaurantId(id, transaction), findOutletSettings: (id, transaction) => new SequelizeOutletSettingsRepository().findByOutletId(id, transaction) },
    audit: createAuditService(new SequelizeAuditLogRepository()),
  });
}

async function setup(databaseName: string) {
  const databaseUrl = buildDatabaseUrl(databaseName);
  await recreateDatabase(databaseName);
  const config = createConfig(databaseUrl);
  const databaseManager = createDatabaseManager(config.database);
  const sequelize = databaseManager.connect();
  if (!sequelize) throw new Error('Unable to connect');
  initApplicationModels(sequelize);
  await sequelize.authenticate();
  await sequelize.query('CREATE EXTENSION IF NOT EXISTS pgcrypto;');
  const runner = new MigrationRunner(sequelize);
  await runner.up();
  const fixture = await seedBaseData(sequelize);
  const useCases = await buildUseCases(databaseManager, config);
  return { databaseManager, sequelize, fixture, useCases, config };
}

async function teardown(databaseManager: ReturnType<typeof createDatabaseManager>, databaseName: string) {
  await databaseManager.close();
  const client = new Client({ connectionString: buildAdminUrl() });
  await client.connect();
  try {
    await client.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
  } finally {
    await client.end();
  }
}

describeIfPostgres('payments PostgreSQL application concurrency diagnostics', () => {
  jest.setTimeout(600000);

  const dbName = `restaurant_app_p033e_${uniqueSuffix().replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 40)}`;
  let databaseManager: ReturnType<typeof createDatabaseManager>;
  let sequelize: Sequelize;
  let fixture: Awaited<ReturnType<typeof seedBaseData>>;
  let useCases: Awaited<ReturnType<typeof createPaymentUseCases>>;

  beforeAll(async () => {
    const setupResult = await setup(dbName);
    databaseManager = setupResult.databaseManager;
    sequelize = setupResult.sequelize;
    fixture = setupResult.fixture;
    useCases = setupResult.useCases;
  });

  afterAll(async () => {
    if (databaseManager) {
      await teardown(databaseManager, dbName);
    }
  });

  async function runLevel(level: number) {
    const orders = await Promise.all(Array.from({ length: level }, (_, index) => createOrder(sequelize, fixture, `ORDER-${tenantCode}-${level}-${index}`)));
    const startedAt = Date.now();
    const responses = await Promise.allSettled(orders.map((order, index) => useCases.createPayment({
      organizationId: fixture.organization.id,
      workspaceId: fixture.workspace.id,
      restaurantId: fixture.restaurant.id,
      outletId: fixture.outlet.id,
      orderId: order.id,
      paymentMethod: 'CARD',
      currency: 'USD',
      amount: '1.00',
      idempotencyKey: `diag-${level}-${index}-${uniqueSuffix()}`,
    }, { organizationId: fixture.organization.id, authenticatedUserId: fixture.user.id, sessionId: fixture.session.id, requestId: `diag-${level}-${index}` })));
    const elapsedMs = Date.now() - startedAt;
    const fulfilled = responses.filter((entry): entry is PromiseFulfilledResult<any> => entry.status === 'fulfilled').map((entry) => entry.value);
    const rejected = responses.filter((entry): entry is PromiseRejectedResult => entry.status === 'rejected').map((entry) => String(entry.reason?.message ?? entry.reason));
    const paymentModels = getModels(sequelize);
    const paymentIds = fulfilled.map((payment) => payment.id);
    const numbers = fulfilled.map((payment) => payment.paymentNumber);
    const counterRows = await paymentModels.PaymentNumberCounter.findAll({ where: { restaurantId: fixture.restaurant.id, outletId: fixture.outlet.id } });
    return { level, elapsedMs, fulfilled, rejected, paymentIds, numbers, counterRows };
  }

  it('captures the concurrency threshold', async () => {
    const levels = [2, 4, 6, 10];
    const expectedCounterValue = levels.reduce((sum, level) => sum + level, 0);
    const results: Array<Awaited<ReturnType<typeof runLevel>>> = [];
    for (const level of levels) {
      // eslint-disable-next-line no-await-in-loop
      const result = await runLevel(level);
      results.push(result);
      // eslint-disable-next-line no-console
      console.log(JSON.stringify({
        level: result.level,
        elapsedMs: result.elapsedMs,
        completed: result.fulfilled.length,
        failed: result.rejected.length,
        rejected: result.rejected,
        numbers: result.numbers,
        paymentIds: result.paymentIds,
        counterRows: result.counterRows.map((row: any) => ({ currentNumber: row.currentNumber, restaurantId: row.restaurantId, outletId: row.outletId, periodKey: row.periodKey })),
      }));
    }

    expect(results[0].fulfilled).toHaveLength(2);
    expect(results[1].fulfilled).toHaveLength(4);
    expect(results[2].fulfilled).toHaveLength(6);
    expect(results[3].fulfilled).toHaveLength(10);
    expect(new Set(results[3].numbers).size).toBe(10);
    expect(results[3].counterRows).toHaveLength(1);
    expect(results[3].counterRows[0].currentNumber).toBe(expectedCounterValue);
  });
});
