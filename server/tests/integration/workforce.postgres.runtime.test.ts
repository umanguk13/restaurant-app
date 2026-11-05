import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { QueryTypes } from 'sequelize';
import { randomUUID } from 'crypto';
import { createApp } from '../../src/app';
import { createDatabaseManager, DatabaseManager } from '../../src/infrastructure/database/sequelize';
import { AppConfig } from '../../src/config/app.config';
import { OrganizationModel, WorkspaceModel, RestaurantModel, OutletModel } from '../../src/modules/tenancy/infrastructure/models';
import { UserModel, RoleModel, PermissionModel, UserRoleAssignmentModel, RolePermissionModel } from '../../src/modules/access/infrastructure/models';
import { AuditLogModel } from '../../src/modules/audit/infrastructure/models';
import { workforceModels } from '../../src/modules/workforce/infrastructure/models';

const runtime = process.env.WORKFORCE_RUNTIME === '1' ? describe : describe.skip;
const tenantA = { organizationId: randomUUID(), workspaceId: randomUUID(), restaurantId: randomUUID(), outletId: randomUUID() };
const tenantB = { organizationId: randomUUID(), workspaceId: randomUUID(), restaurantId: randomUUID(), outletId: randomUUID() };
const tenantAOutlet2 = randomUUID();
const ids = { actorA: randomUUID(), staffA: randomUUID(), staffB: randomUUID(), actorB: randomUUID(), limited: randomUUID() };

