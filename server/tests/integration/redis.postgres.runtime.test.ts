import request from 'supertest';
import { execFileSync } from 'child_process';
import { randomUUID } from 'crypto';
import { createApp } from '../../src/app';
import { AppConfig } from '../../src/config/app.config';
import { createDatabaseManager, DatabaseManager } from '../../src/infrastructure/database/sequelize';
import { RedisPlatform } from '../../src/infrastructure/redis/platform';
import { redisKeys } from '../../src/infrastructure/redis/keys/key-builder';
import { OrganizationModel, WorkspaceModel, RestaurantModel } from '../../src/modules/tenancy/infrastructure/models';
import { UserModel, RoleModel, PermissionModel, UserRoleAssignmentModel, RolePermissionModel } from '../../src/modules/access/infrastructure/models';
import { SessionModel } from '../../src/modules/auth/infrastructure/models';
import { createTokenService } from '../../src/modules/auth/infrastructure/token-service';
import { RestaurantSettingsModel } from '../../src/modules/restaurant-admin/infrastructure/models';
import { REDIS_TTL_MS } from '../../src/infrastructure/redis/cache/ttl';
import { CachedOutletSettingsRepository } from '../../src/infrastructure/redis/cache/settings-cache-adapters';

const runtime = process.env.REDIS_RUNTIME === '1' ? describe : describe.skip;
const outageRuntime = process.env.REDIS_OUTAGE_ACCEPTANCE === '1';
const outageContainer = process.env.REDIS_OUTAGE_CONTAINER;
const tenantA = { organizationId: randomUUID(), workspaceId: randomUUID(), restaurantId: randomUUID() };
const tenantB = { organizationId: randomUUID(), workspaceId: randomUUID(), restaurantId: randomUUID() };
const userA = randomUUID();
const userB = randomUUID();
const userWithoutDiagnostics = randomUUID();
const roleA = randomUUID();
const roleB = randomUUID();
const roleWithoutDiagnostics = randomUUID();

