import { Client } from 'pg';
import { Op } from 'sequelize';
import request from 'supertest';
import { createApp } from '../../src/app';
import { AppConfig } from '../../src/config/app.config';
import { createDatabaseManager } from '../../src/infrastructure/database/sequelize';
import { MigrationRunner } from '../../src/infrastructure/database/migration-runner';
import { createTokenService } from '../../src/modules/auth/infrastructure/token-service';
import { SequelizePaymentAllocationRepository } from '../../src/modules/payments/infrastructure/repositories';

type Models = Record<string, any>;

const hasDatabaseConfig = Boolean(process.env.DATABASE_URL || (process.env.DB_HOST && process.env.DB_NAME && process.env.DB_USER));
const describeIfPostgres = hasDatabaseConfig ? describe : describe.skip;

const tenantCode = `p033c_${Date.now().toString(36)}`;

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

function getModels(sequelize: any): Models {
  return sequelize.models as Models;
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

async function seedBaseData(sequelize: any) {
  const models = getModels(sequelize);

  const organization = await models.Organization.create({ name: `Org ${tenantCode}`, code: `org_${tenantCode}`, status: 'ACTIVE' });
  const workspace = await models.Workspace.create({ organizationId: organization.id, name: `Workspace ${tenantCode}`, code: `ws_${tenantCode}`, status: 'ACTIVE' });
  const restaurant = await models.Restaurant.create({ workspaceId: workspace.id, name: `Restaurant ${tenantCode}`, code: `rest_${tenantCode}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
  const outlet = await models.Outlet.create({ restaurantId: restaurant.id, name: `Outlet A ${tenantCode}`, code: `out_${tenantCode}`, addressLine1: '1 Main St', addressLine2: null, city: 'Test City', state: null, country: 'US', postalCode: null, phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
  const outletTwo = await models.Outlet.create({ restaurantId: restaurant.id, name: `Outlet B ${tenantCode}`, code: `out2_${tenantCode}`, addressLine1: '2 Main St', addressLine2: null, city: 'Test City', state: null, country: 'US', postalCode: null, phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
  const restaurantTwo = await models.Restaurant.create({ workspaceId: workspace.id, name: `Restaurant B ${tenantCode}`, code: `rest2_${tenantCode}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
  const outletThree = await models.Outlet.create({ restaurantId: restaurantTwo.id, name: `Outlet C ${tenantCode}`, code: `out3_${tenantCode}`, addressLine1: '3 Main St', addressLine2: null, city: 'Test City', state: null, country: 'US', postalCode: null, phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
  const organizationTwo = await models.Organization.create({ name: `Org B ${tenantCode}`, code: `org2_${tenantCode}`, status: 'ACTIVE' });
  const workspaceTwo = await models.Workspace.create({ organizationId: organizationTwo.id, name: `Workspace B ${tenantCode}`, code: `ws2_${tenantCode}`, status: 'ACTIVE' });
  const restaurantThree = await models.Restaurant.create({ workspaceId: workspaceTwo.id, name: `Restaurant C ${tenantCode}`, code: `rest3_${tenantCode}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
  const outletFour = await models.Outlet.create({ restaurantId: restaurantThree.id, name: `Outlet D ${tenantCode}`, code: `out4_${tenantCode}`, addressLine1: '4 Main St', addressLine2: null, city: 'Test City', state: null, country: 'US', postalCode: null, phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });

  const [paymentRead] = await models.Permission.findOrCreate({ where: { code: 'payments.read.restaurant' }, defaults: { code: 'payments.read.restaurant', name: 'Read payments', description: null, domain: 'payments', action: 'READ', scope: 'RESTAURANT', status: 'ACTIVE' } });
  const [paymentCreate] = await models.Permission.findOrCreate({ where: { code: 'payments.create.restaurant' }, defaults: { code: 'payments.create.restaurant', name: 'Create payments', description: null, domain: 'payments', action: 'CREATE', scope: 'RESTAURANT', status: 'ACTIVE' } });
  const [paymentTransition] = await models.Permission.findOrCreate({ where: { code: 'payments.transition.restaurant' }, defaults: { code: 'payments.transition.restaurant', name: 'Transition payments', description: null, domain: 'payments', action: 'TRANSITION', scope: 'RESTAURANT', status: 'ACTIVE' } });
  const [paymentCapture] = await models.Permission.findOrCreate({ where: { code: 'payments.capture.restaurant' }, defaults: { code: 'payments.capture.restaurant', name: 'Capture payments', description: null, domain: 'payments', action: 'CAPTURE', scope: 'RESTAURANT', status: 'ACTIVE' } });
  const [paymentCancel] = await models.Permission.findOrCreate({ where: { code: 'payments.cancel.restaurant' }, defaults: { code: 'payments.cancel.restaurant', name: 'Cancel payments', description: null, domain: 'payments', action: 'CANCEL', scope: 'RESTAURANT', status: 'ACTIVE' } });
  const [refundRead] = await models.Permission.findOrCreate({ where: { code: 'refunds.read.restaurant' }, defaults: { code: 'refunds.read.restaurant', name: 'Read refunds', description: null, domain: 'refunds', action: 'READ', scope: 'RESTAURANT', status: 'ACTIVE' } });
  const [refundCreate] = await models.Permission.findOrCreate({ where: { code: 'refunds.create.restaurant' }, defaults: { code: 'refunds.create.restaurant', name: 'Create refunds', description: null, domain: 'refunds', action: 'CREATE', scope: 'RESTAURANT', status: 'ACTIVE' } });
  const [refundProcess] = await models.Permission.findOrCreate({ where: { code: 'refunds.process.restaurant' }, defaults: { code: 'refunds.process.restaurant', name: 'Process refunds', description: null, domain: 'refunds', action: 'PROCESS', scope: 'RESTAURANT', status: 'ACTIVE' } });
  const [refundCancel] = await models.Permission.findOrCreate({ where: { code: 'refunds.cancel.restaurant' }, defaults: { code: 'refunds.cancel.restaurant', name: 'Cancel refunds', description: null, domain: 'refunds', action: 'CANCEL', scope: 'RESTAURANT', status: 'ACTIVE' } });

  const paymentRole = await models.Role.create({ organizationId: organization.id, name: 'Outlet Payment Operator', code: `outlet-payment-${tenantCode}`, description: null, status: 'ACTIVE' });
  const workspacePaymentRole = await models.Role.create({ organizationId: organization.id, name: 'Workspace Payment Reader', code: `workspace-payment-${tenantCode}`, description: null, status: 'ACTIVE' });
  const refundReaderRole = await models.Role.create({ organizationId: organization.id, name: 'Refund Reader', code: `refund-reader-${tenantCode}`, description: null, status: 'ACTIVE' });
  const paymentRoleB = await models.Role.create({ organizationId: organization.id, name: 'Outlet Payment Operator B', code: `outlet-payment-b-${tenantCode}`, description: null, status: 'ACTIVE' });
  const tenantPaymentRole = await models.Role.create({ organizationId: organizationTwo.id, name: 'Tenant Payment Reader', code: `tenant-payment-${tenantCode}`, description: null, status: 'ACTIVE' });

  await models.RolePermission.bulkCreate([
    { roleId: paymentRole.id, permissionId: paymentRead.id },
    { roleId: paymentRole.id, permissionId: paymentCreate.id },
    { roleId: paymentRole.id, permissionId: paymentTransition.id },
    { roleId: paymentRole.id, permissionId: paymentCapture.id },
    { roleId: paymentRole.id, permissionId: paymentCancel.id },
    { roleId: paymentRole.id, permissionId: refundRead.id },
    { roleId: paymentRole.id, permissionId: refundCreate.id },
    { roleId: paymentRole.id, permissionId: refundProcess.id },
    { roleId: paymentRole.id, permissionId: refundCancel.id },
    { roleId: refundReaderRole.id, permissionId: refundRead.id },
    { roleId: workspacePaymentRole.id, permissionId: paymentRead.id },
    { roleId: workspacePaymentRole.id, permissionId: refundRead.id },
    { roleId: paymentRoleB.id, permissionId: paymentRead.id },
    { roleId: paymentRoleB.id, permissionId: paymentCreate.id },
    { roleId: paymentRoleB.id, permissionId: paymentTransition.id },
    { roleId: paymentRoleB.id, permissionId: paymentCapture.id },
    { roleId: paymentRoleB.id, permissionId: paymentCancel.id },
    { roleId: tenantPaymentRole.id, permissionId: paymentRead.id },
  ] as any);

  const userA = await models.User.create({ organizationId: organization.id, email: `outlet-a-${tenantCode}@example.com`, firstName: 'Outlet', lastName: 'A', displayName: null, phone: null, status: 'ACTIVE' });
  const userWorkspace = await models.User.create({ organizationId: organization.id, email: `workspace-${tenantCode}@example.com`, firstName: 'Workspace', lastName: 'Reader', displayName: null, phone: null, status: 'ACTIVE' });
  const userRefundReader = await models.User.create({ organizationId: organization.id, email: `refund-reader-${tenantCode}@example.com`, firstName: 'Refund', lastName: 'Reader', displayName: null, phone: null, status: 'ACTIVE' });
  const userB = await models.User.create({ organizationId: organization.id, email: `outlet-b-${tenantCode}@example.com`, firstName: 'Outlet', lastName: 'B', displayName: null, phone: null, status: 'ACTIVE' });
  const userTenant = await models.User.create({ organizationId: organizationTwo.id, email: `tenant-${tenantCode}@example.com`, firstName: 'Tenant', lastName: 'Reader', displayName: null, phone: null, status: 'ACTIVE' });
  const inactiveUser = await models.User.create({ organizationId: organization.id, email: `inactive-${tenantCode}@example.com`, firstName: 'Inactive', lastName: 'User', displayName: null, phone: null, status: 'INACTIVE' });

  await models.UserRoleAssignment.bulkCreate([
    { userId: userA.id, roleId: paymentRole.id, scopeType: 'OUTLET', scopeId: outlet.id },
    { userId: userWorkspace.id, roleId: workspacePaymentRole.id, scopeType: 'WORKSPACE', scopeId: workspace.id },
    { userId: userRefundReader.id, roleId: refundReaderRole.id, scopeType: 'OUTLET', scopeId: outlet.id },
    { userId: userB.id, roleId: paymentRoleB.id, scopeType: 'OUTLET', scopeId: outletThree.id },
    { userId: userTenant.id, roleId: tenantPaymentRole.id, scopeType: 'OUTLET', scopeId: outletFour.id },
    { userId: inactiveUser.id, roleId: paymentRole.id, scopeType: 'OUTLET', scopeId: outlet.id },
  ] as any);

  const sessionA = await models.Session.create({ userId: userA.id, organizationId: organization.id, refreshTokenHash: `refresh-${tenantCode}-a`, status: 'ACTIVE', expiresAt: new Date(Date.now() + 60 * 60 * 1000), createdByIp: null, userAgent: null });
  const sessionWorkspace = await models.Session.create({ userId: userWorkspace.id, organizationId: organization.id, refreshTokenHash: `refresh-${tenantCode}-workspace`, status: 'ACTIVE', expiresAt: new Date(Date.now() + 60 * 60 * 1000), createdByIp: null, userAgent: null });
  const sessionRefundReader = await models.Session.create({ userId: userRefundReader.id, organizationId: organization.id, refreshTokenHash: `refresh-${tenantCode}-refund`, status: 'ACTIVE', expiresAt: new Date(Date.now() + 60 * 60 * 1000), createdByIp: null, userAgent: null });
  const sessionB = await models.Session.create({ userId: userB.id, organizationId: organization.id, refreshTokenHash: `refresh-${tenantCode}-b`, status: 'ACTIVE', expiresAt: new Date(Date.now() + 60 * 60 * 1000), createdByIp: null, userAgent: null });
  const sessionTenant = await models.Session.create({ userId: userTenant.id, organizationId: organizationTwo.id, refreshTokenHash: `refresh-${tenantCode}-tenant`, status: 'ACTIVE', expiresAt: new Date(Date.now() + 60 * 60 * 1000), createdByIp: null, userAgent: null });
  const sessionInactive = await models.Session.create({ userId: inactiveUser.id, organizationId: organization.id, refreshTokenHash: `refresh-${tenantCode}-inactive`, status: 'ACTIVE', expiresAt: new Date(Date.now() + 60 * 60 * 1000), createdByIp: null, userAgent: null });

  return {
    organization,
    workspace,
    restaurant,
    outlet,
    outletTwo,
    restaurantTwo,
    outletThree,
    organizationTwo,
    workspaceTwo,
    restaurantThree,
    outletFour,
    userA,
    userWorkspace,
    userRefundReader,
    userB,
    userTenant,
    inactiveUser,
    paymentRole,
    refundProcessPermission: refundProcess,
    sessionA,
    sessionWorkspace,
    sessionRefundReader,
    sessionB,
    sessionTenant,
    sessionInactive,
  };
}

async function createOrder(sequelize: any, fixture: { organization: any; workspace: any; restaurant: any; outlet: any; userA: any; }, orderNumber: string, outletId?: string) {
  const models = getModels(sequelize);
  return models.Order.create({
    organizationId: fixture.organization.id,
    workspaceId: fixture.workspace.id,
    restaurantId: fixture.restaurant.id,
    outletId: outletId ?? fixture.outlet.id,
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
    createdBy: fixture.userA.id,
    updatedBy: fixture.userA.id,
  });
}

async function queryNames(sequelize: any, sql: string, replacements: Record<string, unknown>): Promise<string[]> {
  const rows = await sequelize.query(sql, { replacements, type: sequelize.QueryTypes.SELECT });
  return rows.map((row: any) => row.name ?? row.indexname ?? row.conname ?? row.constraint_name ?? row.column_name ?? row.table_name);
}

describeIfPostgres('payments PostgreSQL runtime verification', () => {
  jest.setTimeout(600000);

  let databaseName = '';
  let databaseUrl = '';
  let config: AppConfig;
  let databaseManager: ReturnType<typeof createDatabaseManager>;
  let sequelize: any;
  let app: ReturnType<typeof createApp>;
  let tokenService: ReturnType<typeof createTokenService>;
  let fixture: Awaited<ReturnType<typeof seedBaseData>>;
  let requestA = '';
  let requestWorkspace = '';
  let requestRefundReader = '';
  let requestB = '';
  let requestTenant = '';
  let requestInactive = '';

  beforeAll(async () => {
    databaseName = `restaurant_app_p033c_${uniqueSuffix().replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 40)}`;
    databaseUrl = buildDatabaseUrl(databaseName);
    await recreateDatabase(databaseName);

    config = createConfig(databaseUrl);
    databaseManager = createDatabaseManager(config.database);
    sequelize = databaseManager.connect();
    if (!sequelize) {
      throw new Error('PostgreSQL database manager did not connect.');
    }

    await sequelize.authenticate();
    await sequelize.query('CREATE EXTENSION IF NOT EXISTS pgcrypto;');

    const runner = new MigrationRunner(sequelize);
    await runner.up();
    const statusAfterUp = await runner.status();
    expect(statusAfterUp.every((item: { applied: boolean }) => item.applied)).toBe(true);
    await runner.down();
    const statusAfterDown = await runner.status();
    expect(statusAfterDown.every((item: { applied: boolean }) => !item.applied)).toBe(true);
    await runner.up();
    const statusAfterReUp = await runner.status();
    expect(statusAfterReUp.every((item: { applied: boolean }) => item.applied)).toBe(true);

    app = createApp({ config, databaseManager });
    tokenService = createTokenService({
      accessSecret: config.auth.accessSecret,
      issuer: config.auth.issuer,
      audience: config.auth.audience,
      accessTokenExpiresIn: config.auth.accessTokenExpiresIn,
    });
    fixture = await seedBaseData(sequelize);
    requestA = (await tokenService.issueAccessToken({ userId: fixture.userA.id, organizationId: fixture.organization.id, sessionId: fixture.sessionA.id })).token;
    requestWorkspace = (await tokenService.issueAccessToken({ userId: fixture.userWorkspace.id, organizationId: fixture.organization.id, sessionId: fixture.sessionWorkspace.id })).token;
    requestRefundReader = (await tokenService.issueAccessToken({ userId: fixture.userRefundReader.id, organizationId: fixture.organization.id, sessionId: fixture.sessionRefundReader.id })).token;
    requestB = (await tokenService.issueAccessToken({ userId: fixture.userB.id, organizationId: fixture.organization.id, sessionId: fixture.sessionB.id })).token;
    requestTenant = (await tokenService.issueAccessToken({ userId: fixture.userTenant.id, organizationId: fixture.organizationTwo.id, sessionId: fixture.sessionTenant.id })).token;
    requestInactive = (await tokenService.issueAccessToken({ userId: fixture.inactiveUser.id, organizationId: fixture.organization.id, sessionId: fixture.sessionInactive.id })).token;
  });

  afterAll(async () => {
    await databaseManager.close();
    const client = new Client({ connectionString: buildAdminUrl() });
    await client.connect();
    try {
      await client.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
    } finally {
      await client.end();
    }
  });

  it('verifies the live payment schema, constraints, and indexes', async () => {
    const requiredTables = ['payments', 'payment_status_histories', 'payment_allocations', 'refunds', 'payment_number_counters', 'refund_number_counters', 'payment_idempotency_keys'];
    for (const table of requiredTables) {
      const [row] = await sequelize.query('SELECT to_regclass(:table) AS name', { replacements: { table: `public.${table}` }, type: sequelize.QueryTypes.SELECT });
      expect((row as any).name).toBe(table);
    }

    const paymentIndexes = await queryNames(sequelize, 'SELECT indexname AS name FROM pg_indexes WHERE schemaname = current_schema() AND tablename = :table ORDER BY indexname', { table: 'payments' });
    expect(paymentIndexes).toEqual(expect.arrayContaining(['payments_payment_method_idx', 'payments_processed_at_idx', 'payments_restaurant_id_idx', 'payments_status_idx']));

    const paymentConstraints = await queryNames(sequelize, 'SELECT conname AS name FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid WHERE t.relname = :table ORDER BY conname', { table: 'payments' });
    expect(paymentConstraints).toEqual(expect.arrayContaining(['payments_restaurant_payment_number_unique']));

    const paymentForeignKeys = await sequelize.query("SELECT conname AS name, confdeltype FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid WHERE t.relname = :table AND c.contype = 'f' ORDER BY conname", { replacements: { table: 'payments' }, type: sequelize.QueryTypes.SELECT });
    expect((paymentForeignKeys as Array<{ name: string; confdeltype: string }>).every((constraint) => constraint.confdeltype === 'r')).toBe(true);

    const idempotencyForeignKeys = await sequelize.query("SELECT conname AS name, confdeltype FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid WHERE t.relname = :table AND c.contype = 'f' ORDER BY conname", { replacements: { table: 'payment_idempotency_keys' }, type: sequelize.QueryTypes.SELECT });
    expect((idempotencyForeignKeys as Array<{ name: string; confdeltype: string }>).some((constraint) => constraint.confdeltype === 'n')).toBe(true);
  });

  it('persists payment lifecycle, idempotency replay, and rollback atomically', async () => {
    const paymentOrder = await createOrder(sequelize, fixture, `ORDER-${uniqueSuffix()}`);
    const paymentPayload = {
      organizationId: fixture.organization.id,
      workspaceId: fixture.workspace.id,
      restaurantId: fixture.restaurant.id,
      outletId: fixture.outlet.id,
      orderId: paymentOrder.id,
      paymentMethod: 'CARD',
      currency: 'USD',
      amount: '10.10',
      tipAmount: '20.25',
      receivedAmount: '30.35',
      idempotencyKey: `payment-create-${uniqueSuffix()}`,
    } as const;

    const createResponse = await request(app).post('/api/v1/payments').set('Authorization', `Bearer ${requestA}`).set('Idempotency-Key', paymentPayload.idempotencyKey).send(paymentPayload);
    expect(createResponse.status).toBe(201);
    expect(createResponse.body.paymentNumber).toBe('PAY-0001');
    expect(createResponse.body.status).toBe('PENDING');
    expect(createResponse.body.totalAmount).toBe('30.350000');

    const replayResponse = await request(app).post('/api/v1/payments').set('Authorization', `Bearer ${requestA}`).set('Idempotency-Key', paymentPayload.idempotencyKey).send(paymentPayload);
    expect(replayResponse.status).toBe(201);
    expect(replayResponse.body.id).toBe(createResponse.body.id);

    const conflictResponse = await request(app).post('/api/v1/payments').set('Authorization', `Bearer ${requestA}`).set('Idempotency-Key', paymentPayload.idempotencyKey).send({ ...paymentPayload, amount: '99.99' });
    expect(conflictResponse.status).toBe(409);

    const paymentModels = getModels(sequelize);
    const persistedPayment = await paymentModels.Payment.findByPk(createResponse.body.id);
    expect(persistedPayment.amount).toBe('10.100000');
    expect(persistedPayment.tipAmount).toBe('20.250000');
    expect(persistedPayment.totalAmount).toBe('30.350000');
    expect(persistedPayment.status).toBe('PENDING');

    const allocations = await paymentModels.PaymentAllocation.findAll({ where: { paymentId: createResponse.body.id } });
    expect(allocations).toHaveLength(1);
    expect(allocations[0].allocatedAmount).toBe('30.350000');

    const statusHistory = await paymentModels.PaymentStatusHistory.findAll({ where: { paymentId: createResponse.body.id }, order: [['createdAt', 'ASC']] });
    expect(statusHistory).toHaveLength(1);
    expect(statusHistory[0].newStatus).toBe('PENDING');

    const counter = await paymentModels.PaymentNumberCounter.findOne({ where: { restaurantId: fixture.restaurant.id, outletId: fixture.outlet.id } });
    expect(counter.currentNumber).toBe(1);

    const createdAudit = await paymentModels.AuditLog.findAll({ where: { resourceId: createResponse.body.id, action: 'PAYMENT_CREATED' }, order: [['createdAt', 'ASC']] });
    expect(createdAudit).toHaveLength(1);
    expect(createdAudit[0].restaurantId).toBe(fixture.restaurant.id);
    expect(createdAudit[0].outletId).toBe(fixture.outlet.id);

    const authorizeResponse = await request(app).post(`/api/v1/payments/${createResponse.body.id}/transition`).set('Authorization', `Bearer ${requestA}`).set('Idempotency-Key', `payment-authorize-${uniqueSuffix()}`).send({ toStatus: 'AUTHORIZED', reason: 'Approved' });
    expect(authorizeResponse.status).toBe(200);
    expect(authorizeResponse.body.status).toBe('AUTHORIZED');

    const captureResponse = await request(app).post(`/api/v1/payments/${createResponse.body.id}/capture`).set('Authorization', `Bearer ${requestA}`).set('Idempotency-Key', `payment-capture-${uniqueSuffix()}`).send({ reference: 'CAPTURE-001' });
    expect(captureResponse.status).toBe(200);
    expect(captureResponse.body.status).toBe('CAPTURED');

    const reloadedPayment = await paymentModels.Payment.findByPk(createResponse.body.id);
    expect(reloadedPayment.status).toBe('CAPTURED');
    expect(reloadedPayment.processedAt).not.toBeNull();

    const reloadedHistory = await paymentModels.PaymentStatusHistory.findAll({ where: { paymentId: createResponse.body.id }, order: [['createdAt', 'ASC']] });
    expect(reloadedHistory.map((entry: any) => entry.newStatus)).toEqual(['PENDING', 'AUTHORIZED', 'CAPTURED']);

    const paymentAuditActions = await paymentModels.AuditLog.findAll({ where: { resourceId: createResponse.body.id, domain: 'PAYMENT' }, order: [['createdAt', 'ASC']] });
    expect(paymentAuditActions.map((entry: any) => entry.action)).toEqual(['PAYMENT_CREATED', 'PAYMENT_AUTHORIZED', 'PAYMENT_CAPTURED']);

    const missingToken = await request(app).get(`/api/v1/payments/${createResponse.body.id}`);
    expect(missingToken.status).toBe(401);

    const missingCapability = await request(app).post('/api/v1/payments').set('Authorization', `Bearer ${requestRefundReader}`).set('Idempotency-Key', `payment-denied-${uniqueSuffix()}`).send({
      organizationId: fixture.organization.id,
      workspaceId: fixture.workspace.id,
      restaurantId: fixture.restaurant.id,
      outletId: fixture.outlet.id,
      orderId: paymentOrder.id,
      paymentMethod: 'CARD',
      currency: 'USD',
      amount: '10.10',
    });
    expect(missingCapability.status).toBe(403);

    const inactiveUserDenied = await request(app).get(`/api/v1/payments/${createResponse.body.id}`).set('Authorization', `Bearer ${requestInactive}`);
    expect(inactiveUserDenied.status).toBe(403);
    expect(inactiveUserDenied.body.error.code).toBe('ACCOUNT_INACTIVE');

    const workspaceAllowed = await request(app).get(`/api/v1/payments/${createResponse.body.id}`).set('Authorization', `Bearer ${requestWorkspace}`);
    expect(workspaceAllowed.status).toBe(200);

    const tenantDenied = await request(app).get(`/api/v1/payments/${createResponse.body.id}`).set('Authorization', `Bearer ${requestTenant}`);
    expect(tenantDenied.status).toBe(403);

    const failingOrder = await createOrder(sequelize, fixture, `ORDER-${uniqueSuffix()}`);
    const originalCreateMany = SequelizePaymentAllocationRepository.prototype.createMany;
    const allocationSpy = jest.spyOn(SequelizePaymentAllocationRepository.prototype, 'createMany').mockImplementation(async () => {
      throw new Error('forced allocation failure');
    });

    try {
      const rollbackResponse = await request(app).post('/api/v1/payments').set('Authorization', `Bearer ${requestA}`).set('Idempotency-Key', `payment-rollback-${uniqueSuffix()}`).send({
        organizationId: fixture.organization.id,
        workspaceId: fixture.workspace.id,
        restaurantId: fixture.restaurant.id,
        outletId: fixture.outlet.id,
        orderId: failingOrder.id,
        paymentMethod: 'CARD',
        currency: 'USD',
        amount: '12.34',
      });
      expect(rollbackResponse.status).toBeGreaterThanOrEqual(500);
    } finally {
      allocationSpy.mockRestore();
      SequelizePaymentAllocationRepository.prototype.createMany = originalCreateMany;
    }

    const rolledBackPayment = await paymentModels.Payment.findOne({ where: { orderId: failingOrder.id } });
    expect(rolledBackPayment).toBeNull();
    expect(await paymentModels.PaymentStatusHistory.count({ where: { paymentId: failingOrder.id } })).toBe(0);
    expect(await paymentModels.PaymentAllocation.count({ where: { orderId: failingOrder.id } })).toBe(0);
    expect(await paymentModels.PaymentIdempotencyKey.count({ where: { idempotencyKey: { [Op.like]: 'payment-rollback-%' } } })).toBe(0);
    const counterAfterRollback = await paymentModels.PaymentNumberCounter.findOne({ where: { restaurantId: fixture.restaurant.id, outletId: fixture.outlet.id } });
    expect(counterAfterRollback.currentNumber).toBe(1);
  });

  it('persists refund lifecycle and route authorization against live PostgreSQL data', async () => {
    const refundPaymentOrder = await createOrder(sequelize, fixture, `ORDER-${uniqueSuffix()}`);
    const selectedOutletHeaders = {
      'X-Organization-Id': fixture.organization.id,
      'X-Workspace-Id': fixture.workspace.id,
      'X-Restaurant-Id': fixture.restaurant.id,
      'X-Outlet-Id': fixture.outlet.id,
    };
    const paymentResponse = await request(app).post('/api/v1/payments').set('Authorization', `Bearer ${requestA}`).set('Idempotency-Key', `refund-payment-${uniqueSuffix()}`).send({
      organizationId: fixture.organization.id,
      workspaceId: fixture.workspace.id,
      restaurantId: fixture.restaurant.id,
      outletId: fixture.outlet.id,
      orderId: refundPaymentOrder.id,
      paymentMethod: 'CARD',
      currency: 'USD',
      amount: '100.01',
    });
    expect(paymentResponse.status).toBe(201);

    await request(app).post(`/api/v1/payments/${paymentResponse.body.id}/transition`).set('Authorization', `Bearer ${requestA}`).set('Idempotency-Key', `refund-authorize-${uniqueSuffix()}`).send({ toStatus: 'AUTHORIZED' });
    const refundCapture = await request(app).post(`/api/v1/payments/${paymentResponse.body.id}/capture`).set('Authorization', `Bearer ${requestA}`).set('Idempotency-Key', `refund-capture-${uniqueSuffix()}`).send({ reference: 'CAPTURE-REFUND-001' });

    const refundCreatePayload = {
      organizationId: fixture.organization.id,
      workspaceId: fixture.workspace.id,
      restaurantId: fixture.restaurant.id,
      outletId: fixture.outlet.id,
      paymentId: paymentResponse.body.id,
      orderId: refundPaymentOrder.id,
      amount: '20.25',
      reason: 'Damaged item',
      idempotencyKey: `refund-create-${uniqueSuffix()}`,
    } as const;

    const refundCreate = await request(app).post('/api/v1/payments/refunds').set('Authorization', `Bearer ${requestA}`).set('Idempotency-Key', refundCreatePayload.idempotencyKey).send(refundCreatePayload);
    expect(refundCreate.status).toBe(201);
    expect(refundCreate.body.status).toBe('PENDING');

    const paymentList = await request(app)
      .get('/api/v1/payments')
      .query({ page: 1, pageSize: 20, orderId: refundPaymentOrder.id, status: 'CAPTURED' })
      .set('Authorization', `Bearer ${requestWorkspace}`)
      .set(selectedOutletHeaders);
    expect(paymentList.status).toBe(200);
    expect(paymentList.body.data.map((item: { id: string }) => item.id)).toContain(paymentResponse.body.id);
    expect(paymentList.body.pagination).toEqual(expect.objectContaining({ page: 1, pageSize: 20 }));

    const paymentDetail = await request(app)
      .get(`/api/v1/payments/${paymentResponse.body.id}`)
      .set('Authorization', `Bearer ${requestWorkspace}`)
      .set(selectedOutletHeaders);
    expect(paymentDetail.status).toBe(200);
    expect(paymentDetail.body.id).toBe(paymentResponse.body.id);

    const paymentHistory = await request(app)
      .get(`/api/v1/payments/${paymentResponse.body.id}/status-history`)
      .set('Authorization', `Bearer ${requestWorkspace}`)
      .set(selectedOutletHeaders);
    expect(paymentHistory.status).toBe(200);
    expect(paymentHistory.body.map((item: { newStatus: string }) => item.newStatus)).toEqual(['PENDING', 'AUTHORIZED', 'CAPTURED']);

    const refundList = await request(app)
      .get('/api/v1/payments/refunds')
      .query({ page: 1, pageSize: 20, paymentId: paymentResponse.body.id, status: 'PENDING' })
      .set('Authorization', `Bearer ${requestWorkspace}`)
      .set(selectedOutletHeaders);
    expect(refundList.status).toBe(200);
    expect(refundList.body.data.map((item: { id: string }) => item.id)).toContain(refundCreate.body.id);

    const refundDetail = await request(app)
      .get(`/api/v1/payments/refunds/${refundCreate.body.id}`)
      .set('Authorization', `Bearer ${requestWorkspace}`)
      .set(selectedOutletHeaders);
    expect(refundDetail.status).toBe(200);
    expect(refundDetail.body.paymentId).toBe(paymentResponse.body.id);
    expect(refundDetail.body.orderId).toBe(refundPaymentOrder.id);

    const unauthenticatedProcess = await request(app)
      .post(`/api/v1/payments/refunds/${refundCreate.body.id}/process`)
      .send({});
    expect(unauthenticatedProcess.status).toBe(401);

    const readOnlyProcess = await request(app)
      .post(`/api/v1/payments/refunds/${refundCreate.body.id}/process`)
      .set('Authorization', `Bearer ${requestRefundReader}`)
      .send({});
    expect(readOnlyProcess.status).toBe(403);

    const refundProcessGrant = await getModels(sequelize).RolePermission.findOne({
      where: { roleId: fixture.paymentRole.id, permissionId: fixture.refundProcessPermission.id },
    });
    expect(refundProcessGrant).not.toBeNull();
    await refundProcessGrant.destroy();
    try {
      const revokedProcess = await request(app)
        .post(`/api/v1/payments/refunds/${refundCreate.body.id}/process`)
        .set('Authorization', `Bearer ${requestA}`)
        .send({});
      expect(revokedProcess.status).toBe(403);
    } finally {
      await refundProcessGrant.restore();
    }

    const refundReplay = await request(app).post('/api/v1/payments/refunds').set('Authorization', `Bearer ${requestA}`).set('Idempotency-Key', refundCreatePayload.idempotencyKey).send(refundCreatePayload);
    expect(refundReplay.status).toBe(201);
    expect(refundReplay.body.id).toBe(refundCreate.body.id);

    const refundConflict = await request(app).post('/api/v1/payments/refunds').set('Authorization', `Bearer ${requestA}`).set('Idempotency-Key', refundCreatePayload.idempotencyKey).send({ ...refundCreatePayload, amount: '10.10' });
    expect(refundConflict.status).toBe(409);

    const processKey = `refund-process-${uniqueSuffix()}`;
    const refundProcess = await request(app).post(`/api/v1/payments/refunds/${refundCreate.body.id}/process`).set('Authorization', `Bearer ${requestA}`).set('Idempotency-Key', processKey).send({});
    expect(refundProcess.status).toBe(200);
    expect(refundProcess.body.status).toBe('PROCESSED');

    const refundProcessReplay = await request(app).post(`/api/v1/payments/refunds/${refundCreate.body.id}/process`).set('Authorization', `Bearer ${requestA}`).set('Idempotency-Key', processKey).send({});
    expect(refundProcessReplay.status).toBe(200);
    expect(refundProcessReplay.body.id).toBe(refundProcess.body.id);
    const repeatedProcess = await request(app)
      .post(`/api/v1/payments/refunds/${refundCreate.body.id}/process`)
      .set('Authorization', `Bearer ${requestA}`)
      .send({});
    expect(repeatedProcess.status).toBe(400);
    expect(repeatedProcess.body.error.code).toBe('VALIDATION_ERROR');

    const paymentModels = getModels(sequelize);
    const processedRefunds = await paymentModels.Refund.findAll({ where: { paymentId: paymentResponse.body.id, status: 'PROCESSED' }, order: [['createdAt', 'ASC']] });
    expect(processedRefunds).toHaveLength(1);
    expect(processedRefunds[0].amount).toBe('20.250000');

    const partiallyRefundedPayment = await paymentModels.Payment.findByPk(paymentResponse.body.id);
    expect(partiallyRefundedPayment.status).toBe('PARTIALLY_REFUNDED');

    const partialRefundPaymentHistory = await paymentModels.PaymentStatusHistory.findAll({
      where: { paymentId: paymentResponse.body.id },
      order: [['createdAt', 'ASC']],
    });
    expect(partialRefundPaymentHistory.map((entry: { newStatus: string }) => entry.newStatus))
      .toEqual(['PENDING', 'AUTHORIZED', 'CAPTURED', 'PARTIALLY_REFUNDED']);
    expect(partialRefundPaymentHistory[3].reason).toBe(`Refund ${refundCreate.body.refundNumber} processed.`);

    const partialRefundAudit = await paymentModels.AuditLog.findAll({ where: { resourceId: refundCreate.body.id, action: 'REFUND_PROCESSED' }, order: [['createdAt', 'ASC']] });
    expect(partialRefundAudit).toHaveLength(1);

    const finalRefundCreate = await request(app).post('/api/v1/payments/refunds').set('Authorization', `Bearer ${requestA}`).set('Idempotency-Key', `refund-create-final-${uniqueSuffix()}`).send({
      organizationId: fixture.organization.id,
      workspaceId: fixture.workspace.id,
      restaurantId: fixture.restaurant.id,
      outletId: fixture.outlet.id,
      paymentId: paymentResponse.body.id,
      orderId: refundPaymentOrder.id,
      amount: '79.76',
      reason: 'Final refund',
    });
    expect(finalRefundCreate.status).toBe(201);
    await request(app).post(`/api/v1/payments/refunds/${finalRefundCreate.body.id}/process`).set('Authorization', `Bearer ${requestA}`).set('Idempotency-Key', `refund-process-final-${uniqueSuffix()}`).send({});

    const firstRefundPage = await request(app)
      .get('/api/v1/payments/refunds')
      .query({ page: 1, pageSize: 1, paymentId: paymentResponse.body.id, sortBy: 'createdAt', sortOrder: 'desc' })
      .set('Authorization', `Bearer ${requestWorkspace}`)
      .set(selectedOutletHeaders);
    const secondRefundPage = await request(app)
      .get('/api/v1/payments/refunds')
      .query({ page: 2, pageSize: 1, paymentId: paymentResponse.body.id, sortBy: 'createdAt', sortOrder: 'desc' })
      .set('Authorization', `Bearer ${requestWorkspace}`)
      .set(selectedOutletHeaders);
    expect(firstRefundPage.status).toBe(200);
    expect(secondRefundPage.status).toBe(200);
    expect(firstRefundPage.body.data).toHaveLength(1);
    expect(secondRefundPage.body.data).toHaveLength(1);
    expect(firstRefundPage.body.data[0].id).not.toBe(secondRefundPage.body.data[0].id);

    const refundedPayment = await paymentModels.Payment.findByPk(paymentResponse.body.id);
    expect(refundedPayment.status).toBe('REFUNDED');
    const finalPaymentHistory = await paymentModels.PaymentStatusHistory.findAll({
      where: { paymentId: paymentResponse.body.id },
      order: [['createdAt', 'ASC']],
    });
    expect(finalPaymentHistory.map((entry: { newStatus: string }) => entry.newStatus))
      .toEqual(['PENDING', 'AUTHORIZED', 'CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED']);

    const refundAuditActions = await paymentModels.AuditLog.findAll({ where: { resourceId: finalRefundCreate.body.id, domain: 'REFUND' }, order: [['createdAt', 'ASC']] });
    expect(refundAuditActions.map((entry: any) => entry.action)).toEqual(expect.arrayContaining(['REFUND_CREATED', 'REFUND_PROCESSED']));

    const deniedRefundCreate = await request(app).post('/api/v1/payments/refunds').set('Authorization', `Bearer ${requestRefundReader}`).set('Idempotency-Key', `refund-denied-${uniqueSuffix()}`).send({
      organizationId: fixture.organization.id,
      workspaceId: fixture.workspace.id,
      restaurantId: fixture.restaurant.id,
      outletId: fixture.outlet.id,
      paymentId: paymentResponse.body.id,
      orderId: refundPaymentOrder.id,
      amount: '1.00',
      reason: 'No permission',
    });
    expect(deniedRefundCreate.status).toBe(403);

    const crossRestaurantDenied = await request(app).get(`/api/v1/payments/${paymentResponse.body.id}`).set('Authorization', `Bearer ${requestB}`);
    expect(crossRestaurantDenied.status).toBe(403);

    const crossOutletPayment = await createOrder(sequelize, fixture, `ORDER-${uniqueSuffix()}`, fixture.outletTwo.id);
    const outletScopedPayment = await paymentModels.Payment.create({
      organizationId: fixture.organization.id,
      workspaceId: fixture.workspace.id,
      restaurantId: fixture.restaurant.id,
      outletId: fixture.outletTwo.id,
      orderId: crossOutletPayment.id,
      paymentNumber: `PAY-LIVE-${uniqueSuffix()}`,
      status: 'PENDING',
      paymentMethod: 'CARD',
      currency: 'USD',
      amount: '1.00',
      tipAmount: '0.00',
      totalAmount: '1.00',
      receivedAmount: '1.00',
      changeAmount: '0.00',
      reference: null,
      notes: null,
      processedAt: null,
      createdByUserId: fixture.userA.id,
      updatedByUserId: fixture.userA.id,
    });
    await paymentModels.PaymentStatusHistory.create({ paymentId: outletScopedPayment.id, previousStatus: null, newStatus: 'PENDING', changedByUserId: fixture.userA.id, reason: null, requestId: `seed-${tenantCode}` });

    const contextBoundPaymentList = await request(app)
      .get('/api/v1/payments')
      .query({ restaurantId: fixture.restaurantTwo.id, outletId: fixture.outletTwo.id })
      .set('Authorization', `Bearer ${requestWorkspace}`)
      .set(selectedOutletHeaders);
    expect(contextBoundPaymentList.status).toBe(200);
    expect(contextBoundPaymentList.body.data.length).toBeGreaterThan(0);
    expect(contextBoundPaymentList.body.data.every((item: { outletId: string }) => item.outletId === fixture.outlet.id)).toBe(true);

    const selectedContextDeniesOtherOutletPayment = await request(app)
      .get(`/api/v1/payments/${outletScopedPayment.id}`)
      .set('Authorization', `Bearer ${requestWorkspace}`)
      .set(selectedOutletHeaders);
    expect(selectedContextDeniesOtherOutletPayment.status).toBe(403);

    const outletScopedRefund = await paymentModels.Refund.create({
      organizationId: fixture.organization.id,
      workspaceId: fixture.workspace.id,
      restaurantId: fixture.restaurant.id,
      outletId: fixture.outletTwo.id,
      paymentId: outletScopedPayment.id,
      orderId: crossOutletPayment.id,
      refundNumber: `REF-LIVE-${uniqueSuffix()}`,
      status: 'PENDING',
      amount: '0.50',
      reason: 'Context isolation fixture',
      reference: null,
      createdByUserId: fixture.userA.id,
      processedAt: null,
    });
    const contextBoundRefundList = await request(app)
      .get('/api/v1/payments/refunds')
      .query({ restaurantId: fixture.restaurantTwo.id, outletId: fixture.outletTwo.id })
      .set('Authorization', `Bearer ${requestWorkspace}`)
      .set(selectedOutletHeaders);
    expect(contextBoundRefundList.status).toBe(200);
    expect(contextBoundRefundList.body.data.every((item: { outletId: string }) => item.outletId === fixture.outlet.id)).toBe(true);
    const selectedContextDeniesOtherOutletRefund = await request(app)
      .get(`/api/v1/payments/refunds/${outletScopedRefund.id}`)
      .set('Authorization', `Bearer ${requestWorkspace}`)
      .set(selectedOutletHeaders);
    expect(selectedContextDeniesOtherOutletRefund.status).toBe(403);

    const outletScopeDenied = await request(app).get(`/api/v1/payments/${outletScopedPayment.id}`).set('Authorization', `Bearer ${requestA}`);
    expect(outletScopeDenied.status).toBe(403);

    const otherOutletDenied = await request(app).get(`/api/v1/payments/${outletScopedPayment.id}`).set('Authorization', `Bearer ${requestB}`);
    expect(otherOutletDenied.status).toBe(403);
  });

  it('handles concurrent payment numbering without duplicate values', async () => {
    const concurrencyLevel = 10;
    const paymentModels = getModels(sequelize);
    const counterBefore = await paymentModels.PaymentNumberCounter.findOne({ where: { restaurantId: fixture.restaurant.id, outletId: fixture.outlet.id } });
    const startingCounter = counterBefore?.currentNumber ?? 0;
    const orders = await Promise.all(Array.from({ length: concurrencyLevel }, () => createOrder(sequelize, fixture, `ORDER-${uniqueSuffix()}`)));

    const responses = await Promise.all(orders.map((order, index) => request(app).post('/api/v1/payments').set('Authorization', `Bearer ${requestA}`).set('Idempotency-Key', `concurrency-${uniqueSuffix()}-${index}`).send({
      organizationId: fixture.organization.id,
      workspaceId: fixture.workspace.id,
      restaurantId: fixture.restaurant.id,
      outletId: fixture.outlet.id,
      orderId: order.id,
      paymentMethod: 'CARD',
      currency: 'USD',
      amount: '1.00',
    })));

    expect(responses.every((response) => response.status === 201)).toBe(true);
    const paymentIds = responses.map((response) => response.body.id);
    const numbers = responses.map((response) => response.body.paymentNumber);
    expect(new Set(paymentIds).size).toBe(paymentIds.length);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(numbers.every((number) => number.startsWith('PAY-'))).toBe(true);

    const persistedPayments = await paymentModels.Payment.findAll({ where: { id: { [Op.in]: paymentIds } }, order: [['paymentNumber', 'ASC']] });
    expect(persistedPayments).toHaveLength(concurrencyLevel);
    expect(new Set(persistedPayments.map((payment: any) => payment.paymentNumber)).size).toBe(concurrencyLevel);

    const persistedHistory = await paymentModels.PaymentStatusHistory.findAll({ where: { paymentId: { [Op.in]: paymentIds } }, order: [['createdAt', 'ASC']] });
    expect(persistedHistory).toHaveLength(concurrencyLevel);

    const persistedAudits = await paymentModels.AuditLog.findAll({ where: { resourceId: { [Op.in]: paymentIds }, action: 'PAYMENT_CREATED' } });
    expect(persistedAudits).toHaveLength(concurrencyLevel);

    const counterRows = await paymentModels.PaymentNumberCounter.findAll({ where: { restaurantId: fixture.restaurant.id, outletId: fixture.outlet.id } });
    expect(counterRows).toHaveLength(1);
    expect(counterRows[0].currentNumber).toBe(startingCounter + concurrencyLevel);
  });
});