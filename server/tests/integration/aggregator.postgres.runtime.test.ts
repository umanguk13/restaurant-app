import request from 'supertest';
import { randomUUID } from 'crypto';
import { createApp } from '../../src/app';
import { AppConfig } from '../../src/config/app.config';
import { createDatabaseManager, DatabaseManager } from '../../src/infrastructure/database/sequelize';
import { OrganizationModel, WorkspaceModel, RestaurantModel, OutletModel } from '../../src/modules/tenancy/infrastructure/models';
import { UserModel, RoleModel, PermissionModel, UserRoleAssignmentModel, RolePermissionModel } from '../../src/modules/access/infrastructure/models';
import { SessionModel } from '../../src/modules/auth/infrastructure/models';
import { createTokenService } from '../../src/modules/auth/infrastructure/token-service';
import { AggregatorOrderIngress, AggregatorProviderAdapter } from '../../src/modules/integration/domain/aggregators';
import { QueryTypes } from 'sequelize';
import { MenuCategoryModel, MenuItemModel, MenuItemPriceModel, MenuModel } from '../../src/modules/catalog/infrastructure/models';
import { OrderIdempotencyKeyModel, OrderItemModel, OrderModel, OrderStatusHistoryModel } from '../../src/modules/orders/infrastructure/models';
import { OutletSettingsModel, RestaurantSettingsModel } from '../../src/modules/restaurant-admin/infrastructure/models';
import { AggregatorRetryWorker } from '../../src/modules/integration/application/aggregator-retry-worker';
import { AggregatorWebhookService } from '../../src/modules/integration/application/aggregator-webhooks';
import { SequelizeAggregatorRepository } from '../../src/modules/integration/infrastructure/aggregator-repository';
import { down as aggregatorClaimFencingDown, up as aggregatorClaimFencingUp } from '../../src/modules/integration/infrastructure/migrations/036-fence-aggregator-event-claims';
import { createAggregatorOrderIngress } from '../../src/modules/orders/presentation/controllers';
import { KitchenModel, KitchenStationModel, KotItemModel, KotModel } from '../../src/modules/kitchen/infrastructure/models';
import { aggregatorRuntimeTarget, verifyAggregatorRuntimeIdentity } from '../helpers/aggregator-runtime-target';
import { catalogTableNames, quoteCatalogIdentifier } from '../helpers/aggregator-runtime-snapshot';

const runtimeEnabled = process.env.AGGREGATOR_RUNTIME === '1';
if (runtimeEnabled || process.env.AGGREGATOR_CONTAINER_RUNTIME) {
  aggregatorRuntimeTarget(process.env);
}

const runtime = runtimeEnabled ? describe : describe.skip;