function config(): AppConfig {
  return {
    serviceName: 'restaurant-api', serviceVersion: '1.0.0', environment: 'test', host: '127.0.0.1', port: 0, apiPrefix: '/api', apiVersion: 'v1', corsOrigin: [], corsCredentials: false, jsonBodyLimit: '1mb', swaggerEnabled: false, logLevel: 'silent',
    auth: { passwordSaltRounds: 10, accessSecret: 'redis-runtime-access-secret-12345678901', refreshSecret: 'redis-runtime-refresh-secret-12345678901', issuer: 'restaurant-api', audience: 'restaurant-web', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' },
    database: { enabled: true, host: process.env.DB_HOST ?? 'localhost', port: Number(process.env.DB_PORT ?? 5432), name: process.env.DB_NAME ?? 'restaurant_redis_048', user: process.env.DB_USER ?? 'postgres', password: process.env.DB_PASSWORD ?? '', poolMax: 15, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000 },
    redis: { enabled: true, host: process.env.REDIS_HOST ?? '127.0.0.1', port: Number(process.env.REDIS_PORT ?? 6380), database: Number(process.env.REDIS_DATABASE ?? 0), username: process.env.REDIS_USERNAME, password: process.env.REDIS_PASSWORD, url: process.env.REDIS_URL || undefined, connectTimeoutMs: 1000, commandTimeoutMs: 500, reconnectLimit: 20, idempotencyTtlMs: 120000 },
    security: { trustProxy: 'loopback', hstsEnabled: false, contentSecurityPolicyEnabled: true, shutdownTimeoutMs: 3000, requestTimeoutMs: 30000, headersTimeoutMs: 15000, keepAliveTimeoutMs: 5000 },
    rateLimits: { enabled: true, login: { limit: 3, windowMs: 60000 }, refresh: { limit: 20, windowMs: 60000 }, passwordChange: { limit: 5, windowMs: 300000 }, publicOrdering: { limit: 3, windowMs: 60000 }, realtimeConnections: { limit: 20, windowMs: 60000 }, realtimeSubscriptions: { limit: 30, windowMs: 60000 } },
  };
}

runtime('Redis and PostgreSQL runtime acceptance', () => {
  jest.setTimeout(120000);
  let database: DatabaseManager;
  let app: ReturnType<typeof createApp>;
  let redis: RedisPlatform;
  let tokenA: string;
  let tokenB: string;
  const headers = (tenant: typeof tenantA, token: string) => ({ 'x-organization-id': tenant.organizationId, 'x-workspace-id': tenant.workspaceId, 'x-restaurant-id': tenant.restaurantId, Authorization: `Bearer ${token}` });
  const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

  async function seedUser(userId: string, roleId: string, tenant: typeof tenantA, code: string, permissionCodes = ['settings.read.restaurant', 'settings.update.restaurant', 'integration-diagnostics.read.restaurant']): Promise<string> {
    await UserModel.create({ id: userId, organizationId: tenant.organizationId, email: `${code.toLowerCase()}-${userId.slice(0, 8)}@example.com`, firstName: code, lastName: 'Redis', displayName: code, phone: null, passwordHash: null, status: 'ACTIVE' });
    const sessionId = randomUUID();
    await SessionModel.create({ id: sessionId, userId, organizationId: tenant.organizationId, refreshTokenHash: `redis-test-${sessionId}`, status: 'ACTIVE', expiresAt: new Date(Date.now() + 10 * 60_000) });
    await RoleModel.create({ id: roleId, organizationId: tenant.organizationId, name: code, code, description: null, status: 'ACTIVE' });
    await UserRoleAssignmentModel.create({ userId, roleId, scopeType: 'RESTAURANT', scopeId: tenant.restaurantId });
    const permissions = await Promise.all(permissionCodes.map((permissionCode) => PermissionModel.findOne({ where: { code: permissionCode, status: 'ACTIVE' } })));
    expect(permissions.every(Boolean)).toBe(true);
    await RolePermissionModel.bulkCreate(permissions.map((permission) => ({ roleId, permissionId: permission!.id })));
    const issued = await createTokenService(config().auth).issueAccessToken({ userId, organizationId: tenant.organizationId, sessionId });
    return issued.token;
  }

  beforeAll(async () => {
    database = createDatabaseManager(config().database);
    app = createApp({ config: config(), databaseManager: database });
    redis = app.locals['redisPlatform'] as RedisPlatform;
    await redis.start();
    expect(redis.diagnostics().status).toBe('READY');
    await OrganizationModel.create({ id: tenantA.organizationId, name: 'Redis Org A', code: `REDIS-A-${tenantA.organizationId.slice(0, 8)}`, status: 'ACTIVE' });
    await WorkspaceModel.create({ id: tenantA.workspaceId, organizationId: tenantA.organizationId, name: 'Redis Workspace A', code: `REDIS-WA-${tenantA.workspaceId.slice(0, 8)}`, status: 'ACTIVE' });
    await RestaurantModel.create({ id: tenantA.restaurantId, workspaceId: tenantA.workspaceId, name: 'Redis Restaurant A', code: `REDIS-RA-${tenantA.restaurantId.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
    await OrganizationModel.create({ id: tenantB.organizationId, name: 'Redis Org B', code: `REDIS-B-${tenantB.organizationId.slice(0, 8)}`, status: 'ACTIVE' });
    await WorkspaceModel.create({ id: tenantB.workspaceId, organizationId: tenantB.organizationId, name: 'Redis Workspace B', code: `REDIS-WB-${tenantB.workspaceId.slice(0, 8)}`, status: 'ACTIVE' });
    await RestaurantModel.create({ id: tenantB.restaurantId, workspaceId: tenantB.workspaceId, name: 'Redis Restaurant B', code: `REDIS-RB-${tenantB.restaurantId.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'CAD', locale: 'en-CA' });
    await RestaurantSettingsModel.create({ restaurantId: tenantA.restaurantId, status: 'ACTIVE', displayName: 'Tenant A before', currency: 'USD', timezone: 'UTC', locale: 'en-US' } as never);
    await RestaurantSettingsModel.create({ restaurantId: tenantB.restaurantId, status: 'ACTIVE', displayName: 'Tenant B settings', currency: 'CAD', timezone: 'America/Toronto', locale: 'en-CA' } as never);
    tokenA = await seedUser(userA, roleA, tenantA, 'REDIS-A-SETTINGS');
    tokenB = await seedUser(userB, roleB, tenantB, 'REDIS-B-SETTINGS');
    await seedUser(userWithoutDiagnostics, roleWithoutDiagnostics, tenantA, 'REDIS-NO-DIAGNOSTICS', ['settings.read.restaurant']);
  });

  afterAll(async () => { await redis.close(); await database.close(); });

  it('caches settings safely and verifies distributed coordination primitives', async () => {
    const beforeRead = redis.diagnostics();
    const settingsA = await request(app).get(`/api/v1/restaurants/${tenantA.restaurantId}/settings`).set(headers(tenantA, tokenA));
    expect(settingsA.status).toBe(200);
    expect(settingsA.body.data.displayName).toBe('Tenant A before');
    const cachedA = await request(app).get(`/api/v1/restaurants/${tenantA.restaurantId}/settings`).set(headers(tenantA, tokenA));
    expect(cachedA.body.data.displayName).toBe('Tenant A before');
    expect(redis.diagnostics().cacheMisses).toBeGreaterThan(beforeRead.cacheMisses);
    expect(redis.diagnostics().cacheHits).toBeGreaterThan(beforeRead.cacheHits);

    const settingsB = await request(app).get(`/api/v1/restaurants/${tenantB.restaurantId}/settings`).set(headers(tenantB, tokenB));
    expect(settingsB.body.data.displayName).toBe('Tenant B settings');
    expect(settingsB.body.data.currency).toBe('CAD');
    const crossTenant = await request(app).get(`/api/v1/restaurants/${tenantB.restaurantId}/settings`).set(headers(tenantA, tokenA));
    expect(crossTenant.status).toBe(403);

    const update = await request(app).put(`/api/v1/restaurants/${tenantA.restaurantId}/settings`).set(headers(tenantA, tokenA)).send({ displayName: 'Tenant A updated' });
    expect(update.status).toBe(200);
    const persistedSettings = await RestaurantSettingsModel.findOne({ where: { restaurantId: tenantA.restaurantId } });
    expect(persistedSettings?.displayName).toBe('Tenant A updated');
    const afterInvalidation = await request(app).get(`/api/v1/restaurants/${tenantA.restaurantId}/settings`).set(headers(tenantA, tokenA));
    expect(afterInvalidation.body.data.displayName).toBe('Tenant A updated');
    const keyA = redisKeys.cache('restaurant-settings', 'restaurant', tenantA.restaurantId);
    const keyB = redisKeys.cache('restaurant-settings', 'restaurant', tenantB.restaurantId);
    expect(await redis.connection.execute('EXISTS', (client) => client.exists(keyA))).toBe(1);
    expect(await redis.connection.execute('EXISTS', (client) => client.exists(keyB))).toBe(1);

    const outletIdA = randomUUID();
    const outletIdB = randomUUID();
    const outletSource = { findByOutletId: jest.fn(async (outletId: string) => ({ outletId, status: 'ACTIVE', currency: outletId === outletIdA ? 'USD' : 'CAD', timezone: 'UTC' } as never)), save: jest.fn() };
    const outletCache = new CachedOutletSettingsRepository(outletSource as never, redis.cache, redisKeys);
    expect((await outletCache.findByOutletId(outletIdA))?.currency).toBe('USD');
    expect((await outletCache.findByOutletId(outletIdA))?.currency).toBe('USD');
    expect((await outletCache.findByOutletId(outletIdB))?.currency).toBe('CAD');
    expect(outletSource.findByOutletId).toHaveBeenCalledTimes(2);
    expect(redisKeys.cache('outlet-settings', 'outlet', outletIdA)).not.toBe(redisKeys.cache('outlet-settings', 'outlet', outletIdB));

    const stampedeKey = redisKeys.cache('settings-test', 'restaurant', tenantA.restaurantId);
    let sourceLoads = 0;
    const stampedeReads = await Promise.all(Array.from({ length: 10 }, () => redis.cache.getOrSet(stampedeKey, async () => { sourceLoads += 1; await wait(60); return { value: 'loaded-once' }; }, 5000)));
    expect(sourceLoads).toBe(1);
    expect(stampedeReads.every((value) => value.value === 'loaded-once')).toBe(true);

    const idempotencyScope = { domain: 'test-command', scope: 'restaurant', scopeId: tenantA.restaurantId, key: 'same-key' };
    const starts = await Promise.all(Array.from({ length: 10 }, () => redis.idempotency.begin(idempotencyScope, 'same-fingerprint')));
    const owners = starts.filter((result) => result.status === 'OWNER');
    expect(owners).toHaveLength(1);
    expect(starts.filter((result) => result.status === 'IN_PROGRESS')).toHaveLength(9);
    const ownerToken = (owners[0] as { status: 'OWNER'; ownerToken: string }).ownerToken;
    expect(await redis.idempotency.complete(idempotencyScope, ownerToken, { status: 201, giftCardCode: 'must-not-store', data: { id: 'business-id' } }, REDIS_TTL_MS.IDEMPOTENCY)).toBe(true);
    expect(await redis.idempotency.begin(idempotencyScope, 'same-fingerprint')).toEqual({ status: 'REPLAY', response: { status: 201, data: { id: 'business-id' } } });
    expect(await redis.idempotency.begin(idempotencyScope, 'different-fingerprint')).toEqual({ status: 'CONFLICT' });
    const changedFingerprintRace = await Promise.all(Array.from({ length: 10 }, () => redis.idempotency.begin(idempotencyScope, 'racing-fingerprint')));
    expect(changedFingerprintRace.every((result) => result.status === 'CONFLICT')).toBe(true);

    const retryScope = { ...idempotencyScope, key: 'owner-failure-retry' };
    const failedOwner = await redis.idempotency.begin(retryScope, 'retry-fingerprint');
    expect(failedOwner.status).toBe('OWNER');
    expect(await redis.idempotency.fail(retryScope, (failedOwner as { status: 'OWNER'; ownerToken: string }).ownerToken)).toBe(true);
    expect((await redis.idempotency.begin(retryScope, 'retry-fingerprint')).status).toBe('OWNER');

    const expiringScope = { ...idempotencyScope, key: 'ttl-retry' };
    expect((await redis.idempotency.begin(expiringScope, 'ttl-fingerprint', 120)).status).toBe('OWNER');
    await wait(180);
    expect((await redis.idempotency.begin(expiringScope, 'ttl-fingerprint', 120)).status).toBe('OWNER');

    const lockInput = { domain: 'cache-refresh', scope: 'restaurant', scopeId: tenantA.restaurantId, resourceId: 'settings', ttlMs: 1000 };
    const lockA = await redis.locks.acquire(lockInput);
    expect(lockA).not.toBeNull();
    expect(await redis.locks.acquire(lockInput)).toBeNull();
    await redis.connection.execute('SET', (client) => client.set(lockA!.key, 'different-owner', { PX: 1000 }));
    expect(await lockA!.release()).toBe(false);
    await redis.connection.execute('DEL', (client) => client.del(lockA!.key));
    const lockB = await redis.locks.acquire(lockInput);
    expect(await lockB!.release()).toBe(true);
    const lockRaceInput = { ...lockInput, resourceId: 'ten-way-race' };
    const lockRace = await Promise.all(Array.from({ length: 10 }, () => redis.locks.acquire(lockRaceInput)));
    expect(lockRace.filter(Boolean)).toHaveLength(1);
    await lockRace.find(Boolean)!.release();
    const expiringLock = await redis.locks.acquire({ ...lockInput, resourceId: 'expires', ttlMs: 120 });
    expect(expiringLock).not.toBeNull();
    await wait(180);
    expect(await redis.locks.acquire({ ...lockInput, resourceId: 'expires', ttlMs: 500 })).not.toBeNull();

    const limits = await Promise.all(Array.from({ length: 20 }, () => redis.rateLimit.check('runtime-test', userA, 5, 5000)));
    expect(limits.filter((result) => result.allowed)).toHaveLength(5);
    expect(limits.filter((result) => !result.allowed)).toHaveLength(15);
    expect((await redis.rateLimit.check('window-expiry', userA, 1, 120)).allowed).toBe(true);
    expect((await redis.rateLimit.check('window-expiry', userA, 1, 120)).allowed).toBe(false);
    await wait(180);
    expect((await redis.rateLimit.check('window-expiry', userA, 1, 120)).allowed).toBe(true);

    const temporaryId = randomUUID();
    expect(await redis.temporaryState.set('workflow', 'restaurant', tenantA.restaurantId, temporaryId, { stage: 'OPEN' }, 500)).toBe(true);
    expect(await redis.temporaryState.get('workflow', 'restaurant', tenantA.restaurantId, temporaryId)).toEqual({ stage: 'OPEN' });
    expect(redis.diagnostics().status).toBe('READY');

    const loginIp = `198.51.100.${10 + Math.floor(Math.random() * 200)}`;
    const loginAttempts = [];
    for (let attempt = 0; attempt < 4; attempt += 1) loginAttempts.push(await request(app).post('/api/v1/auth/login').set('X-Forwarded-For', loginIp).send({ email: `missing-${randomUUID()}@example.com`, password: 'SyntheticInvalidPassword!' }));
    expect(loginAttempts.map((response) => response.status)).toEqual([401, 401, 401, 429]);
    expect(loginAttempts.map((response) => response.headers['ratelimit-remaining'])).toEqual(['2', '1', '0', '0']);
    expect(loginAttempts[0].headers['ratelimit-policy']).toBe('3;w=60');
    const orderingIp = `203.0.113.${10 + Math.floor(Math.random() * 200)}`;
    const orderingAttempts = [];
    for (let attempt = 0; attempt < 4; attempt += 1) orderingAttempts.push(await request(app).post('/api/v1/public/ordering-sessions').set('X-Forwarded-For', orderingIp).send({}));
    expect(orderingAttempts.slice(0, 3).every((response) => response.status !== 429)).toBe(true);
    expect(orderingAttempts[3].status).toBe(429);

    expect((await request(app).get('/api/v1/integration/health')).status).toBe(401);
    expect((await request(app).get('/api/v1/integration/health').set(headers(tenantA, tokenB))).status).toBe(403);
    const diagnostics = await request(app).get('/api/v1/integration/health').set(headers(tenantA, tokenA));
    expect(diagnostics.status).toBe(200);
    expect(diagnostics.body.data.redis).toMatchObject({ enabled: true, status: 'READY' });
    expect(JSON.stringify(diagnostics.body.data.redis)).not.toMatch(/redis:\/\/|password|credential/i);
    expect((await request(app).get('/api/v1/integration/redis/status?key=arbitrary').set(headers(tenantA, tokenA))).status).toBe(404);
    expect((await request(app).get('/api/v1/integration/config')).status).toBe(401);
    expect((await request(app).get('/api/v1/integration/config').set(headers(tenantA, tokenB))).status).toBe(403);
    const safeConfig = await request(app).get('/api/v1/integration/config').set(headers(tenantA, tokenA));
    expect(safeConfig.status).toBe(200);
    expect(safeConfig.body.data).toMatchObject({ environment: 'test', appName: 'restaurant-api', appVersion: '1.0.0', features: { postgresConfigured: true, redisEnabled: true }, logging: { mode: 'structured-json' } });
    expect(JSON.stringify(safeConfig.body)).not.toMatch(/postgres:\/\/|redis:\/\/|password|secret|token/i);
  });

  (outageRuntime ? it : it.skip)('falls back safely during Redis outage and resumes after recovery', async () => {
    if (!outageContainer) throw new Error('REDIS_OUTAGE_CONTAINER must identify the dedicated Redis container for outage acceptance.');
    try {
      execFileSync('docker', ['stop', outageContainer], { stdio: 'ignore' });
      const settingsResponse = await request(app).get(`/api/v1/restaurants/${tenantA.restaurantId}/settings`).set(headers(tenantA, tokenA));
      expect(settingsResponse.status).toBe(200);
      expect(settingsResponse.body.data.displayName).toBe('Tenant A updated');
      const fallback = await redis.cache.getOrSet('restaurant:cache:settings:restaurant:outage-test', async () => ({ source: 'postgres' }), 1000);
      expect(fallback).toEqual({ source: 'postgres' });
      expect(await redis.locks.acquire({ domain: 'coordination', scope: 'restaurant', scopeId: tenantA.restaurantId, resourceId: 'must-fail', ttlMs: 1000 })).toBeNull();
      expect(await redis.rateLimit.check('outage-test', userA, 5, 1000)).toMatchObject({ allowed: false, remaining: 0 });
      await expect(redis.idempotency.begin({ domain: 'outage', scope: 'restaurant', scopeId: tenantA.restaurantId, key: 'fail-closed' }, 'fingerprint')).rejects.toBeInstanceOf(Error);
      expect(['DEGRADED', 'UNAVAILABLE']).toContain(redis.diagnostics().status);
    } finally {
      execFileSync('docker', ['start', outageContainer], { stdio: 'ignore' });
    }
    const startedAt = Date.now();
    let recovered = false;
    while (Date.now() - startedAt < 30000) {
      try { await redis.connection.execute('PING', (client) => client.ping()); recovered = true; break; }
      catch { await wait(250); }
    }
    expect(recovered).toBe(true);
    expect(redis.diagnostics().status).toBe('READY');
  });
});