function config(): AppConfig {
  return {
    serviceName: 'restaurant-api', serviceVersion: '1.0.0', environment: 'test', host: '127.0.0.1', port: 3000, apiPrefix: '/api', apiVersion: 'v1', corsOrigin: [], corsCredentials: true, jsonBodyLimit: '1mb', swaggerEnabled: false, logLevel: 'silent',
    auth: { passwordSaltRounds: 10, accessSecret: 'workforce-access-secret-1234567890123', refreshSecret: 'workforce-refresh-secret-123456789012', issuer: 'restaurant-api', audience: 'restaurant-web', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' },
    database: { enabled: true, host: process.env.DB_HOST ?? '127.0.0.1', port: Number(process.env.DB_PORT ?? 55438), name: process.env.DB_NAME ?? 'restaurant_workforce_039', user: process.env.DB_USER ?? 'postgres', password: process.env.DB_PASSWORD ?? '', poolMax: 20, idleTimeoutMillis: 30000, connectionTimeoutMillis: 30000 },
  };
}

runtime('workforce PostgreSQL HTTP acceptance', () => {
  jest.setTimeout(120000);
  let manager: DatabaseManager;
  let app: ReturnType<typeof createApp>;
  let tokenA: string;
  let tokenB: string;
  let limitedToken: string;
  const fixtureEmail = (label: string) => `wf-${label}-${tenantA.organizationId.slice(0, 8)}@example.com`;
  const headers = (tenant: typeof tenantA, token: string) => ({ 'x-organization-id': tenant.organizationId, 'x-workspace-id': tenant.workspaceId, 'x-restaurant-id': tenant.restaurantId, Authorization: `Bearer ${token}` });
  const createPayload = (userId: string, outletId = tenantA.outletId) => ({ userId, primaryOutletId: outletId, firstName: 'Workforce', lastName: 'Employee', joiningDate: '2026-10-01', employmentType: 'FULL_TIME' });

  beforeAll(async () => {
    manager = createDatabaseManager(config().database);
    app = createApp({ config: config(), databaseManager: manager });
    for (const [tenant, suffix] of [[tenantA, 'A'], [tenantB, 'B']] as const) {
      await OrganizationModel.create({ id: tenant.organizationId, name: `Workforce Org ${suffix}`, code: `WF-ORG-${suffix}-${tenant.organizationId.slice(0, 8)}`, status: 'ACTIVE' });
      await WorkspaceModel.create({ id: tenant.workspaceId, organizationId: tenant.organizationId, name: `Workforce Workspace ${suffix}`, code: `WF-WS-${suffix}-${tenant.workspaceId.slice(0, 8)}`, status: 'ACTIVE' });
      await RestaurantModel.create({ id: tenant.restaurantId, workspaceId: tenant.workspaceId, name: `Workforce Restaurant ${suffix}`, code: `WF-REST-${suffix}-${tenant.restaurantId.slice(0, 8)}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
      await OutletModel.create({ id: tenant.outletId, restaurantId: tenant.restaurantId, name: `Workforce Outlet ${suffix}`, code: `WF-OUT-${suffix}-${tenant.outletId.slice(0, 8)}`, addressLine1: '1 Test Street', addressLine2: null, city: 'Test', state: null, country: 'US', postalCode: '00000', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
    }
    await OutletModel.create({ id: tenantAOutlet2, restaurantId: tenantA.restaurantId, name: 'Workforce Outlet A2', code: `WF-OUT-A2-${tenantA.organizationId.slice(0, 8)}`, addressLine1: '2 Test Street', addressLine2: null, city: 'Test', state: null, country: 'US', postalCode: '00001', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
    for (const [userId, orgId, label] of [[ids.actorA, tenantA.organizationId, 'actor-a'], [ids.staffA, tenantA.organizationId, 'staff-a'], [ids.staffB, tenantA.organizationId, 'staff-b'], [ids.actorB, tenantB.organizationId, 'actor-b'], [ids.limited, tenantA.organizationId, 'limited']] as const) {
      await UserModel.create({ id: userId, organizationId: orgId, email: fixtureEmail(label), firstName: label, lastName: 'Worker', displayName: label, phone: null, passwordHash: await bcrypt.hash('Workforce039Pass!', 10), status: 'ACTIVE' });
    }
    const permissions = await PermissionModel.findAll({ where: { domain: ['workforce-staff', 'workforce-outlet-assignments', 'workforce-departments', 'workforce-job-titles', 'workforce-shifts', 'workforce-shift-assignments', 'workforce-attendance', 'workforce-availability'], scope: 'RESTAURANT', status: 'ACTIVE' } });
    expect(permissions.length).toBeGreaterThan(0);
    for (const [userId, tenant, label] of [[ids.actorA, tenantA, 'A'], [ids.actorB, tenantB, 'B']] as const) {
      const role = await RoleModel.create({ id: randomUUID(), organizationId: tenant.organizationId, name: `Workforce Manager ${label}`, code: `WF-MANAGER-${label}`, description: null, status: 'ACTIVE' });
      await UserRoleAssignmentModel.create({ userId, roleId: role.id, scopeType: 'RESTAURANT', scopeId: tenant.restaurantId });
      await RolePermissionModel.bulkCreate(permissions.map((permission) => ({ roleId: role.id, permissionId: permission.id })) as never[]);
    }
    const limitedRole = await RoleModel.create({ id: randomUUID(), organizationId: tenantA.organizationId, name: 'Workforce Limited', code: 'WF-LIMITED', description: null, status: 'ACTIVE' });
    await UserRoleAssignmentModel.create({ userId: ids.limited, roleId: limitedRole.id, scopeType: 'RESTAURANT', scopeId: tenantA.restaurantId });
    const unrelated = await PermissionModel.findOne({ where: { domain: 'orders', action: 'READ', scope: 'RESTAURANT', status: 'ACTIVE' } });
    expect(unrelated).not.toBeNull();
    await RolePermissionModel.create({ roleId: limitedRole.id, permissionId: unrelated!.id });
    const login = async (label: string): Promise<string> => {
      const response = await request(app).post('/api/v1/auth/login').send({ email: fixtureEmail(label), password: 'Workforce039Pass!' });
      expect(response.status).toBe(200);
      expect((jwt.decode(response.body.data.accessToken) as jwt.JwtPayload).sub).toBe(label === 'actor-a' ? ids.actorA : label === 'actor-b' ? ids.actorB : ids.limited);
      return response.body.data.accessToken;
    };
    tokenA = await login('actor-a'); tokenB = await login('actor-b'); limitedToken = await login('limited');
  });

  afterAll(async () => { await manager.close(); });

  it('creates tenant-owned staff, a primary outlet assignment and audit atomically', async () => {
    const response = await request(app).post('/api/v1/workforce/staff').set(headers(tenantA, tokenA)).send(createPayload(ids.staffA));
    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({ userId: ids.staffA, employeeNumber: 'EMP-000001', restaurantId: tenantA.restaurantId });
    expect((await request(app).get(`/api/v1/workforce/staff/${response.body.data.id}/outlets`).set(headers(tenantA, tokenA))).body.data).toHaveLength(1);
    expect(await AuditLogModel.count({ where: { domain: 'WORKFORCE', resourceType: 'STAFF_PROFILE', resourceId: response.body.data.id, actorUserId: ids.actorA } })).toBe(1);
    const list = await request(app).get('/api/v1/workforce/staff').set(headers(tenantA, tokenA));
    expect(list.body.data[0].passwordHash).toBeUndefined();
    expect(list.body.data[0].phone).toBeUndefined();
  });

  it('updates and removes only secondary outlet assignments with tenant and capability enforcement', async () => {
    const auth = headers(tenantA, tokenA);
    const profileId = (await request(app).get('/api/v1/workforce/staff').set(auth).query({ employeeNumber: 'EMP-000001' })).body.data[0].id as string;
    const primary = (await request(app).get(`/api/v1/workforce/staff/${profileId}/outlets`).set(auth)).body.data[0];
    expect(primary.isPrimary).toBe(true);
    const primaryPath = `/api/v1/workforce/staff/${profileId}/outlets/${primary.id}`;
    expect((await request(app).patch(primaryPath).set(auth).send({ status: 'INACTIVE' })).status).toBe(409);
    expect((await request(app).patch(primaryPath).set(auth).send({ isPrimary: false })).status).toBe(409);
    expect((await request(app).delete(primaryPath).set(auth)).status).toBe(409);

    const created = await request(app).post(`/api/v1/workforce/staff/${profileId}/outlets`).set(auth)
      .send({ outletId: tenantAOutlet2, startDate: '2026-10-02' });
    expect(created.status).toBe(201);
    const secondaryPath = `/api/v1/workforce/staff/${profileId}/outlets/${created.body.data.id}`;
    expect((await request(app).patch(secondaryPath).set(auth).send({ endDate: '2026-10-01' })).status).toBe(400);
    expect((await request(app).patch(secondaryPath).set(auth).send({ isPrimary: true })).status).toBe(409);
    const updated = await request(app).patch(secondaryPath).set(auth).send({ endDate: '2026-10-31' });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({ endDate: '2026-10-31', isPrimary: false });
    expect((await request(app).get(`/api/v1/workforce/staff/${profileId}/outlets`).set(auth)).body.data)
      .toEqual(expect.arrayContaining([expect.objectContaining({ id: created.body.data.id, endDate: '2026-10-31' })]));
    const persisted = await workforceModels(manager.connect()!).outlets.findByPk(created.body.data.id);
    expect(persisted?.get('endDate')).toBe('2026-10-31');

    expect((await request(app).post(`/api/v1/workforce/staff/${profileId}/outlets`).set(auth)
      .send({ outletId: tenantB.outletId, startDate: '2026-10-02' })).status).toBe(404);
    expect((await request(app).patch(secondaryPath).set(headers(tenantB, tokenB)).send({ endDate: '2026-10-31' })).status).toBe(404);
    expect((await request(app).patch(secondaryPath).set(headers(tenantA, limitedToken)).send({ endDate: '2026-10-31' })).status).toBe(403);
    expect((await request(app).delete(secondaryPath).set(headers(tenantA, limitedToken))).status).toBe(403);

    const removed = await request(app).delete(secondaryPath).set(auth);
    expect(removed.status).toBe(200);
    expect(removed.body.data.status).toBe('INACTIVE');
    expect((await request(app).get(`/api/v1/workforce/staff/${profileId}/outlets`).set(auth)).body.data)
      .toEqual(expect.arrayContaining([expect.objectContaining({ id: created.body.data.id, status: 'INACTIVE' })]));
    const removedPersisted = await workforceModels(manager.connect()!).outlets.findByPk(created.body.data.id);
    expect(removedPersisted?.get('status')).toBe('INACTIVE');
  });

  it('rejects cross-tenant inputs, missing capability and unauthorized reads', async () => {
    expect((await request(app).post('/api/v1/workforce/staff').set(headers(tenantA, tokenA)).send(createPayload(ids.actorB))).status).toBe(404);
    expect((await request(app).post('/api/v1/workforce/staff').set(headers(tenantA, tokenA)).send(createPayload(ids.staffB, tenantB.outletId))).status).toBe(404);
    expect((await request(app).post('/api/v1/workforce/staff').set(headers(tenantA, limitedToken)).send(createPayload(ids.staffB))).status).toBe(403);
    expect((await request(app).get('/api/v1/workforce/staff').set({ 'x-restaurant-id': tenantA.restaurantId })).status).toBe(401);
    expect((await request(app).get('/api/v1/workforce/staff').set(headers(tenantB, tokenB))).body.data).toHaveLength(0);
  });

  it('does not cache authorization or tenant context snapshots', async () => {
    const contextOptions = await request(app).get('/api/v1/auth/context-options').set(headers(tenantA, tokenA));
    expect(contextOptions.status).toBe(200);
    expect(contextOptions.headers['cache-control']).toContain('no-store');
    expect((await request(app).get('/api/v1/auth/context-options')
      .set(headers(tenantA, tokenA))
      .set('If-None-Match', contextOptions.headers['etag'])).status).toBe(200);
    const capabilities = await request(app).get('/api/v1/auth/capabilities')
      .set(headers(tenantA, tokenA))
      .query({ scopeType: 'RESTAURANT', scopeId: tenantA.restaurantId });
    expect(capabilities.status).toBe(200);
    expect(capabilities.headers['cache-control']).toContain('no-store');
    expect((await request(app).get('/api/v1/auth/capabilities')
      .set(headers(tenantA, tokenA))
      .query({ scopeType: 'RESTAURANT', scopeId: tenantA.restaurantId })
      .set('If-None-Match', capabilities.headers['etag'])).status).toBe(200);
  });

  it('allocates ten distinct numbers under concurrent HTTP requests', async () => {
    const newcomers = await Promise.all(Array.from({ length: 10 }, async (_value, index) => {
      const userId = randomUUID();
      await UserModel.create({ id: userId, organizationId: tenantA.organizationId, email: `wf-concurrent-${index}@example.com`, firstName: `Concurrent${index}`, lastName: 'Worker', displayName: null, phone: null, passwordHash: null, status: 'ACTIVE' });
      return userId;
    }));
    const responses = await Promise.all(newcomers.map((userId) => request(app).post('/api/v1/workforce/staff').set(headers(tenantA, tokenA)).send(createPayload(userId))));
    expect(responses.map((response) => response.status)).toEqual(Array(10).fill(201));
    expect(new Set(responses.map((response) => response.body.data.employeeNumber)).size).toBe(10);
  });

  it('snapshots an overnight shift and rejects ten overlapping assignments', async () => {
    const auth = headers(tenantA, tokenA);
    const staffList = await request(app).get('/api/v1/workforce/staff').set(auth).query({ employeeNumber: 'EMP-000001' });
    const staffProfileId = staffList.body.data[0].id as string;
    const shift = await request(app).post('/api/v1/workforce/shifts').set(auth).send({ name: 'Night', code: 'NIGHT', startTime: '22:00', endTime: '06:00', crossesMidnight: true, breakDurationMinutes: 30 });
    expect(shift.status).toBe(201);
    const input = { staffProfileId, outletId: tenantA.outletId, shiftDefinitionId: shift.body.data.id, workDate: '2026-10-01' };
    const shiftKey = randomUUID();
    const first = await request(app).post('/api/v1/workforce/shift-assignments').set(auth).set('Idempotency-Key', shiftKey).send(input);
    expect(first.body.error).toBeUndefined();
    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({ scheduledStartAt: '2026-10-01T22:00:00.000Z', scheduledEndAt: '2026-10-02T06:00:00.000Z' });
    expect((await request(app).post('/api/v1/workforce/shift-assignments').set(auth).set('Idempotency-Key', shiftKey).send(input)).body.data.id).toBe(first.body.data.id);
    expect((await request(app).post('/api/v1/workforce/shift-assignments').set(auth).set('Idempotency-Key', shiftKey).send({ ...input, workDate: '2026-10-02' })).status).toBe(409);
    expect((await request(app).patch(`/api/v1/workforce/shifts/${shift.body.data.id}`).set(auth).send({ startTime: '23:00', endTime: '07:00' })).status).toBe(200);
    expect((await request(app).get(`/api/v1/workforce/shift-assignments/${first.body.data.id}`).set(auth)).body.data.scheduledStartAt).toBe('2026-10-01T22:00:00.000Z');
    const attempts = await Promise.all(Array.from({ length: 10 }, () => request(app).post('/api/v1/workforce/shift-assignments').set(auth).set('Idempotency-Key', randomUUID()).send({ ...input, workDate: '2026-10-03' })));
    expect(attempts.filter((response) => response.status === 201)).toHaveLength(1);
    expect(attempts.map((response) => response.status).sort()).toEqual([201, ...Array(9).fill(409)]);
    const concurrentKey = randomUUID();
    const replays = await Promise.all(Array.from({ length: 10 }, () => request(app).post('/api/v1/workforce/shift-assignments').set(auth).set('Idempotency-Key', concurrentKey).send({ ...input, workDate: '2026-10-04' })));
    expect(replays.map((response) => response.status)).toEqual(Array(10).fill(201));
    expect(new Set(replays.map((response) => response.body.data.id)).size).toBe(1);
    expect((await request(app).post(`/api/v1/workforce/shift-assignments/${first.body.data.id}/confirm`).set(auth)).body.data.status).toBe('CONFIRMED');
    expect((await request(app).post('/api/v1/workforce/shift-assignments').set(auth).set('Idempotency-Key', shiftKey).send(input)).body.data.status).toBe('SCHEDULED');
  });

  it('checks in, tracks breaks, checks out, and records a correction with independent audit', async () => {
    const auth = headers(tenantA, tokenA);
    const profileId = (await request(app).get('/api/v1/workforce/staff').set(auth).query({ employeeNumber: 'EMP-000001' })).body.data[0].id as string;
    const shiftId = (await request(app).get('/api/v1/workforce/shift-assignments').set(auth).query({ staffId: profileId, dateFrom: '2026-10-01', dateTo: '2026-10-01' })).body.data[0].id as string;
    const input = { staffProfileId: profileId, outletId: tenantA.outletId, shiftAssignmentId: shiftId, source: 'ADMIN', checkInAt: '2026-10-01T22:07:00.000Z' };
    const checkInKey = randomUUID();
    const checkIn = await request(app).post('/api/v1/workforce/attendance/check-in').set(auth).set('Idempotency-Key', checkInKey).send(input);
    expect(checkIn.status).toBe(201);
    expect(checkIn.body.data.lateMinutes).toBe(7);
    expect(checkIn.body.data.scheduledMinutes).toBe(480);
    const attendanceId = checkIn.body.data.id as string;
    expect((await request(app).post('/api/v1/workforce/attendance/check-in').set(auth).set('Idempotency-Key', checkInKey).send(input)).body.data.id).toBe(attendanceId);
    expect((await request(app).post('/api/v1/workforce/attendance/check-in').set(auth).set('Idempotency-Key', checkInKey).send({ ...input, checkInAt: '2026-10-01T22:08:00.000Z' })).status).toBe(409);
    const breakStartKey = randomUUID();
    const startBody = { type: 'MEAL', breakStartAt: '2026-10-01T23:00:00.000Z' };
    const breakStart = await request(app).post(`/api/v1/workforce/attendance/${attendanceId}/breaks/start`).set(auth).set('Idempotency-Key', breakStartKey).send(startBody);
    expect(breakStart.status).toBe(201);
    expect((await request(app).post(`/api/v1/workforce/attendance/${attendanceId}/breaks/start`).set(auth).set('Idempotency-Key', breakStartKey).send(startBody)).body.data.id).toBe(breakStart.body.data.id);
    expect((await request(app).post(`/api/v1/workforce/attendance/${attendanceId}/breaks/start`).set(auth).set('Idempotency-Key', randomUUID()).send({ type: 'REST', breakStartAt: '2026-10-01T23:10:00.000Z' })).status).toBe(409);
    const checkoutBody = { attendanceId, checkOutAt: '2026-10-02T06:30:00.000Z' };
    expect((await request(app).post('/api/v1/workforce/attendance/check-out').set(auth).set('Idempotency-Key', randomUUID()).send(checkoutBody)).status).toBe(409);
    const breakEndKey = randomUUID();
    const endBody = { breakEndAt: '2026-10-01T23:20:00.000Z' };
    const breakEnd = await request(app).post(`/api/v1/workforce/attendance/${attendanceId}/breaks/${breakStart.body.data.id}/end`).set(auth).set('Idempotency-Key', breakEndKey).send(endBody);
    expect(breakEnd.status).toBe(200);
    expect(breakEnd.body.data.durationMinutes).toBe(20);
    expect((await request(app).post(`/api/v1/workforce/attendance/${attendanceId}/breaks/${breakStart.body.data.id}/end`).set(auth).set('Idempotency-Key', breakEndKey).send(endBody)).body.data.id).toBe(breakEnd.body.data.id);
    expect((await request(app).post(`/api/v1/workforce/attendance/${attendanceId}/breaks/start`).set(auth).set('Idempotency-Key', randomUUID()).send({ type: 'REST', breakStartAt: '2026-10-01T23:10:00.000Z' })).status).toBe(409);
    const checkoutKey = randomUUID();
    const checkout = await request(app).post('/api/v1/workforce/attendance/check-out').set(auth).set('Idempotency-Key', checkoutKey).send(checkoutBody);
    expect(checkout.status).toBe(200);
    expect(checkout.body.data).toMatchObject({ workedMinutes: 483, totalBreakMinutes: 20, lateMinutes: 7, overtimeMinutes: 3, status: 'LATE' });
    expect((await request(app).post('/api/v1/workforce/attendance/check-out').set(auth).set('Idempotency-Key', checkoutKey).send(checkoutBody)).body.data.id).toBe(attendanceId);
    expect((await request(app).post(`/api/v1/workforce/attendance/${attendanceId}/breaks/start`).set(auth).set('Idempotency-Key', randomUUID()).send({ type: 'MEAL' })).status).toBe(409);
    const correction = await request(app).patch(`/api/v1/workforce/attendance/${attendanceId}/correction`).set(auth).send({ reason: 'Verified timecard correction', checkOutAt: '2026-10-02T06:20:00.000Z' });
    expect(correction.status).toBe(200);
    expect(correction.body.data).toMatchObject({ status: 'CORRECTED', workedMinutes: 473, overtimeMinutes: 0 });
    expect((await request(app).get(`/api/v1/workforce/attendance/${attendanceId}`).set(auth)).body.data.scheduledMinutes).toBe(480);
    expect((await request(app).post('/api/v1/workforce/attendance/check-out').set(auth).set('Idempotency-Key', checkoutKey).send(checkoutBody)).body.data).toMatchObject({ status: 'LATE', workedMinutes: 483 });
    expect((await request(app).patch(`/api/v1/workforce/attendance/${attendanceId}/correction`).set(auth).send({ reason: 'Invalid reversal', checkOutAt: '2026-10-01T21:00:00.000Z' })).status).toBe(400);
    const models = workforceModels(manager.connect()!);
    expect(await models.corrections.count({ where: { attendanceRecordId: attendanceId, actorUserId: ids.actorA } })).toBe(1);
    expect(await AuditLogModel.count({ where: { domain: 'WORKFORCE', resourceType: 'ATTENDANCE_CORRECTION', resourceId: attendanceId } })).toBe(1);
  });

  it('accepts only one of ten concurrent independent-key check-ins for the same staff', async () => {
    const auth = headers(tenantA, tokenA);
    const staffProfileId = (await request(app).get('/api/v1/workforce/staff').set(auth).query({ employeeNumber: 'EMP-000001' })).body.data[0].id as string;
    const input = { staffProfileId, outletId: tenantA.outletId, source: 'ADMIN', checkInAt: '2026-10-04T09:00:00.000Z' };
    const attempts = await Promise.all(Array.from({ length: 10 }, () => request(app).post('/api/v1/workforce/attendance/check-in').set(auth).set('Idempotency-Key', randomUUID()).send(input)));
    expect(attempts.filter((response) => response.status === 201)).toHaveLength(1);
    expect(attempts.filter((response) => response.status === 409)).toHaveLength(9);
    expect((await request(app).get('/api/v1/workforce/attendance').set(auth).query({ staffId: staffProfileId })).body.data.filter((row: { checkOutAt: string | null }) => !row.checkOutAt)).toHaveLength(1);
  });

  it('replays ten concurrent same-key check-ins and accepts ten independent staff', async () => {
    const auth = headers(tenantA, tokenA);
    const profile = await request(app).post('/api/v1/workforce/staff').set(auth).send(createPayload(ids.staffB));
    expect(profile.status).toBe(201);
    const key = randomUUID();
    const body = { staffProfileId: profile.body.data.id, outletId: tenantA.outletId, source: 'ADMIN', checkInAt: '2026-10-05T09:00:00.000Z' };
    const replay = await Promise.all(Array.from({ length: 10 }, () => request(app).post('/api/v1/workforce/attendance/check-in').set(auth).set('Idempotency-Key', key).send(body)));
    expect(replay.map((response) => response.status)).toEqual(Array(10).fill(201));
    expect(new Set(replay.map((response) => response.body.data.id)).size).toBe(1);
    const profiles = (await request(app).get('/api/v1/workforce/staff').set(auth).query({ pageSize: 100 })).body.data as Array<{ id: string; userId: string }>;
    const excludedUserIds: string[] = [ids.staffA, ids.staffB];
    const otherStaff = profiles.filter((item) => !excludedUserIds.includes(item.userId));
    expect(otherStaff).toHaveLength(10);
    const independent = await Promise.all(otherStaff.map((item) => request(app).post('/api/v1/workforce/attendance/check-in').set(auth).set('Idempotency-Key', randomUUID()).send({ staffProfileId: item.id, outletId: tenantA.outletId, source: 'ADMIN', checkInAt: '2026-10-06T09:00:00.000Z' })));
    expect(independent.map((response) => response.status)).toEqual(Array(10).fill(201));
    expect(new Set(independent.map((response) => response.body.data.id)).size).toBe(10);
  });

  it('manages operational catalog and availability without granting application roles', async () => {
    const auth = headers(tenantA, tokenA);
    const profileId = (await request(app).get('/api/v1/workforce/staff').set(auth).query({ employeeNumber: 'EMP-000001' })).body.data[0].id as string;
    const department = await request(app).post('/api/v1/workforce/departments').set(auth).send({ code: 'KITCHEN', name: 'Kitchen' });
    const jobTitle = await request(app).post('/api/v1/workforce/job-titles').set(auth).send({ code: 'CHEF', name: 'Chef' });
    expect(department.status).toBe(201);
    expect(jobTitle.status).toBe(201);
    expect((await request(app).get('/api/v1/workforce/departments').set(auth)).body.data.some((item: { id: string }) => item.id === department.body.data.id)).toBe(true);
    expect((await request(app).get('/api/v1/workforce/job-titles').set(auth)).body.data.some((item: { id: string }) => item.id === jobTitle.body.data.id)).toBe(true);
    expect((await request(app).patch(`/api/v1/workforce/departments/${department.body.data.id}`).set(auth).send({ name: 'Main Kitchen' })).body.data.name).toBe('Main Kitchen');
    expect((await request(app).patch(`/api/v1/workforce/job-titles/${jobTitle.body.data.id}`).set(auth).send({ name: 'Executive Chef' })).body.data.name).toBe('Executive Chef');
    expect(await UserRoleAssignmentModel.count({ where: { userId: ids.staffA } })).toBe(0);
    const updated = await request(app).patch(`/api/v1/workforce/staff/${profileId}`).set(auth).send({ departmentId: department.body.data.id, jobTitleId: jobTitle.body.data.id });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({ departmentId: department.body.data.id, jobTitleId: jobTitle.body.data.id });
    const available = await request(app).post(`/api/v1/workforce/staff/${profileId}/availability`).set(auth).send({ dayOfWeek: 1, availableFrom: '09:00', availableTo: '17:00', isAvailable: true, effectiveFrom: '2026-10-01' });
    expect(available.status).toBe(201);
    expect((await request(app).get(`/api/v1/workforce/staff/${profileId}/availability`).set(auth)).body.data).toHaveLength(1);
    expect((await request(app).patch(`/api/v1/workforce/staff/${profileId}/availability/${available.body.data.id}`).set(auth).send({ isAvailable: false })).status).toBe(200);
    expect((await request(app).delete(`/api/v1/workforce/staff/${profileId}/availability/${available.body.data.id}`).set(auth)).status).toBe(200);
    expect((await request(app).post(`/api/v1/workforce/staff/${profileId}/deactivate`).set(auth)).body.data.employmentStatus).toBe('INACTIVE');
    expect((await request(app).post(`/api/v1/workforce/staff/${profileId}/reactivate`).set(auth)).body.data.employmentStatus).toBe('ACTIVE');
    expect((await request(app).delete(`/api/v1/workforce/departments/${department.body.data.id}`).set(auth)).status).toBe(200);
    expect((await request(app).delete(`/api/v1/workforce/job-titles/${jobTitle.body.data.id}`).set(auth)).status).toBe(200);
    expect((await request(app).get('/api/v1/workforce/staff').set(headers(tenantB, tokenB))).body.data).toHaveLength(0);
  });

  it('denies invalid authentication, unrelated capability and cross-tenant context overrides', async () => {
    const path = '/api/v1/workforce/staff';
    for (const authorization of [undefined, 'Bearer', 'Bearer invalid.token.value']) {
      const requestBuilder = request(app).get(path).set('x-restaurant-id', tenantA.restaurantId);
      if (authorization) requestBuilder.set('Authorization', authorization);
      const response = await requestBuilder;
      expect(response.status).toBe(401);
      expect(response.body.requestId).toBeTruthy();
    }
    const expired = jwt.sign({ tokenType: 'access', organizationId: tenantA.organizationId, sessionId: randomUUID() }, config().auth.accessSecret, { subject: ids.actorA, expiresIn: '-1s', issuer: config().auth.issuer, audience: config().auth.audience });
    expect((await request(app).get(path).set(headers(tenantA, expired))).status).toBe(401);
    expect((await request(app).get(path).set(headers(tenantA, limitedToken))).status).toBe(403);
    expect((await request(app).get(path).set({ ...headers(tenantA, tokenA), 'x-restaurant-id': tenantB.restaurantId })).status).toBe(403);
    expect((await request(app).get(path).set({ ...headers(tenantA, tokenA), 'x-organization-id': tenantB.organizationId })).status).toBe(403);
    expect((await request(app).get(path).set({ ...headers(tenantA, tokenA), 'x-workspace-id': tenantB.workspaceId })).status).toBe(403);
    const inactiveId = randomUUID();
    await UserModel.create({ id: inactiveId, organizationId: tenantA.organizationId, email: `wf-inactive-${inactiveId}@example.com`, firstName: 'Inactive', lastName: 'Worker', displayName: null, phone: null, passwordHash: await bcrypt.hash('Workforce039Pass!', 10), status: 'ACTIVE' });
    const inactiveLogin = await request(app).post('/api/v1/auth/login').send({ email: `wf-inactive-${inactiveId}@example.com`, password: 'Workforce039Pass!' });
    expect(inactiveLogin.status).toBe(200);
    await UserModel.update({ status: 'INACTIVE' }, { where: { id: inactiveId } });
    expect((await request(app).get(path).set(headers(tenantA, inactiveLogin.body.data.accessToken))).status).toBe(403);
    expect((await request(app).get(path).set(headers(tenantA, tokenA)).query({ restaurantId: tenantB.restaurantId })).status).toBe(400);
    expect((await request(app).post(path).set(headers(tenantA, tokenA)).send({ ...createPayload(ids.staffB), restaurantId: tenantB.restaurantId })).status).toBe(400);
  });

  it('enforces centralized capabilities across the main Workforce route families', async () => {
    const staffProfileId = (await request(app).get('/api/v1/workforce/staff').set(headers(tenantA, tokenA)).query({ employeeNumber: 'EMP-000001' })).body.data[0].id as string;
    const assignmentId = (await request(app).get('/api/v1/workforce/shift-assignments').set(headers(tenantA, tokenA))).body.data[0].id as string;
    const attendanceId = (await request(app).get('/api/v1/workforce/attendance').set(headers(tenantA, tokenA))).body.data[0].id as string;
    const shiftId = (await request(app).get('/api/v1/workforce/shifts').set(headers(tenantA, tokenA))).body.data[0].id as string;
    const routes: Array<{ method: 'get' | 'post' | 'patch'; path: string; body?: Record<string, unknown> }> = [
      { method: 'get', path: '/api/v1/workforce/staff' }, { method: 'post', path: '/api/v1/workforce/staff', body: createPayload(ids.staffB) },
      { method: 'get', path: `/api/v1/workforce/staff/${staffProfileId}/outlets` }, { method: 'post', path: `/api/v1/workforce/staff/${staffProfileId}/outlets`, body: { outletId: tenantA.outletId, startDate: '2026-10-01' } },
      { method: 'get', path: '/api/v1/workforce/departments' }, { method: 'post', path: '/api/v1/workforce/departments', body: { code: 'DENIED', name: 'Denied' } },
      { method: 'get', path: '/api/v1/workforce/job-titles' }, { method: 'post', path: '/api/v1/workforce/job-titles', body: { code: 'DENIED', name: 'Denied' } },
      { method: 'get', path: '/api/v1/workforce/shifts' }, { method: 'post', path: '/api/v1/workforce/shifts', body: { name: 'Denied', code: 'DENIED', startTime: '09:00', endTime: '17:00', crossesMidnight: false } },
      { method: 'get', path: '/api/v1/workforce/shift-assignments' }, { method: 'post', path: '/api/v1/workforce/shift-assignments', body: { staffProfileId, shiftDefinitionId: shiftId, outletId: tenantA.outletId, workDate: '2026-10-12' } },
      { method: 'get', path: `/api/v1/workforce/shift-assignments/${assignmentId}` }, { method: 'get', path: '/api/v1/workforce/attendance' },
      { method: 'post', path: '/api/v1/workforce/attendance/check-in', body: { staffProfileId, outletId: tenantA.outletId, source: 'ADMIN' } },
      { method: 'post', path: '/api/v1/workforce/attendance/check-out', body: { attendanceId } },
      { method: 'patch', path: `/api/v1/workforce/attendance/${attendanceId}/correction`, body: { reason: 'Denied correction', totalBreakMinutes: 0 } },
      { method: 'get', path: `/api/v1/workforce/staff/${staffProfileId}/availability` },
    ];
    const models = workforceModels(manager.connect()!);
    const before = [await models.staff.count(), await models.assignments.count(), await models.attendance.count(), await models.idempotency.count()];
    for (const candidate of routes) {
      const operation = request(app)[candidate.method](candidate.path).set(headers(tenantA, limitedToken)).set('Idempotency-Key', randomUUID());
      if (candidate.body) operation.send(candidate.body);
      const response = await operation;
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    }
    expect([await models.staff.count(), await models.assignments.count(), await models.attendance.count(), await models.idempotency.count()]).toEqual(before);
    expect(await AuditLogModel.count({ where: { domain: 'AUTHORIZATION', action: 'AUTHORIZATION_DENIED', status: 'DENIED' } })).toBeGreaterThanOrEqual(routes.length);
  });

  it('rolls back staff, assignment, attendance and audit/idempotency after controlled failures', async () => {
    const auth = headers(tenantA, tokenA);
    const models = workforceModels(manager.connect()!);
    const newUserId = randomUUID();
    await UserModel.create({ id: newUserId, organizationId: tenantA.organizationId, email: `wf-rollback-${newUserId}@example.com`, firstName: 'Rollback', lastName: 'Worker', displayName: null, phone: null, passwordHash: null, status: 'ACTIVE' });
    const staffCount = await models.staff.count({ where: { restaurantId: tenantA.restaurantId } });
    const counterBefore = await manager.connect()!.query<{ current_number: number }>('SELECT current_number FROM workforce_employee_number_counters WHERE restaurant_id = :restaurantId', { replacements: { restaurantId: tenantA.restaurantId }, type: QueryTypes.SELECT });
    const outletCount = await models.outlets.count({ where: { restaurantId: tenantA.restaurantId } });
    const auditCount = await AuditLogModel.count({ where: { domain: 'WORKFORCE', restaurantId: tenantA.restaurantId, status: 'SUCCESS' } });
    process.env.WORKFORCE_FORCE_FAILURE = 'staff-create';
    let failure: request.Response;
    try { failure = await request(app).post('/api/v1/workforce/staff').set(auth).send(createPayload(newUserId)); }
    finally { delete process.env.WORKFORCE_FORCE_FAILURE; }
    expect(failure!.status).toBe(503);
    expect(await models.staff.count({ where: { restaurantId: tenantA.restaurantId } })).toBe(staffCount);
    const counterAfter = await manager.connect()!.query<{ current_number: number }>('SELECT current_number FROM workforce_employee_number_counters WHERE restaurant_id = :restaurantId', { replacements: { restaurantId: tenantA.restaurantId }, type: QueryTypes.SELECT });
    expect(counterAfter[0].current_number).toBe(counterBefore[0].current_number);
    expect(await models.outlets.count({ where: { restaurantId: tenantA.restaurantId } })).toBe(outletCount);
    expect(await AuditLogModel.count({ where: { domain: 'WORKFORCE', restaurantId: tenantA.restaurantId, status: 'SUCCESS' } })).toBe(auditCount);
    const created = await request(app).post('/api/v1/workforce/staff').set(auth).send(createPayload(newUserId));
    expect(created.status).toBe(201);
    expect(created.body.data.employeeNumber).toBe(`EMP-${String(Number(counterBefore[0].current_number) + 1).padStart(6, '0')}`);
    const profileId = created.body.data.id as string;
    const shiftId = (await request(app).get('/api/v1/workforce/shifts').set(auth)).body.data[0].id as string;
    const assignmentCount = await models.assignments.count({ where: { restaurantId: tenantA.restaurantId } });
    const assignmentKey = randomUUID();
    process.env.WORKFORCE_FORCE_FAILURE = 'shift-assignment';
    try { failure = await request(app).post('/api/v1/workforce/shift-assignments').set(auth).set('Idempotency-Key', assignmentKey).send({ staffProfileId: profileId, outletId: tenantA.outletId, shiftDefinitionId: shiftId, workDate: '2026-10-08' }); }
    finally { delete process.env.WORKFORCE_FORCE_FAILURE; }
    expect(failure!.status).toBe(503);
    expect(await models.assignments.count({ where: { restaurantId: tenantA.restaurantId } })).toBe(assignmentCount);
    expect(await models.idempotency.count({ where: { restaurantId: tenantA.restaurantId, idempotencyKey: assignmentKey } })).toBe(0);
    const attendanceCount = await models.attendance.count({ where: { restaurantId: tenantA.restaurantId } });
    const key = randomUUID();
    const body = { staffProfileId: profileId, outletId: tenantA.outletId, source: 'ADMIN', checkInAt: '2026-10-08T23:00:00.000Z' };
    process.env.WORKFORCE_FORCE_FAILURE = 'check-in';
    try { failure = await request(app).post('/api/v1/workforce/attendance/check-in').set(auth).set('Idempotency-Key', key).send(body); }
    finally { delete process.env.WORKFORCE_FORCE_FAILURE; }
    expect(failure!.status).toBe(503);
    expect(await models.attendance.count({ where: { restaurantId: tenantA.restaurantId } })).toBe(attendanceCount);
    expect(await models.idempotency.count({ where: { restaurantId: tenantA.restaurantId, idempotencyKey: key } })).toBe(0);
    const recovered = await request(app).post('/api/v1/workforce/attendance/check-in').set(auth).set('Idempotency-Key', key).send(body);
    expect(recovered.status).toBe(201);
    const checkoutKey = randomUUID();
    const checkout = { attendanceId: recovered.body.data.id, checkOutAt: '2026-10-09T07:00:00.000Z' };
    process.env.WORKFORCE_FORCE_FAILURE = 'check-out';
    try { failure = await request(app).post('/api/v1/workforce/attendance/check-out').set(auth).set('Idempotency-Key', checkoutKey).send(checkout); }
    finally { delete process.env.WORKFORCE_FORCE_FAILURE; }
    expect(failure!.status).toBe(503);
    expect((await models.attendance.findByPk(recovered.body.data.id))?.get('checkOutAt')).toBeNull();
    expect(await models.idempotency.count({ where: { restaurantId: tenantA.restaurantId, idempotencyKey: checkoutKey } })).toBe(0);
    expect(await AuditLogModel.count({ where: { domain: 'WORKFORCE', resourceType: 'ATTENDANCE_CHECK_OUT', resourceId: recovered.body.data.id } })).toBe(0);
  });

  it('rejects invalid shifts and conflicting or foreign outlet assignments', async () => {
    const auth = headers(tenantA, tokenA);
    const profileId = (await request(app).get('/api/v1/workforce/staff').set(auth).query({ employeeNumber: 'EMP-000001' })).body.data[0].id as string;
    expect((await request(app).post('/api/v1/workforce/shifts').set(auth).send({ name: 'Invalid', code: 'INVALID', startTime: '25:00', endTime: '06:00', crossesMidnight: true })).status).toBe(400);
    expect((await request(app).post('/api/v1/workforce/shifts').set(auth).send({ name: 'Invalid', code: 'INVALID', startTime: '22:00', endTime: '06:00', crossesMidnight: false })).status).toBe(400);
    expect((await request(app).post('/api/v1/workforce/shifts').set(auth).send({ name: 'Duplicate Night', code: 'NIGHT', startTime: '20:00', endTime: '04:00', crossesMidnight: true })).status).toBe(409);
    expect((await request(app).post(`/api/v1/workforce/staff/${profileId}/outlets`).set(auth).send({ outletId: tenantB.outletId, startDate: '2026-10-01' })).status).toBe(404);
    expect((await request(app).post(`/api/v1/workforce/staff/${profileId}/outlets`).set(auth).send({ outletId: tenantA.outletId, startDate: '2026-10-01' })).status).toBe(409);
    const assignments = (await request(app).get(`/api/v1/workforce/staff/${profileId}/outlets`).set(auth)).body.data;
    const primary = assignments.find((assignment: { isPrimary: boolean }) => assignment.isPrimary);
    expect(primary).toBeDefined();
    expect((await request(app).patch(`/api/v1/workforce/staff/${profileId}/outlets/${primary.id}`).set(auth).send({ isPrimary: false })).status).toBe(409);
    expect((await request(app).delete(`/api/v1/workforce/staff/${profileId}/outlets/${primary.id}`).set(auth)).status).toBe(409);
    const shift = (await request(app).get('/api/v1/workforce/shifts').set(auth)).body.data[0];
    expect((await request(app).post(`/api/v1/workforce/shifts/${shift.id}/deactivate`).set(auth)).body.data.status).toBe('INACTIVE');
    expect((await request(app).post('/api/v1/workforce/shift-assignments').set(auth).set('Idempotency-Key', randomUUID()).send({ staffProfileId: profileId, outletId: tenantA.outletId, shiftDefinitionId: shift.id, workDate: '2026-10-15' })).status).toBe(409);
    const newShift = await request(app).post('/api/v1/workforce/shifts').set(auth).send({ name: 'Day', code: 'DAY', startTime: '09:00', endTime: '17:00', crossesMidnight: false });
    expect(newShift.status).toBe(201);
    const cancellation = await request(app).post('/api/v1/workforce/shift-assignments').set(auth).set('Idempotency-Key', randomUUID()).send({ staffProfileId: profileId, outletId: tenantA.outletId, shiftDefinitionId: newShift.body.data.id, workDate: '2026-10-18' });
    expect(cancellation.status).toBe(201);
    expect((await request(app).post(`/api/v1/workforce/shift-assignments/${cancellation.body.data.id}/cancel`).set(auth)).body.data.status).toBe('CANCELLED');
    expect((await request(app).post(`/api/v1/workforce/shift-assignments/${cancellation.body.data.id}/confirm`).set(auth)).status).toBe(409);
    const noShow = await request(app).post('/api/v1/workforce/shift-assignments').set(auth).set('Idempotency-Key', randomUUID()).send({ staffProfileId: profileId, outletId: tenantA.outletId, shiftDefinitionId: newShift.body.data.id, workDate: '2026-10-19' });
    expect(noShow.status).toBe(201);
    expect((await request(app).post(`/api/v1/workforce/shift-assignments/${noShow.body.data.id}/no-show`).set(auth)).body.data.status).toBe('NO_SHOW');
  });

  it('rolls back break start and break end with no orphan idempotency or successful audit', async () => {
    const auth = headers(tenantA, tokenA);
    const models = workforceModels(manager.connect()!);
    const profileId = (await request(app).get('/api/v1/workforce/staff').set(auth).query({ employeeNumber: 'EMP-000001' })).body.data[0].id as string;
    const record = (await request(app).get('/api/v1/workforce/attendance').set(auth).query({ staffId: profileId })).body.data.find((item: { checkOutAt: string | null }) => !item.checkOutAt);
    expect(record).toBeTruthy();
    const before = await models.breaks.count({ where: { attendanceRecordId: record.id } });
    const startKey = randomUUID();
    const startPath = `/api/v1/workforce/attendance/${record.id}/breaks/start`;
    const startBody = { type: 'REST', breakStartAt: '2026-10-04T10:00:00.000Z' };
    process.env.WORKFORCE_FORCE_FAILURE = 'break-start';
    let failure: request.Response;
    try { failure = await request(app).post(startPath).set(auth).set('Idempotency-Key', startKey).send(startBody); }
    finally { delete process.env.WORKFORCE_FORCE_FAILURE; }
    expect(failure!.status).toBe(503);
    expect(await models.breaks.count({ where: { attendanceRecordId: record.id } })).toBe(before);
    expect(await models.idempotency.count({ where: { idempotencyKey: startKey } })).toBe(0);
    const started = await request(app).post(startPath).set(auth).set('Idempotency-Key', startKey).send(startBody);
    expect(started.status).toBe(201);
    const endPath = `/api/v1/workforce/attendance/${record.id}/breaks/${started.body.data.id}/end`;
    const endKey = randomUUID();
    process.env.WORKFORCE_FORCE_FAILURE = 'break-end';
    try { failure = await request(app).post(endPath).set(auth).set('Idempotency-Key', endKey).send({ breakEndAt: '2026-10-04T10:15:00.000Z' }); }
    finally { delete process.env.WORKFORCE_FORCE_FAILURE; }
    expect(failure!.status).toBe(503);
    expect((await models.breaks.findByPk(started.body.data.id))?.get('breakEndAt')).toBeNull();
    expect(await models.idempotency.count({ where: { idempotencyKey: endKey } })).toBe(0);
    expect(await AuditLogModel.count({ where: { domain: 'WORKFORCE', resourceType: 'ATTENDANCE_BREAK_END', resourceId: started.body.data.id } })).toBe(0);
    expect((await request(app).post(endPath).set(auth).set('Idempotency-Key', endKey).send({ breakEndAt: '2026-10-04T10:15:00.000Z' })).status).toBe(200);
  });

  it('stores outlet-local shift times as UTC snapshots and uses the local attendance date', async () => {
    const auth = headers(tenantA, tokenA);
    const outletId = randomUUID();
    await OutletModel.create({ id: outletId, restaurantId: tenantA.restaurantId, name: 'Workforce Kolkata Outlet', code: 'WF-KOLKATA', addressLine1: '2 Test Street', addressLine2: null, city: 'Kolkata', state: null, country: 'IN', postalCode: '700001', phone: null, email: null, status: 'ACTIVE', timezone: 'Asia/Kolkata', currency: 'INR' });
    const userId = randomUUID();
    await UserModel.create({ id: userId, organizationId: tenantA.organizationId, email: `wf-tz-${userId}@example.com`, firstName: 'Timezone', lastName: 'Worker', displayName: null, phone: null, passwordHash: null, status: 'ACTIVE' });
    const member = await request(app).post('/api/v1/workforce/staff').set(auth).send(createPayload(userId));
    expect(member.status).toBe(201);
    const secondary = await request(app).post(`/api/v1/workforce/staff/${member.body.data.id}/outlets`).set(auth).send({ outletId, startDate: '2026-10-01' });
    expect(secondary.status).toBe(201);
    const shift = await request(app).post('/api/v1/workforce/shifts').set(auth).send({ outletId, name: 'Kolkata Morning', code: 'KOLKATA_MORNING', startTime: '09:00', endTime: '17:00', crossesMidnight: false });
    expect(shift.status).toBe(201);
    const assignment = await request(app).post('/api/v1/workforce/shift-assignments').set(auth).set('Idempotency-Key', randomUUID()).send({ staffProfileId: member.body.data.id, outletId, shiftDefinitionId: shift.body.data.id, workDate: '2026-10-11' });
    expect(assignment.status).toBe(201);
    expect(assignment.body.data).toMatchObject({ scheduledStartAt: '2026-10-11T03:30:00.000Z', scheduledEndAt: '2026-10-11T11:30:00.000Z' });
    const checkIn = await request(app).post('/api/v1/workforce/attendance/check-in').set(auth).set('Idempotency-Key', randomUUID()).send({ staffProfileId: member.body.data.id, outletId, source: 'ADMIN', checkInAt: '2026-10-10T18:40:00.000Z' });
    expect(checkIn.status).toBe(201);
    expect(checkIn.body.data.attendanceDate).toBe('2026-10-11');
    const otherOutletHeaders = { ...auth, 'x-outlet-id': tenantA.outletId };
    expect((await request(app).get('/api/v1/workforce/attendance').set(otherOutletHeaders).query({ outletId })).status).toBe(404);
    expect((await request(app).get(`/api/v1/workforce/attendance/${checkIn.body.data.id}`).set(otherOutletHeaders)).status).toBe(404);
    expect((await request(app).post('/api/v1/workforce/attendance/check-out').set(otherOutletHeaders).set('Idempotency-Key', randomUUID()).send({ attendanceId: checkIn.body.data.id, checkOutAt: '2026-10-11T12:00:00.000Z' })).status).toBe(404);
    expect((await request(app).patch(`/api/v1/workforce/staff/${member.body.data.id}/outlets/${secondary.body.data.id}`).set(auth).send({ endDate: '2026-10-12', status: 'INACTIVE' })).body.data.status).toBe('INACTIVE');
  });

  it('keeps STAFF-sourced timecards isolated from another attendance-capable user', async () => {
    const userId = randomUUID();
    await UserModel.create({ id: userId, organizationId: tenantA.organizationId, email: `wf-self-${userId}@example.com`, firstName: 'Self', lastName: 'Worker', displayName: null, phone: null, passwordHash: await bcrypt.hash('Workforce039Pass!', 10), status: 'ACTIVE' });
    const role = await RoleModel.create({ id: randomUUID(), organizationId: tenantA.organizationId, name: 'Workforce Self Service', code: `WF-SELF-${userId.slice(0, 8)}`, description: null, status: 'ACTIVE' });
    await UserRoleAssignmentModel.create({ userId, roleId: role.id, scopeType: 'RESTAURANT', scopeId: tenantA.restaurantId });
    const permissions = await PermissionModel.findAll({ where: { domain: 'workforce-attendance', action: ['CHECK_IN', 'CHECK_OUT', 'UPDATE'], scope: 'RESTAURANT' } });
    await RolePermissionModel.bulkCreate(permissions.map((permission) => ({ roleId: role.id, permissionId: permission.id })) as never[]);
    const member = await request(app).post('/api/v1/workforce/staff').set(headers(tenantA, tokenA)).send(createPayload(userId));
    expect(member.status).toBe(201);
    const login = await request(app).post('/api/v1/auth/login').send({ email: `wf-self-${userId}@example.com`, password: 'Workforce039Pass!' });
    expect(login.status).toBe(200);
    const self = headers(tenantA, login.body.data.accessToken);
    const input = { staffProfileId: member.body.data.id, outletId: tenantA.outletId, source: 'STAFF', checkInAt: '2026-10-20T09:00:00.000Z' };
    expect((await request(app).post('/api/v1/workforce/attendance/check-in').set(headers(tenantA, tokenA)).set('Idempotency-Key', randomUUID()).send(input)).status).toBe(403);
    const checkIn = await request(app).post('/api/v1/workforce/attendance/check-in').set(self).set('Idempotency-Key', randomUUID()).send(input);
    expect(checkIn.status).toBe(201);
    const checkout = { attendanceId: checkIn.body.data.id, checkOutAt: '2026-10-20T17:00:00.000Z' };
    expect((await request(app).post('/api/v1/workforce/attendance/check-out').set(headers(tenantA, tokenA)).set('Idempotency-Key', randomUUID()).send(checkout)).status).toBe(403);
    expect((await request(app).post('/api/v1/workforce/attendance/check-out').set(self).set('Idempotency-Key', randomUUID()).send(checkout)).status).toBe(200);
  });

  it('allows outlet-only attendance capability without widening to another outlet', async () => {
    const userId = randomUUID();
    const outletA2 = randomUUID();
    await OutletModel.create({ id: outletA2, restaurantId: tenantA.restaurantId, name: 'Workforce A2', code: `WF-A2-${outletA2.slice(0, 8)}`, addressLine1: '3 Test Street', addressLine2: null, city: 'Test', state: null, country: 'US', postalCode: '00001', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
    await UserModel.create({ id: userId, organizationId: tenantA.organizationId, email: `wf-outlet-${userId}@example.com`, firstName: 'Outlet', lastName: 'Worker', displayName: null, phone: null, passwordHash: await bcrypt.hash('Workforce039Pass!', 10), status: 'ACTIVE' });
    const role = await RoleModel.create({ id: randomUUID(), organizationId: tenantA.organizationId, name: 'Workforce Outlet A1', code: `WF-A1-${userId.slice(0, 8)}`, description: null, status: 'ACTIVE' });
    await UserRoleAssignmentModel.create({ userId, roleId: role.id, scopeType: 'OUTLET', scopeId: tenantA.outletId });
    const permissions = await PermissionModel.findAll({ where: { domain: 'workforce-attendance', action: ['READ', 'CHECK_IN', 'CHECK_OUT'], scope: 'OUTLET' } });
    await RolePermissionModel.bulkCreate(permissions.map((permission) => ({ roleId: role.id, permissionId: permission.id })) as never[]);
    const member = await request(app).post('/api/v1/workforce/staff').set(headers(tenantA, tokenA)).send(createPayload(userId));
    expect(member.status).toBe(201);
    const login = await request(app).post('/api/v1/auth/login').send({ email: `wf-outlet-${userId}@example.com`, password: 'Workforce039Pass!' });
    expect(login.status).toBe(200);
    const a1 = { ...headers(tenantA, login.body.data.accessToken), 'x-outlet-id': tenantA.outletId };
    const a2 = { ...a1, 'x-outlet-id': outletA2 };
    const input = { staffProfileId: member.body.data.id, outletId: tenantA.outletId, source: 'STAFF', checkInAt: '2026-10-21T09:00:00.000Z' };
    const checkIn = await request(app).post('/api/v1/workforce/attendance/check-in').set(a1).set('Idempotency-Key', randomUUID()).send(input);
    expect(checkIn.status).toBe(201);
    expect((await request(app).get('/api/v1/workforce/attendance').set(a1)).body.data.some((item: { id: string }) => item.id === checkIn.body.data.id)).toBe(true);
    expect((await request(app).get('/api/v1/workforce/attendance').set(a2)).status).toBe(403);
    expect((await request(app).get('/api/v1/workforce/attendance').set(a1).query({ outletId: outletA2 })).status).toBe(404);
    expect((await request(app).post('/api/v1/workforce/attendance/check-in').set(a1).set('Idempotency-Key', randomUUID()).send({ ...input, outletId: outletA2 })).status).toBe(403);
    expect((await request(app).post('/api/v1/workforce/attendance/check-out').set(a2).set('Idempotency-Key', randomUUID()).send({ attendanceId: checkIn.body.data.id })).status).toBe(403);
    expect((await request(app).post('/api/v1/workforce/attendance/check-out').set(a1).set('Idempotency-Key', randomUUID()).send({ attendanceId: checkIn.body.data.id, checkOutAt: '2026-10-21T17:00:00.000Z' })).status).toBe(200);
  });

  it('records non-clock attendance statuses without blocking a later real check-in', async () => {
    const auth = headers(tenantA, tokenA);
    const userId = randomUUID();
    await UserModel.create({ id: userId, organizationId: tenantA.organizationId, email: `wf-status-${userId}@example.com`, firstName: 'Status', lastName: 'Worker', displayName: null, phone: null, passwordHash: null, status: 'ACTIVE' });
    const member = await request(app).post('/api/v1/workforce/staff').set(auth).send(createPayload(userId));
    expect(member.status).toBe(201);
    const base = { staffProfileId: member.body.data.id, outletId: tenantA.outletId };
    for (const [index, status] of ['ABSENT', 'HALF_DAY', 'ON_LEAVE', 'OFF_DAY'].entries()) {
      const input = { ...base, attendanceDate: `2026-10-${String(22 + index).padStart(2, '0')}`, status };
      const idempotencyKey = randomUUID();
      const response = await request(app).post('/api/v1/workforce/attendance/status').set(auth).set('Idempotency-Key', idempotencyKey).send(input);
      expect(response.status).toBe(201);
      expect(response.body.data).toMatchObject({ status, checkInAt: null, workedMinutes: 0 });
      expect((await request(app).post('/api/v1/workforce/attendance/status').set(auth).set('Idempotency-Key', idempotencyKey).send(input)).body.data.id).toBe(response.body.data.id);
      expect((await request(app).post('/api/v1/workforce/attendance/status').set(auth).set('Idempotency-Key', idempotencyKey).send({ ...input, status: 'ABSENT' === status ? 'ON_LEAVE' : 'ABSENT' })).status).toBe(409);
      expect((await request(app).post('/api/v1/workforce/attendance/check-out').set(auth).set('Idempotency-Key', randomUUID()).send({ attendanceId: response.body.data.id })).status).toBe(409);
      expect((await request(app).post(`/api/v1/workforce/attendance/${response.body.data.id}/breaks/start`).set(auth).set('Idempotency-Key', randomUUID()).send({ type: 'REST' })).status).toBe(409);
    }
    expect((await request(app).post('/api/v1/workforce/attendance/check-in').set(auth).set('Idempotency-Key', randomUUID()).send({ ...base, source: 'ADMIN', checkInAt: '2026-10-22T09:00:00.000Z' })).status).toBe(409);
    expect((await request(app).post('/api/v1/workforce/attendance/check-in').set(auth).set('Idempotency-Key', randomUUID()).send({ ...base, source: 'ADMIN', checkInAt: '2026-10-26T09:00:00.000Z' })).status).toBe(201);
  });
});