runtime('delivery aggregator PostgreSQL HTTP foundation', () => {
  jest.setTimeout(90000);
  const ids = {
    organizationId: randomUUID(), workspaceId: randomUUID(), restaurantId: randomUUID(), outletId: randomUUID(),
    userId: randomUUID(), roleId: randomUUID(), sessionId: randomUUID(), limitedUserId: randomUUID(),
    limitedRoleId: randomUUID(), limitedSessionId: randomUUID(), foreignOrganizationId: randomUUID(),
    foreignWorkspaceId: randomUUID(), foreignRestaurantId: randomUUID(), foreignOutletId: randomUUID(),
  };
  const auth = { accessSecret: 'aggregator-runtime-access-secret-070-strong-2026', refreshSecret: 'aggregator-runtime-refresh-secret-070-strong-2026', issuer: 'restaurant-api', audience: 'restaurant-web', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' };
  const dbConfig = {
    enabled: true, host: process.env.DB_HOST ?? 'localhost', port: Number(process.env.DB_PORT ?? 5432),
    name: process.env.DB_NAME ?? '', user: process.env.DB_USER ?? 'postgres',
    password: process.env.DB_PASSWORD ?? '', poolMin: 0, poolMax: 10, idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000, ssl: process.env.DB_SSL === 'true', sslRejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
  };
  const appConfig: AppConfig = {
    serviceName: 'restaurant-api', serviceVersion: '1.0.0', environment: 'test', host: '127.0.0.1', port: 3000,
    apiPrefix: '/api', apiVersion: 'v1', corsOrigin: [], corsCredentials: true, jsonBodyLimit: '1mb',
    swaggerEnabled: false, logLevel: 'silent', database: dbConfig, auth: { passwordSaltRounds: 10, ...auth },
  };
  let manager: DatabaseManager;
  let app: ReturnType<typeof createApp>;
  let accessToken: string;
  let limitedToken: string;
  let orderCreateCount = 0;
  let failNextOrder = false;
  let lastClassifiedError = '';
  const externalOrderId = randomUUID();
  const staleWorkerOrderId = '08800000-0000-4000-8000-000000000001';
  const claimFixtures = new Map<string, string>();
  const accountReference = `runtime-${ids.userId.slice(0, 8)}`;
  const menuItemId = randomUUID();
  const externalBody = (eventId: string, quantity = 1) => ({
    externalEventId: eventId,
    eventType: 'MOCK_ORDER_CREATED',
    order: { orderType: 'DELIVERY' as const, items: [{ menuItemId, quantity }] },
  });
  const adapter: AggregatorProviderAdapter = {
    provider: 'ZOMATO',
    capabilities: { inboundOrders: true, orderStatusUpdates: false, menuSynchronization: false, availabilitySynchronization: false },
    verifyWebhook: async ({ headers, rawBody }) => headers['x-mock-signature'] === `test:${rawBody.toString('hex').slice(0, 12)}`,
    normalizeEvent: async ({ body }) => body as ReturnType<typeof externalBody>,
    classifyError: (error) => {
      lastClassifiedError = error instanceof Error ? error.message : 'unknown';
      return { errorClass: 'TRANSIENT', errorCode: 'MOCK_TRANSIENT', retryable: true };
    },
  };
  const ingress: AggregatorOrderIngress = {
    createOrder: async (input) => {
      orderCreateCount += 1;
      if (failNextOrder) {
        failNextOrder = false;
        throw new Error('synthetic transient failure; message is not persisted');
      }
      return { id: externalOrderId };
    },
  };
  const contextHeaders = (token = accessToken, outlet = true) => ({
    Authorization: `Bearer ${token}`,
    'x-organization-id': ids.organizationId,
    'x-workspace-id': ids.workspaceId,
    'x-restaurant-id': ids.restaurantId,
    ...(outlet ? { 'x-outlet-id': ids.outletId } : {}),
  });
  const webhook = (body: ReturnType<typeof externalBody>, signatureValid = true) => {
    const bytes = Buffer.from(JSON.stringify(body));
    return request(app)
      .post(`/api/v1/integration/aggregators/webhooks/ZOMATO/${accountReference}`)
      .set('x-mock-signature', signatureValid ? `test:${bytes.toString('hex').slice(0, 12)}` : 'invalid')
      .set('content-type', 'application/json')
      .send(bytes.toString('utf8'));
  };
  const aggregatorRepository = () => new SequelizeAggregatorRepository(manager.getSequelize()!);
  const receiveClaimEvent = async (externalEventId: string) => {
    const repository = aggregatorRepository();
    const mapping = await repository.findMapping('ZOMATO', accountReference);
    if (!mapping) throw new Error('Prompt 081 claim-fencing test mapping is missing.');
    const received = await repository.receiveEvent({
      mapping,
      externalEventId,
      eventType: 'MOCK_ORDER_CREATED',
      payloadSha256: 'a'.repeat(64),
      normalizedOrder: { orderType: 'DELIVERY', items: [{ menuItemId, quantity: 1 }] },
    });
    claimFixtures.set(received.event.id, mapping.restaurantId);
    return { repository, mapping, event: received.event };
  };
  const eventRowsWithoutClaimIdentity = async () => {
    const rows = await manager.getSequelize()!.query<{ rows: unknown }>(
      `SELECT COALESCE(jsonb_agg(to_jsonb(event_row) - 'claim_id' ORDER BY id), '[]'::jsonb) AS rows
       FROM aggregator_external_events AS event_row`,
      { type: QueryTypes.SELECT },
    );
    return rows[0].rows;
  };
  const eventTableSchema = async () => manager.getSequelize()!.query<{
    column_name: string;
    data_type: string;
    is_nullable: string;
  }>(
    `SELECT column_name, data_type, is_nullable FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name = 'aggregator_external_events'
     ORDER BY ordinal_position`,
    { type: QueryTypes.SELECT },
  );
  const migrationLedger = async () => manager.getSequelize()!.query<{ name: string; appliedAt: Date }>(
    'SELECT name, "appliedAt" FROM schema_migrations ORDER BY name',
    { type: QueryTypes.SELECT },
  );
  const unrelatedSchema = async () => {
    const sequelize = manager.getSequelize()!;
    return {
      columns: await sequelize.query(
        `SELECT table_name, column_name, data_type, is_nullable, column_default
         FROM information_schema.columns WHERE table_schema = 'public'
         AND NOT (table_name = 'aggregator_external_events' AND column_name = 'claim_id')
         ORDER BY table_name, ordinal_position`, { type: QueryTypes.SELECT },
      ),
      indexes: await sequelize.query(
        `SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname = 'public'
         ORDER BY tablename, indexname`, { type: QueryTypes.SELECT },
      ),
      constraints: await sequelize.query(
        `SELECT conrelid::regclass::text AS table_name, conname, pg_get_constraintdef(oid) AS definition
         FROM pg_constraint WHERE connamespace = 'public'::regnamespace ORDER BY conrelid::regclass::text, conname`,
        { type: QueryTypes.SELECT },
      ),
    };
  };
  const unrelatedData = async () => {
    const sequelize = manager.getSequelize()!;
    const tables = await sequelize.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'
       AND table_type = 'BASE TABLE' AND table_name <> 'aggregator_external_events' ORDER BY table_name`,
      { type: QueryTypes.SELECT },
    );
    const snapshot: Record<string, unknown> = {};
    for (const tableName of catalogTableNames(tables)) {
      const table = quoteCatalogIdentifier(tableName);
      const [data] = await sequelize.query<{ rows: unknown }>(
        `SELECT COALESCE(jsonb_agg(row_data ORDER BY row_data::text), '[]'::jsonb) AS rows
         FROM (SELECT to_jsonb(t) AS row_data FROM ${table} AS t) AS snapshot`,
        { type: QueryTypes.SELECT },
      );
      if (!data || !Array.isArray(data.rows)) throw new Error(`Invalid data snapshot for catalog table ${table}.`);
      snapshot[tableName] = data.rows;
    }
    return snapshot;
  };

  afterEach(async () => {
    for (const [eventId, restaurantId] of claimFixtures) {
      await manager.getSequelize()!.query(
        'DELETE FROM aggregator_external_events WHERE id = :eventId AND restaurant_id = :restaurantId',
        { replacements: { eventId, restaurantId } },
      );
      claimFixtures.delete(eventId);
    }
  });

  beforeAll(async () => {
    manager = createDatabaseManager(dbConfig);
    await manager.authenticate();
    await verifyAggregatorRuntimeIdentity(manager.getSequelize()!, process.env);
    const migration = await manager.getSequelize()!.query<{ applied: boolean; claim_id_nullable: string | null; claim_id_type: string | null }>(
      `SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE name = '036-fence-aggregator-event-claims') AS applied,
         (SELECT is_nullable FROM information_schema.columns
          WHERE table_schema = current_schema() AND table_name = 'aggregator_external_events' AND column_name = 'claim_id') AS claim_id_nullable,
         (SELECT data_type FROM information_schema.columns
          WHERE table_schema = current_schema() AND table_name = 'aggregator_external_events' AND column_name = 'claim_id') AS claim_id_type`,
      { type: QueryTypes.SELECT },
    );
    if (migration[0]?.applied !== true || migration[0]?.claim_id_nullable !== 'YES' || migration[0]?.claim_id_type !== 'uuid') {
      throw new Error('Prompt 081 runtime requires migration 036 and a nullable UUID claim_id column.');
    }
    app = createApp({
      config: appConfig,
      databaseManager: manager,
      aggregatorRuntime: { adapters: [adapter], orderIngress: ingress },
    });

    await OrganizationModel.create({ id: ids.organizationId, name: 'Aggregator Runtime Org', code: `AGG-O-${ids.userId.slice(0, 8)}`, status: 'ACTIVE' });
    await WorkspaceModel.create({ id: ids.workspaceId, organizationId: ids.organizationId, name: 'Aggregator Runtime Workspace', code: `AGG-W-${ids.userId.slice(0, 8)}`, status: 'ACTIVE' });
    await RestaurantModel.create({ id: ids.restaurantId, workspaceId: ids.workspaceId, name: 'Aggregator Runtime Restaurant', code: `AGG-R-${ids.userId.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
    await OutletModel.create({ id: ids.outletId, restaurantId: ids.restaurantId, name: 'Aggregator Runtime Outlet', code: `AGG-OUT-${ids.userId.slice(0, 8)}`, addressLine1: '1 Test Way', addressLine2: null, city: 'Test', state: null, country: 'US', postalCode: '00000', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
    await OrganizationModel.create({ id: ids.foreignOrganizationId, name: 'Foreign Runtime Org', code: `AGG-FO-${ids.userId.slice(0, 8)}`, status: 'ACTIVE' });
    await WorkspaceModel.create({ id: ids.foreignWorkspaceId, organizationId: ids.foreignOrganizationId, name: 'Foreign Runtime Workspace', code: `AGG-FW-${ids.userId.slice(0, 8)}`, status: 'ACTIVE' });
    await RestaurantModel.create({ id: ids.foreignRestaurantId, workspaceId: ids.foreignWorkspaceId, name: 'Foreign Runtime Restaurant', code: `AGG-FR-${ids.userId.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
    await OutletModel.create({ id: ids.foreignOutletId, restaurantId: ids.foreignRestaurantId, name: 'Foreign Runtime Outlet', code: `AGG-FOUT-${ids.userId.slice(0, 8)}`, addressLine1: '2 Test Way', addressLine2: null, city: 'Test', state: null, country: 'US', postalCode: '00000', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
    await UserModel.create({ id: ids.userId, organizationId: ids.organizationId, email: `aggregator-${ids.userId.slice(0, 8)}@example.com`, firstName: 'Aggregator', lastName: 'Operator', displayName: null, phone: null, passwordHash: null, status: 'ACTIVE' });
    await UserModel.create({ id: ids.limitedUserId, organizationId: ids.organizationId, email: `limited-${ids.limitedUserId.slice(0, 8)}@example.com`, firstName: 'Limited', lastName: 'Operator', displayName: null, phone: null, passwordHash: null, status: 'ACTIVE' });

    const permissions = await Promise.all([
      PermissionModel.findOne({ where: { domain: 'aggregator-integrations', action: 'READ', scope: 'RESTAURANT', status: 'ACTIVE' } }),
      PermissionModel.findOne({ where: { domain: 'aggregator-integrations', action: 'CREATE', scope: 'RESTAURANT', status: 'ACTIVE' } }),
      PermissionModel.findOne({ where: { domain: 'aggregator-integrations', action: 'UPDATE', scope: 'RESTAURANT', status: 'ACTIVE' } }),
      PermissionModel.findOne({ where: { domain: 'aggregator-events', action: 'READ', scope: 'RESTAURANT', status: 'ACTIVE' } }),
      PermissionModel.findOne({ where: { domain: 'aggregator-events', action: 'UPDATE', scope: 'RESTAURANT', status: 'ACTIVE' } }),
      PermissionModel.findOne({ where: { domain: 'orders', action: 'READ', scope: 'OUTLET', status: 'ACTIVE' } }),
      PermissionModel.findOne({ where: { domain: 'orders', action: 'PLACE', scope: 'OUTLET', status: 'ACTIVE' } }),
      PermissionModel.findOne({ where: { domain: 'orders', action: 'CONFIRM', scope: 'OUTLET', status: 'ACTIVE' } }),
      PermissionModel.findOne({ where: { domain: 'kot', action: 'CREATE', scope: 'OUTLET', status: 'ACTIVE' } }),
    ]);
    expect(permissions.every(Boolean)).toBe(true);
    await RoleModel.create({ id: ids.roleId, organizationId: ids.organizationId, name: 'Aggregator Admin', code: `AGG-ADMIN-${ids.userId.slice(0, 8)}`, description: null, status: 'ACTIVE' });
    await UserRoleAssignmentModel.create({ userId: ids.userId, roleId: ids.roleId, scopeType: 'RESTAURANT', scopeId: ids.restaurantId });
    await RolePermissionModel.bulkCreate(permissions.map((permission) => ({ roleId: ids.roleId, permissionId: permission!.id })));
    await RoleModel.create({ id: ids.limitedRoleId, organizationId: ids.organizationId, name: 'Aggregator Restricted', code: `AGG-LIMITED-${ids.limitedUserId.slice(0, 8)}`, description: null, status: 'ACTIVE' });
    await UserRoleAssignmentModel.create({ userId: ids.limitedUserId, roleId: ids.limitedRoleId, scopeType: 'RESTAURANT', scopeId: ids.restaurantId });
    await SessionModel.create({ id: ids.sessionId, userId: ids.userId, organizationId: ids.organizationId, refreshTokenHash: `agg-refresh-${ids.sessionId}`, status: 'ACTIVE', expiresAt: new Date(Date.now() + 10 * 60_000) });
    await SessionModel.create({ id: ids.limitedSessionId, userId: ids.limitedUserId, organizationId: ids.organizationId, refreshTokenHash: `agg-refresh-${ids.limitedSessionId}`, status: 'ACTIVE', expiresAt: new Date(Date.now() + 10 * 60_000) });
    accessToken = (await createTokenService(auth).issueAccessToken({ userId: ids.userId, organizationId: ids.organizationId, sessionId: ids.sessionId })).token;
    limitedToken = (await createTokenService(auth).issueAccessToken({ userId: ids.limitedUserId, organizationId: ids.organizationId, sessionId: ids.limitedSessionId })).token;
  });

  afterAll(async () => { await manager?.close(); });

  it('persists disabled mappings, rejects credential input, and validates outlet ownership', async () => {
    const credentialAttempt = await request(app).post('/api/v1/integration/aggregators').set(contextHeaders()).send({
      provider: 'ZOMATO', externalAccountReference: accountReference, outletId: ids.outletId,
      credentialReference: 'synthetic-secret-value-must-not-be-accepted', connectionMode: 'SANDBOX',
    });
    expect(credentialAttempt.status).toBe(400);
    const created = await request(app).post('/api/v1/integration/aggregators').set(contextHeaders()).send({
      provider: 'ZOMATO', externalAccountReference: accountReference, outletId: ids.outletId, connectionMode: 'SANDBOX',
    });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ provider: 'ZOMATO', enabled: false, credentialConfigured: false, outletId: ids.outletId });
    expect(JSON.stringify(created.body)).not.toContain('credentialReference');
    const foreignOutlet = await request(app).post('/api/v1/integration/aggregators').set(contextHeaders()).send({
      provider: 'ZOMATO', externalAccountReference: `${accountReference}-foreign`, outletId: ids.foreignOutletId,
      connectionMode: 'SANDBOX',
    });
    expect(foreignOutlet.status).toBe(403);
    const listed = await request(app).get('/api/v1/integration/aggregators').set(contextHeaders());
    expect(listed.status).toBe(200);
    expect(JSON.stringify(listed.body)).not.toContain('credentialReference');
    expect(listed.body.data).toHaveLength(1);
  });

  it('fails closed when no verified provider runtime is registered', async () => {
    const appWithoutAdapters = createApp({ config: appConfig, databaseManager: manager });
    const bytes = Buffer.from(JSON.stringify(externalBody('no-adapter-event')));
    const response = await request(appWithoutAdapters)
      .post(`/api/v1/integration/aggregators/webhooks/ZOMATO/${accountReference}`)
      .set('content-type', 'application/json')
      .send(bytes.toString('utf8'));
    expect(response.status).toBe(503);
  });

  it('rejects unverified callbacks and persists a verified event once across duplicate delivery', async () => {
    const mapping = await request(app).get('/api/v1/integration/aggregators').set(contextHeaders());
    const mappingId = mapping.body.data[0].id as string;
    const enabled = await request(app).patch(`/api/v1/integration/aggregators/${mappingId}`).set(contextHeaders()).send({ enabled: true });
    expect(enabled.status).toBe(409);
    await manager.getSequelize()!.query(
      'UPDATE aggregator_integrations SET enabled = TRUE WHERE id = :mappingId AND restaurant_id = :restaurantId',
      { replacements: { mappingId, restaurantId: ids.restaurantId } },
    );

    const invalid = await webhook(externalBody('unverified-event'), false);
    expect(invalid.status).toBe(401);
    const before = await manager.getSequelize()!.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM aggregator_external_events WHERE restaurant_id = :restaurantId', { replacements: { restaurantId: ids.restaurantId }, type: QueryTypes.SELECT });
    expect(before[0].count).toBe('0');

    const body = externalBody('verified-event-001');
    const accepted = await webhook(body);
    expect(accepted.status).toBe(202);
    if (accepted.body.data.status !== 'SUCCEEDED') throw new Error(lastClassifiedError);
    expect(accepted.body.data.status).toBe('SUCCEEDED');
    const duplicate = await webhook(body);
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.data.orderId).toBe(externalOrderId);
    expect(orderCreateCount).toBe(1);
    const persisted = await manager.getSequelize()!.query<{ status: string; attempt_count: number; normalized_order: unknown; order_id: string }>(
      'SELECT status, attempt_count, normalized_order, order_id FROM aggregator_external_events WHERE restaurant_id = :restaurantId AND external_event_id = :externalEventId',
      { replacements: { restaurantId: ids.restaurantId, externalEventId: 'verified-event-001' }, type: QueryTypes.SELECT },
    );
    expect(persisted[0]).toMatchObject({ status: 'SUCCEEDED', attempt_count: 1, normalized_order: null, order_id: externalOrderId });
  });

  it('rolls migration 036 down and up without changing other schema, ledger, or event data', async () => {
    const { repository, mapping, event } = await receiveClaimEvent(`claim-migration-${randomUUID()}`);
    const sequelize = manager.getSequelize()!;
    const schemaBefore = await eventTableSchema();
    const ledgerBefore = await migrationLedger();
    const rowsBefore = await eventRowsWithoutClaimIdentity();
    const unrelatedSchemaBefore = await unrelatedSchema();
    const unrelatedDataBefore = await unrelatedData();
    const activeClaims = await sequelize.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM aggregator_external_events
       WHERE status = 'PROCESSING' AND claim_id IS NOT NULL`,
      { type: QueryTypes.SELECT },
    );
    expect(ledgerBefore.some((entry) => entry.name === '036-fence-aggregator-event-claims')).toBe(true);
    expect(activeClaims[0].count).toBe('0');
    expect(schemaBefore.some((column) => column.column_name === 'claim_id' && column.data_type === 'uuid' && column.is_nullable === 'YES')).toBe(true);

    try {
      await aggregatorClaimFencingDown(sequelize.getQueryInterface());
      const schemaAfterDown = await eventTableSchema();
      expect(schemaAfterDown).toEqual(schemaBefore.filter((column) => column.column_name !== 'claim_id'));
      expect(await eventRowsWithoutClaimIdentity()).toEqual(rowsBefore);
      expect(await migrationLedger()).toEqual(ledgerBefore);
      expect(await unrelatedSchema()).toEqual(unrelatedSchemaBefore);
      expect(await unrelatedData()).toEqual(unrelatedDataBefore);
    } finally {
      const currentSchema = await eventTableSchema();
      if (!currentSchema.some((column) => column.column_name === 'claim_id')) {
        await aggregatorClaimFencingUp(sequelize.getQueryInterface());
      }
    }

    expect(await eventTableSchema()).toEqual(schemaBefore);
    expect(await migrationLedger()).toEqual(ledgerBefore);
    expect(await eventRowsWithoutClaimIdentity()).toEqual(rowsBefore);
    expect(await unrelatedSchema()).toEqual(unrelatedSchemaBefore);
    expect(await unrelatedData()).toEqual(unrelatedDataBefore);
    const legacyEvent = await repository.findEvent(event.id, mapping.restaurantId);
    expect(legacyEvent).toMatchObject({ status: 'RECEIVED', attemptCount: 0, claimId: null });
    const claim = await repository.claimEvent(event.id, mapping.restaurantId, new Date(), true);
    expect(claim?.claimId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(claim).toMatchObject({ status: 'PROCESSING', attemptCount: 1 });
    await repository.markSucceeded(event.id, mapping.restaurantId, claim!.claimId!, externalOrderId);
  });

  it('claims a persisted event once and fences successful completion by its claim UUID', async () => {
    const { repository, mapping, event } = await receiveClaimEvent(`claim-normal-${randomUUID()}`);
    const claimedAt = new Date();
    const claim = await repository.claimEvent(event.id, mapping.restaurantId, claimedAt, true);

    expect(claim).not.toBeNull();
    expect(claim).toMatchObject({ status: 'PROCESSING', attemptCount: 1 });
    expect(claim!.claimId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(claim!.lastAttemptAt?.getTime()).toBe(claimedAt.getTime());

    await repository.markSucceeded(event.id, mapping.restaurantId, claim!.claimId!, externalOrderId);
    const completed = await repository.findEvent(event.id, mapping.restaurantId);
    expect(completed).toMatchObject({
      status: 'SUCCEEDED',
      attemptCount: 1,
      claimId: null,
      orderId: externalOrderId,
    });
    expect(completed!.completedAt).toBeInstanceOf(Date);
  });

  it('allows only one concurrent PostgreSQL claim for the same eligible event', async () => {
    const { repository, mapping, event } = await receiveClaimEvent(`claim-concurrent-${randomUUID()}`);
    const claimedAt = new Date();
    const claims = await Promise.all([
      repository.claimEvent(event.id, mapping.restaurantId, claimedAt, true),
      repository.claimEvent(event.id, mapping.restaurantId, claimedAt, true),
    ]);
    const winners = claims.filter((claim) => claim !== null);
    const persisted = await repository.findEvent(event.id, mapping.restaurantId);

    expect(winners).toHaveLength(1);
    expect(winners[0]!.claimId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(persisted).toMatchObject({
      status: 'PROCESSING',
      attemptCount: 1,
      claimId: winners[0]!.claimId,
    });
    expect(persisted!.lastAttemptAt?.getTime()).toBe(claimedAt.getTime());
  });

  it('rejects old-worker success after a PostgreSQL stale reclaim', async () => {
    const { repository, mapping, event } = await receiveClaimEvent(`claim-old-success-${randomUUID()}`);
    const workerA = await repository.claimEvent(event.id, mapping.restaurantId, new Date(), true);
    expect(workerA?.claimId).toBeTruthy();
    const staleAt = new Date(Date.now() - 6 * 60_000);
    await manager.getSequelize()!.query(
      'UPDATE aggregator_external_events SET last_attempt_at = :staleAt WHERE id = :eventId AND claim_id = :claimId',
      { replacements: { staleAt, eventId: event.id, claimId: workerA!.claimId } },
    );

    const workerB = await repository.claimEvent(event.id, mapping.restaurantId, new Date(), false);
    expect(workerB?.claimId).toBeTruthy();
    expect(workerB!.claimId).not.toBe(workerA!.claimId);
    expect(workerB).toMatchObject({ status: 'PROCESSING', attemptCount: 2 });

    expect(staleWorkerOrderId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect([event.id, workerA!.claimId, workerB!.claimId, externalOrderId]).not.toContain(staleWorkerOrderId);
    await repository.markSucceeded(event.id, mapping.restaurantId, workerA!.claimId!, staleWorkerOrderId);
    const afterStaleSuccess = await repository.findEvent(event.id, mapping.restaurantId);
    expect(afterStaleSuccess).toMatchObject({
      status: 'PROCESSING',
      attemptCount: 2,
      claimId: workerB!.claimId,
      orderId: null,
    });
    expect(afterStaleSuccess!.lastAttemptAt?.getTime()).toBe(workerB!.lastAttemptAt!.getTime());

    await repository.markSucceeded(event.id, mapping.restaurantId, workerB!.claimId!, externalOrderId);
    expect(await repository.findEvent(event.id, mapping.restaurantId)).toMatchObject({
      status: 'SUCCEEDED',
      claimId: null,
      orderId: externalOrderId,
    });
  });

  it('rejects old-worker retryable failure after a PostgreSQL stale reclaim', async () => {
    const { repository, mapping, event } = await receiveClaimEvent(`claim-old-failure-${randomUUID()}`);
    const workerA = await repository.claimEvent(event.id, mapping.restaurantId, new Date(), true);
    expect(workerA?.claimId).toBeTruthy();
    await manager.getSequelize()!.query(
      'UPDATE aggregator_external_events SET last_attempt_at = :staleAt WHERE id = :eventId AND claim_id = :claimId',
      { replacements: { staleAt: new Date(Date.now() - 6 * 60_000), eventId: event.id, claimId: workerA!.claimId } },
    );
    const workerB = await repository.claimEvent(event.id, mapping.restaurantId, new Date(), false);
    expect(workerB?.claimId).toBeTruthy();
    expect(workerB!.claimId).not.toBe(workerA!.claimId);
    const retryAt = new Date(Date.now() + 60_000);

    await repository.markFailed({
      eventId: event.id,
      restaurantId: mapping.restaurantId,
      claimId: workerA!.claimId!,
      status: 'RETRYABLE_FAILURE',
      errorClass: 'TRANSIENT',
      errorCode: 'STALE_WORKER_FAILURE',
      nextAttemptAt: retryAt,
    });
    const afterStaleFailure = await repository.findEvent(event.id, mapping.restaurantId);
    expect(afterStaleFailure).toMatchObject({
      status: 'PROCESSING',
      attemptCount: 2,
      claimId: workerB!.claimId,
      lastErrorClass: null,
      lastErrorCode: null,
      nextAttemptAt: null,
    });
    expect(afterStaleFailure!.lastAttemptAt?.getTime()).toBe(workerB!.lastAttemptAt!.getTime());

    await repository.markFailed({
      eventId: event.id,
      restaurantId: mapping.restaurantId,
      claimId: workerB!.claimId!,
      status: 'RETRYABLE_FAILURE',
      errorClass: 'TRANSIENT',
      errorCode: 'CURRENT_WORKER_FAILURE',
      nextAttemptAt: retryAt,
    });
    expect(await repository.findEvent(event.id, mapping.restaurantId)).toMatchObject({
      status: 'RETRYABLE_FAILURE',
      claimId: null,
      lastErrorCode: 'CURRENT_WORKER_FAILURE',
      nextAttemptAt: retryAt,
    });
  });

  it('permits only one concurrent PostgreSQL recovery of a stale claim', async () => {
    const { repository, mapping, event } = await receiveClaimEvent(`claim-competing-recovery-${randomUUID()}`);
    const original = await repository.claimEvent(event.id, mapping.restaurantId, new Date(), true);
    expect(original?.claimId).toBeTruthy();
    await manager.getSequelize()!.query(
      'UPDATE aggregator_external_events SET last_attempt_at = :staleAt WHERE id = :eventId AND claim_id = :claimId',
      { replacements: { staleAt: new Date(Date.now() - 6 * 60_000), eventId: event.id, claimId: original!.claimId } },
    );
    const recoveredAt = new Date();
    const attempts = await Promise.all([
      repository.claimEvent(event.id, mapping.restaurantId, recoveredAt, false),
      repository.claimEvent(event.id, mapping.restaurantId, recoveredAt, false),
    ]);
    const winners = attempts.filter((claim) => claim !== null);
    const persisted = await repository.findEvent(event.id, mapping.restaurantId);

    expect(winners).toHaveLength(1);
    expect(winners[0]!.claimId).not.toBe(original!.claimId);
    expect(persisted).toMatchObject({
      status: 'PROCESSING',
      attemptCount: 2,
      claimId: winners[0]!.claimId,
    });
    expect(persisted!.lastAttemptAt?.getTime()).toBe(recoveredAt.getTime());
  });

  it('terminalizes exhausted stale claims and rejects stale-worker outcome writes', async () => {
    const { repository, mapping, event } = await receiveClaimEvent(`claim-exhausted-${randomUUID()}`);
    const workerA = await repository.claimEvent(event.id, mapping.restaurantId, new Date(), true);
    expect(workerA?.claimId).toBeTruthy();
    await manager.getSequelize()!.query(
      `UPDATE aggregator_external_events
       SET attempt_count = max_attempts, last_attempt_at = :staleAt
       WHERE id = :eventId AND claim_id = :claimId`,
      { replacements: { staleAt: new Date(Date.now() - 6 * 60_000), eventId: event.id, claimId: workerA!.claimId } },
    );

    await expect(repository.claimEvent(event.id, mapping.restaurantId, new Date(), false)).resolves.toBeNull();
    const terminal = await repository.findEvent(event.id, mapping.restaurantId);
    expect(terminal).toMatchObject({
      status: 'TERMINAL_FAILURE',
      attemptCount: terminal!.maxAttempts,
      claimId: null,
      lastErrorClass: 'TRANSIENT',
      lastErrorCode: 'ATTEMPTS_EXHAUSTED',
      normalizedOrder: null,
      nextAttemptAt: null,
    });
    expect(terminal!.completedAt).toBeInstanceOf(Date);

    expect(staleWorkerOrderId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect([event.id, workerA!.claimId, externalOrderId]).not.toContain(staleWorkerOrderId);
    await repository.markSucceeded(event.id, mapping.restaurantId, workerA!.claimId!, staleWorkerOrderId);
    await repository.markFailed({
      eventId: event.id,
      restaurantId: mapping.restaurantId,
      claimId: workerA!.claimId!,
      status: 'RETRYABLE_FAILURE',
      errorClass: 'TRANSIENT',
      errorCode: 'STALE_WORKER_RESURRECTION',
      nextAttemptAt: new Date(Date.now() + 60_000),
    });
    expect(await repository.findEvent(event.id, mapping.restaurantId)).toMatchObject({
      status: 'TERMINAL_FAILURE',
      attemptCount: terminal!.maxAttempts,
      claimId: null,
      lastErrorCode: 'ATTEMPTS_EXHAUSTED',
      normalizedOrder: null,
      nextAttemptAt: null,
    });
  });

  it('creates and recovers a real canonical Order through the existing Orders use case', async () => {
    const sequelize = manager.getSequelize()!;
    const menu = await MenuModel.create({
      restaurantId: ids.restaurantId,
      name: 'Synthetic aggregator menu',
      code: `AGG-MENU-${ids.userId.slice(0, 8)}`,
      description: null,
      status: 'ACTIVE',
      isDefault: true,
      displayOrder: 0,
      validFrom: null,
      validTo: null,
    });
    const category = await MenuCategoryModel.create({
      restaurantId: ids.restaurantId,
      menuId: menu.id,
      parentCategoryId: null,
      name: 'Synthetic category',
      code: `AGG-CAT-${ids.userId.slice(0, 8)}`,
      description: null,
      imageUrl: null,
      displayOrder: 0,
      status: 'ACTIVE',
    });
    await MenuItemModel.create({
      id: menuItemId,
      restaurantId: ids.restaurantId,
      menuId: menu.id,
      categoryId: category.id,
      sku: `AGG-ITEM-${ids.userId.slice(0, 8)}`,
      name: 'Synthetic menu item',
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
      menuItemId,
      outletId: ids.outletId,
      price: '12.50',
      compareAtPrice: null,
      currency: 'USD',
      effectiveFrom: null,
      effectiveTo: null,
      isDefault: true,
      status: 'ACTIVE',
    });
    await RestaurantSettingsModel.create({
      restaurantId: ids.restaurantId,
      status: 'ACTIVE',
      currency: 'USD',
      timezone: 'UTC',
      locale: 'en-US',
      serviceConfiguration: { delivery: true },
      orderNumberConfiguration: { prefix: 'AGG-', startingNumber: 1, resetFrequency: 'NEVER' },
      taxConfiguration: null,
    });
    await OutletSettingsModel.create({
      outletId: ids.outletId,
      status: 'ACTIVE',
      currency: 'USD',
      timezone: 'UTC',
      serviceConfiguration: { delivery: true },
      orderNumberConfiguration: { prefix: 'AGG-OUT-', startingNumber: 1, resetFrequency: 'NEVER' },
    });

    const realIngressApp = createApp({
      config: appConfig,
      databaseManager: manager,
      aggregatorRuntime: { adapters: [adapter] },
    });
    const body = externalBody('persisted-order-event');
    const bytes = Buffer.from(JSON.stringify(body));
    const accepted = await request(realIngressApp)
      .post(`/api/v1/integration/aggregators/webhooks/ZOMATO/${accountReference}`)
      .set('x-mock-signature', `test:${bytes.toString('hex').slice(0, 12)}`)
      .set('content-type', 'application/json')
      .send(bytes.toString('utf8'));
    expect(accepted.status).toBe(202);
    expect(accepted.body.data.status).toBe('SUCCEEDED');

    const order = await OrderModel.findByPk(accepted.body.data.orderId);
    expect(order?.toJSON()).toMatchObject({
      organizationId: ids.organizationId,
      workspaceId: ids.workspaceId,
      restaurantId: ids.restaurantId,
      outletId: ids.outletId,
      source: 'IMPORT',
      status: 'DRAFT',
      subtotal: '12.50',
      grandTotal: '12.50',
    });
    expect(await OrderItemModel.count({ where: { orderId: order!.id, menuItemId } })).toBe(1);
    expect(await OrderIdempotencyKeyModel.count({ where: { orderId: order!.id } })).toBe(1);

    const canonical = await request(realIngressApp)
      .get(`/api/v1/orders/${order!.id}`)
      .set(contextHeaders());
    expect(canonical.status).toBe(200);
    expect(canonical.body.data.id).toBe(order!.id);

    const duplicate = await request(realIngressApp)
      .post(`/api/v1/integration/aggregators/webhooks/ZOMATO/${accountReference}`)
      .set('x-mock-signature', `test:${bytes.toString('hex').slice(0, 12)}`)
      .set('content-type', 'application/json')
      .send(bytes.toString('utf8'));
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.data.orderId).toBe(order!.id);
    expect(await OrderModel.count({ where: { id: order!.id } })).toBe(1);
    expect(await OrderIdempotencyKeyModel.count({ where: { orderId: order!.id } })).toBe(1);
    const incompatibleDuplicate = await request(realIngressApp)
      .post(`/api/v1/integration/aggregators/webhooks/ZOMATO/${accountReference}`)
      .set('x-mock-signature', `test:${Buffer.from(JSON.stringify(externalBody('persisted-order-event', 2))).toString('hex').slice(0, 12)}`)
      .set('content-type', 'application/json')
      .send(JSON.stringify(externalBody('persisted-order-event', 2)));
    expect(incompatibleDuplicate.status).toBe(409);

    const concurrentBody = externalBody('concurrent-persisted-event');
    const concurrentBefore = await OrderModel.count({ where: { restaurantId: ids.restaurantId } });
    const concurrentDeliveries = await Promise.all([1, 2].map(() => {
      const concurrentBytes = Buffer.from(JSON.stringify(concurrentBody));
      return request(realIngressApp)
        .post(`/api/v1/integration/aggregators/webhooks/ZOMATO/${accountReference}`)
        .set('x-mock-signature', `test:${concurrentBytes.toString('hex').slice(0, 12)}`)
        .set('content-type', 'application/json')
        .send(concurrentBytes.toString('utf8'));
    }));
    expect(concurrentDeliveries.every((response) => response.status === 200 || response.status === 202)).toBe(true);
    expect(await OrderModel.count({ where: { restaurantId: ids.restaurantId } })).toBe(concurrentBefore + 1);
    const concurrentEvent = await sequelize.query<{ status: string; order_id: string }>(
      `SELECT status, order_id FROM aggregator_external_events
       WHERE restaurant_id = :restaurantId AND external_event_id = :externalEventId`,
      { replacements: { restaurantId: ids.restaurantId, externalEventId: 'concurrent-persisted-event' }, type: QueryTypes.SELECT },
    );
    expect(concurrentEvent[0].status).toBe('SUCCEEDED');
    expect(await OrderIdempotencyKeyModel.count({ where: { orderId: concurrentEvent[0].order_id } })).toBe(1);

    const audit = await sequelize.query<{ actor_type: string; metadata: Record<string, unknown> }>(
      `SELECT actor_type, metadata FROM audit_logs WHERE resource_id = :orderId AND action = 'ORDER_CREATED'`,
      { replacements: { orderId: order!.id }, type: QueryTypes.SELECT },
    );
    expect(audit[0].actor_type).toBe('SYSTEM');
    expect(audit[0].metadata).toMatchObject({
      sourceIntegration: { type: 'AGGREGATOR', provider: 'ZOMATO', externalEventId: 'persisted-order-event' },
    });

    const unauthorizedPlacement = await request(realIngressApp)
      .post(`/api/v1/orders/${order!.id}/place`)
      .set(contextHeaders(limitedToken))
      .send({});
    expect(unauthorizedPlacement.status).toBe(403);
    const invalidDraftConfirmation = await request(realIngressApp)
      .post(`/api/v1/orders/${order!.id}/confirm`)
      .set(contextHeaders())
      .send({});
    expect(invalidDraftConfirmation.status).toBe(400);
    expect((await OrderModel.findByPk(order!.id))?.status).toBe('DRAFT');
    expect(await KotModel.count({ where: { orderId: order!.id } })).toBe(0);

    const kitchenId = randomUUID();
    const stationId = randomUUID();
    await KitchenModel.create({
      id: kitchenId,
      organizationId: ids.organizationId,
      workspaceId: ids.workspaceId,
      restaurantId: ids.restaurantId,
      outletId: ids.outletId,
      code: `AGG-KITCHEN-${ids.userId.slice(0, 8)}`,
      name: 'Synthetic aggregator acceptance kitchen',
      description: null,
      status: 'ACTIVE',
      isDefault: true,
    });
    await KitchenStationModel.create({
      id: stationId,
      organizationId: ids.organizationId,
      workspaceId: ids.workspaceId,
      restaurantId: ids.restaurantId,
      outletId: ids.outletId,
      kitchenId,
      code: `AGG-STATION-${ids.userId.slice(0, 8)}`,
      name: 'Synthetic general station',
      description: null,
      stationType: 'GENERAL',
      status: 'ACTIVE',
      displayOrder: 0,
    });
    const orderItem = await OrderItemModel.findOne({ where: { orderId: order!.id, menuItemId } });
    expect(orderItem).not.toBeNull();
    const kotBody = {
      orderId: order!.id,
      kitchenId,
      items: [{ orderItemId: orderItem!.id, stationId }],
    };
    const kotIdempotencyKey = `aggregator-kot-${order!.id}`;
    const draftKot = await request(realIngressApp)
      .post('/api/v1/kots')
      .set({ ...contextHeaders(), 'Idempotency-Key': kotIdempotencyKey })
      .send(kotBody);
    expect(draftKot.status).toBe(400);
    expect(await KotModel.count({ where: { orderId: order!.id, kitchenId } })).toBe(0);

    const placed = await request(realIngressApp)
      .post(`/api/v1/orders/${order!.id}/place`)
      .set(contextHeaders())
      .send({});
    expect(placed.status).toBe(200);
    expect(placed.body.data.status).toBe('PLACED');
    expect(await OrderStatusHistoryModel.count({
      where: { orderId: order!.id, fromStatus: 'DRAFT', toStatus: 'PLACED', changedBy: ids.userId },
    })).toBe(1);

    const kotResponse = await request(realIngressApp)
      .post('/api/v1/kots')
      .set({ ...contextHeaders(), 'Idempotency-Key': kotIdempotencyKey })
      .send(kotBody);
    expect(kotResponse.status).toBe(201);
    expect(kotResponse.body.data).toMatchObject({
      orderId: order!.id,
      kitchenId,
      outletId: ids.outletId,
      status: 'QUEUED',
      source: 'IMPORT',
    });
    const kotReplay = await request(realIngressApp)
      .post('/api/v1/kots')
      .set({ ...contextHeaders(), 'Idempotency-Key': kotIdempotencyKey })
      .send(kotBody);
    expect(kotReplay.status).toBe(201);
    expect(kotReplay.body.data.id).toBe(kotResponse.body.data.id);
    expect(await KotModel.count({ where: { orderId: order!.id, kitchenId } })).toBe(1);
    expect(await KotItemModel.count({ where: { kotId: kotResponse.body.data.id, orderItemId: orderItem!.id } })).toBe(1);

    const postPersistIngress = createAggregatorOrderIngress(manager, appConfig);
    let failAfterOrderCommit = true;
    let committedOrderId: string | null = null;
    const recoveryApp = createApp({
      config: appConfig,
      databaseManager: manager,
      aggregatorRuntime: {
        adapters: [adapter],
        orderIngress: {
          createOrder: async (input, mapping) => {
            const canonical = await postPersistIngress.createOrder(input, mapping);
            committedOrderId = canonical.id;
            if (failAfterOrderCommit) {
              failAfterOrderCommit = false;
              throw new Error('synthetic failure after canonical Order commit');
            }
            return canonical;
          },
        },
      },
    });
    const recoveryBody = externalBody('persisted-before-event-recovery');
    const recoveryBytes = Buffer.from(JSON.stringify(recoveryBody));
    const recoveryAccepted = await request(recoveryApp)
      .post(`/api/v1/integration/aggregators/webhooks/ZOMATO/${accountReference}`)
      .set('x-mock-signature', `test:${recoveryBytes.toString('hex').slice(0, 12)}`)
      .set('content-type', 'application/json')
      .send(recoveryBytes.toString('utf8'));
    expect(recoveryAccepted.status).toBe(202);
    expect(recoveryAccepted.body.data.status).toBe('RETRYABLE_FAILURE');
    expect(committedOrderId).not.toBeNull();
    const recoveryOrderCount = await OrderModel.count({ where: { restaurantId: ids.restaurantId } });
    const recoveryEvent = await sequelize.query<{ id: string; attempt_count: number; order_id: string | null; normalized_order: unknown }>(
      `SELECT id, attempt_count, order_id, normalized_order FROM aggregator_external_events
       WHERE restaurant_id = :restaurantId AND external_event_id = :externalEventId`,
      { replacements: { restaurantId: ids.restaurantId, externalEventId: 'persisted-before-event-recovery' }, type: QueryTypes.SELECT },
    );
    expect(recoveryEvent[0]).toMatchObject({ attempt_count: 1, order_id: null });
    expect(recoveryEvent[0].normalized_order).not.toBeNull();
    await sequelize.query(
      'UPDATE aggregator_external_events SET next_attempt_at = :dueAt WHERE id = :id',
      { replacements: { id: recoveryEvent[0].id, dueAt: new Date(Date.now() - 1000) } },
    );
    const recovered = await request(recoveryApp)
      .post(`/api/v1/integration/aggregators/events/${recoveryEvent[0].id}/retry`)
      .set(contextHeaders())
      .send({});
    expect(recovered.status).toBe(200);
    expect(recovered.body.data.status).toBe('SUCCEEDED');
    const recoveredEvent = await sequelize.query<{ status: string; attempt_count: number; order_id: string; normalized_order: unknown }>(
      `SELECT status, attempt_count, order_id, normalized_order FROM aggregator_external_events WHERE id = :id`,
      { replacements: { id: recoveryEvent[0].id }, type: QueryTypes.SELECT },
    );
    expect(recoveredEvent[0]).toMatchObject({
      status: 'SUCCEEDED',
      attempt_count: 2,
      order_id: committedOrderId,
      normalized_order: null,
    });
    expect(await OrderModel.count({ where: { restaurantId: ids.restaurantId } })).toBe(recoveryOrderCount);
    expect(await OrderIdempotencyKeyModel.count({ where: { orderId: committedOrderId! } })).toBe(1);

    const ordersBeforeInvalidCatalogEvent = await OrderModel.count({ where: { restaurantId: ids.restaurantId } });
    const invalidCatalogBody = {
      ...externalBody('invalid-catalog-item-event'),
      order: { orderType: 'DELIVERY' as const, items: [{ menuItemId: randomUUID(), quantity: 1 }] },
    };
    const invalidCatalogBytes = Buffer.from(JSON.stringify(invalidCatalogBody));
    const invalidCatalog = await request(recoveryApp)
      .post(`/api/v1/integration/aggregators/webhooks/ZOMATO/${accountReference}`)
      .set('x-mock-signature', `test:${invalidCatalogBytes.toString('hex').slice(0, 12)}`)
      .set('content-type', 'application/json')
      .send(invalidCatalogBytes.toString('utf8'));
    expect(invalidCatalog.status).toBe(202);
    expect(invalidCatalog.body.data.status).toBe('TERMINAL_FAILURE');
    expect(await OrderModel.count({ where: { restaurantId: ids.restaurantId } })).toBe(ordersBeforeInvalidCatalogEvent);
  });

  it('supports bounded retry after restart and scopes event visibility to capabilities and restaurant', async () => {
    const eventId = 'retry-event-070';
    failNextOrder = true;
    const body = externalBody(eventId, 2);
    const failed = await webhook(body);
    expect(failed.status).toBe(202);
    expect(failed.body.data.status).toBe('RETRYABLE_FAILURE');
    const saved = await manager.getSequelize()!.query<{ id: string; attempt_count: number; normalized_order: Record<string, unknown>; next_attempt_at: Date }>(
      'SELECT id, attempt_count, normalized_order, next_attempt_at FROM aggregator_external_events WHERE restaurant_id = :restaurantId AND external_event_id = :externalEventId',
      { replacements: { restaurantId: ids.restaurantId, externalEventId: eventId }, type: QueryTypes.SELECT },
    );
    expect(saved[0].attempt_count).toBe(1);
    expect(saved[0].normalized_order).toMatchObject({ orderType: 'DELIVERY', items: [{ menuItemId, quantity: 2 }] });
    expect(saved[0].next_attempt_at.getTime()).toBeGreaterThan(Date.now());
    await manager.getSequelize()!.query(
      `UPDATE aggregator_external_events SET status = 'PROCESSING', last_attempt_at = :lastAttemptAt WHERE id = :id`,
      { replacements: { id: saved[0].id, lastAttemptAt: new Date(Date.now() - 6 * 60_000) } },
    );
    const recovered = await webhook(body);
    expect(recovered.status).toBe(200);
    expect(recovered.body.data.status).toBe('SUCCEEDED');

    const listed = await request(app).get('/api/v1/integration/aggregators/events').set(contextHeaders());
    expect(listed.status).toBe(200);
    expect(JSON.stringify(listed.body)).not.toContain('normalizedOrder');

    failNextOrder = true;
    const exhaustedResponse = await webhook(externalBody('exhausted-event-070'));
    const exhausted = await manager.getSequelize()!.query<{ id: string }>(
      'SELECT id FROM aggregator_external_events WHERE restaurant_id = :restaurantId AND external_event_id = :externalEventId',
      { replacements: { restaurantId: ids.restaurantId, externalEventId: 'exhausted-event-070' }, type: QueryTypes.SELECT },
    );
    await manager.getSequelize()!.query(
      `UPDATE aggregator_external_events SET status = 'PROCESSING', attempt_count = max_attempts,
         last_attempt_at = :lastAttemptAt WHERE id = :id`,
      { replacements: { id: exhausted[0].id, lastAttemptAt: new Date(Date.now() - 6 * 60_000) } },
    );
    expect(exhaustedResponse.status).toBe(202);
    expect((await request(app).post(`/api/v1/integration/aggregators/events/${exhausted[0].id}/retry`).set(contextHeaders())).status).toBe(409);
    const exhaustedState = await manager.getSequelize()!.query<{ status: string; last_error_code: string; normalized_order: unknown }>(
      'SELECT status, last_error_code, normalized_order FROM aggregator_external_events WHERE id = :id',
      { replacements: { id: exhausted[0].id }, type: QueryTypes.SELECT },
    );
    expect(exhaustedState[0]).toMatchObject({ status: 'TERMINAL_FAILURE', last_error_code: 'ATTEMPTS_EXHAUSTED', normalized_order: null });

    failNextOrder = true;
    const workerResponse = await webhook(externalBody('worker-due-event-071'));
    expect(workerResponse.body.data.status).toBe('RETRYABLE_FAILURE');
    const retryRepository = new SequelizeAggregatorRepository(manager.getSequelize()!);
    const retryService = new AggregatorWebhookService(retryRepository, [adapter], ingress);
    const processDueEvent = jest.fn((eventId: string, restaurantId: string, now?: Date) =>
      retryService.processDueEvent(eventId, restaurantId, now));
    const retryWorker = new AggregatorRetryWorker(
      retryRepository,
      { processDueEvent },
      { error: jest.fn() } as never,
      { pollIntervalMs: 5000, batchSize: 10 },
    );
    const now = new Date();
    await manager.getSequelize()!.query(
      `UPDATE aggregator_external_events SET next_attempt_at = :futureAt
       WHERE restaurant_id = :restaurantId AND external_event_id = :externalEventId`,
      { replacements: { futureAt: new Date(now.getTime() + 60_000), restaurantId: ids.restaurantId, externalEventId: 'worker-due-event-071' } },
    );
    const diagnoseDue = async (phase: string) => {
      const due = await retryRepository.listDueEventIds(now, 10);
      const rows = due.length === 0 ? [] : await manager.getSequelize()!.query<{ id: string; external_event_id: string; restaurant_id: string }>(
        `SELECT id, integration_id, restaurant_id, external_event_id, status,
           attempt_count, max_attempts, next_attempt_at, last_attempt_at, received_at
         FROM aggregator_external_events WHERE id IN (:ids) ORDER BY id`,
        { replacements: { ids: due.map((event) => event.id) }, type: QueryTypes.SELECT },
      );
      console.log('Prompt 088 retry eligibility:', JSON.stringify({
        phase, now, due, rows: rows.map((row) => ({
          ...row, ownedClaimFixture: claimFixtures.has(row.id),
          currentRetryFixture: row.restaurant_id === ids.restaurantId && row.external_event_id === 'worker-due-event-071',
        })),
      }));
      return due;
    };

    // Recreate the RECEIVED fixture left by Prompt 087's failed migration snapshot.
    const orphan = await receiveClaimEvent(`claim-migration-leftover-${randomUUID()}`);
    expect(await diagnoseDue('reproduced-leftover')).toEqual([{ id: orphan.event.id, restaurantId: orphan.mapping.restaurantId }]);
    expect(await retryWorker.runOnce(now)).toBe(1);
    expect(processDueEvent.mock.calls).toEqual([[orphan.event.id, orphan.mapping.restaurantId, now]]);
    console.log('Prompt 088 selected leftover:', JSON.stringify(processDueEvent.mock.calls));
    expect(await retryRepository.findEvent(orphan.event.id, orphan.mapping.restaurantId)).toMatchObject({
      status: 'SUCCEEDED', attemptCount: 1, orderId: externalOrderId, claimId: null,
    });
    processDueEvent.mockClear();

    expect(await diagnoseDue('zero-due')).toEqual([]);
    expect(await retryWorker.runOnce(now)).toBe(0);
    expect(processDueEvent).not.toHaveBeenCalled();
    await manager.getSequelize()!.query(
      `UPDATE aggregator_external_events SET next_attempt_at = :dueAt
       WHERE restaurant_id = :restaurantId AND external_event_id = :externalEventId`,
      { replacements: { dueAt: new Date(now.getTime() - 1000), restaurantId: ids.restaurantId, externalEventId: 'worker-due-event-071' } },
    );
    const workerEvent = await manager.getSequelize()!.query<{ id: string }>(
      'SELECT id FROM aggregator_external_events WHERE restaurant_id = :restaurantId AND external_event_id = :externalEventId',
      { replacements: { restaurantId: ids.restaurantId, externalEventId: 'worker-due-event-071' }, type: QueryTypes.SELECT },
    );
    expect(await diagnoseDue('one-specific-retry')).toEqual([{ id: workerEvent[0].id, restaurantId: ids.restaurantId }]);
    expect(await retryWorker.runOnce(now)).toBe(1);
    expect(processDueEvent.mock.calls).toEqual([[workerEvent[0].id, ids.restaurantId, now]]);
    console.log('Prompt 088 selected retry:', JSON.stringify(processDueEvent.mock.calls));
    const workerOutcome = await manager.getSequelize()!.query<{ status: string; attempt_count: number; normalized_order: unknown }>(
      `SELECT status, attempt_count, normalized_order FROM aggregator_external_events
       WHERE restaurant_id = :restaurantId AND external_event_id = :externalEventId`,
      { replacements: { restaurantId: ids.restaurantId, externalEventId: 'worker-due-event-071' }, type: QueryTypes.SELECT },
    );
    expect(workerOutcome[0]).toMatchObject({ status: 'SUCCEEDED', attempt_count: 2, normalized_order: null });

    const currentMappings = await request(app).get('/api/v1/integration/aggregators').set(contextHeaders());
    const denied = await request(app).get('/api/v1/integration/aggregators/events').set(contextHeaders(limitedToken));
    expect(denied.status).toBe(403);
    const deniedMutation = await request(app).patch(`/api/v1/integration/aggregators/${currentMappings.body.data[0].id}`).set(contextHeaders(limitedToken)).send({ enabled: false });
    expect(deniedMutation.status).toBe(403);
    const forged = await request(app).get('/api/v1/integration/aggregators/events').set({
      ...contextHeaders(), 'x-organization-id': ids.foreignOrganizationId, 'x-workspace-id': ids.foreignWorkspaceId, 'x-restaurant-id': ids.foreignRestaurantId,
    });
    expect(forged.status).toBe(403);

    const readPermission = await PermissionModel.findOne({ where: { domain: 'aggregator-events', action: 'READ', scope: 'RESTAURANT' } });
    const updatePermission = await PermissionModel.findOne({ where: { domain: 'aggregator-events', action: 'UPDATE', scope: 'RESTAURANT' } });
    await RolePermissionModel.destroy({ where: { roleId: ids.roleId, permissionId: [readPermission!.id, updatePermission!.id] } });
    expect((await request(app).get('/api/v1/integration/aggregators/events').set(contextHeaders())).status).toBe(403);
    expect((await request(app).post(`/api/v1/integration/aggregators/events/${saved[0].id}/retry`).set(contextHeaders())).status).toBe(403);
  });
});
