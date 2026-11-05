import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import { createApp } from '../../src/app';
import { createDatabaseManager, DatabaseManager } from '../../src/infrastructure/database/sequelize';
import { AppConfig } from '../../src/config/app.config';
import { OrganizationModel, WorkspaceModel, RestaurantModel, OutletModel } from '../../src/modules/tenancy/infrastructure/models';
import { UserModel, RoleModel, PermissionModel, UserRoleAssignmentModel, RolePermissionModel } from '../../src/modules/access/infrastructure/models';
import { AuditLogModel } from '../../src/modules/audit/infrastructure/models';
import { workforceModels } from '../../src/modules/workforce/infrastructure/models';
import { workforceLeaveModels } from '../../src/modules/workforce/infrastructure/leave-models';

const runtime = process.env.WORKFORCE_LEAVE_RUNTIME === '1' ? describe : describe.skip;
const a = { organizationId: randomUUID(), workspaceId: randomUUID(), restaurantId: randomUUID(), outletId: randomUUID(), outletA2: randomUUID(), userId: randomUUID(), staffUserId: randomUUID(), staffId: randomUUID() };
const b = { organizationId: randomUUID(), workspaceId: randomUUID(), restaurantId: randomUUID(), outletId: randomUUID(), userId: randomUUID(), staffUserId: randomUUID(), staffId: randomUUID() };
const limitedId = randomUUID();

function config(): AppConfig {
  return { serviceName: 'restaurant-api', serviceVersion: '1.0.0', environment: 'test', host: '127.0.0.1', port: 3000, apiPrefix: '/api', apiVersion: 'v1', corsOrigin: [], corsCredentials: true, jsonBodyLimit: '1mb', swaggerEnabled: false, logLevel: 'silent',
    auth: { passwordSaltRounds: 10, accessSecret: 'workforce040-access-secret-1234567890', refreshSecret: 'workforce040-refresh-secret-123456789', issuer: 'restaurant-api', audience: 'restaurant-web', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' },
    database: { enabled: true, host: process.env.DB_HOST ?? '127.0.0.1', port: Number(process.env.DB_PORT ?? 55438), name: process.env.DB_NAME ?? 'restaurant_workforce_040', user: process.env.DB_USER ?? 'postgres', password: process.env.DB_PASSWORD ?? '', poolMax: 20, idleTimeoutMillis: 30000, connectionTimeoutMillis: 30000 } };
}

runtime('workforce leave PostgreSQL HTTP acceptance', () => {
  jest.setTimeout(120000);
  let manager: DatabaseManager;
  let app: ReturnType<typeof createApp>;
  let tokenA: string;
  let tokenB: string;
  let limitedToken: string;
  let typeId: string;
  let balanceId: string;
  const headers = (tenant: Pick<typeof a, 'organizationId' | 'workspaceId' | 'restaurantId'>, token: string) => ({ Authorization: `Bearer ${token}`, 'x-organization-id': tenant.organizationId, 'x-workspace-id': tenant.workspaceId, 'x-restaurant-id': tenant.restaurantId });
  const payload = (startDate: string, endDate: string, overrides: Record<string, unknown> = {}) => ({ staffProfileId: a.staffId, outletId: a.outletId, leaveTypeId: typeId, startDate, endDate, reason: 'Planned time off', ...overrides });

  beforeAll(async () => {
    manager = createDatabaseManager(config().database);
    app = createApp({ config: config(), databaseManager: manager });
    const workforce = workforceModels(manager.connect()!);
    const suffix = a.organizationId.slice(0, 8);
    for (const [tenant, label] of [[a, 'A'], [b, 'B']] as const) {
      await OrganizationModel.create({ id: tenant.organizationId, name: `Leave Org ${label}`, code: `LEAVE-${label}-${suffix}`, status: 'ACTIVE' });
      await WorkspaceModel.create({ id: tenant.workspaceId, organizationId: tenant.organizationId, name: `Leave Workspace ${label}`, code: `LEAVE-WS-${label}-${suffix}`, status: 'ACTIVE' });
      await RestaurantModel.create({ id: tenant.restaurantId, workspaceId: tenant.workspaceId, name: `Leave Restaurant ${label}`, code: `LEAVE-REST-${label}-${suffix}`, legalName: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD', locale: 'en-US' });
      await OutletModel.create({ id: tenant.outletId, restaurantId: tenant.restaurantId, name: `Leave Outlet ${label}`, code: `LEAVE-OUT-${label}-${suffix}`, addressLine1: '1 Test St', addressLine2: null, city: 'Test', state: null, country: 'US', postalCode: '00000', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
      for (const [id, role] of [[tenant.userId, 'manager'], [tenant.staffUserId, 'staff']] as const) await UserModel.create({ id, organizationId: tenant.organizationId, email: `leave-${label.toLowerCase()}-${role}-${suffix}@example.com`, firstName: role, lastName: label, displayName: role, phone: null, passwordHash: await bcrypt.hash('Leave040Pass!', 10), status: 'ACTIVE' });
      await workforce.staff.create({ id: tenant.staffId, userId: tenant.staffUserId, organizationId: tenant.organizationId, workspaceId: tenant.workspaceId, restaurantId: tenant.restaurantId, primaryOutletId: tenant.outletId, employeeNumber: 'EMP-000001', firstName: 'Leave', lastName: label, displayName: null, phone: null, email: null, joiningDate: '2026-01-01', employmentType: 'FULL_TIME', employmentStatus: 'ACTIVE', departmentId: null, jobTitleId: null, notes: null });
      await workforce.outlets.create({ staffProfileId: tenant.staffId, restaurantId: tenant.restaurantId, outletId: tenant.outletId, isPrimary: true, startDate: '2026-01-01', endDate: null, status: 'ACTIVE' });
    }
    await OutletModel.create({ id: a.outletA2, restaurantId: a.restaurantId, name: 'Leave A2', code: `LEAVE-A2-${suffix}`, addressLine1: '2 Test St', addressLine2: null, city: 'Test', state: null, country: 'US', postalCode: '00001', phone: null, email: null, status: 'ACTIVE', timezone: 'UTC', currency: 'USD' });
    await UserModel.create({ id: limitedId, organizationId: a.organizationId, email: `leave-limited-${suffix}@example.com`, firstName: 'Limited', lastName: 'User', displayName: null, phone: null, passwordHash: await bcrypt.hash('Leave040Pass!', 10), status: 'ACTIVE' });
    const permissions = await PermissionModel.findAll({ where: { domain: ['workforce-leave-types', 'workforce-leave-policies', 'workforce-leave-balances', 'workforce-leave-requests', 'workforce-holidays', 'workforce-workday-rules', 'workforce-schedule', 'workforce-calendar', 'workforce-shifts', 'workforce-shift-assignments', 'workforce-attendance', 'workforce-availability'], scope: 'RESTAURANT', status: 'ACTIVE' } });
    expect(permissions.length).toBeGreaterThan(0);
    for (const [tenant, label] of [[a, 'A'], [b, 'B']] as const) {
      const role = await RoleModel.create({ id: randomUUID(), organizationId: tenant.organizationId, name: `Leave Manager ${label}`, code: `LEAVE-MANAGER-${label}-${suffix}`, description: null, status: 'ACTIVE' });
      await UserRoleAssignmentModel.create({ userId: tenant.userId, roleId: role.id, scopeType: 'RESTAURANT', scopeId: tenant.restaurantId });
      await RolePermissionModel.bulkCreate(permissions.map((permission) => ({ roleId: role.id, permissionId: permission.id })) as never[]);
    }
    const unrelated = await PermissionModel.findOne({ where: { domain: 'orders', action: 'READ', scope: 'RESTAURANT' } });
    const limited = await RoleModel.create({ id: randomUUID(), organizationId: a.organizationId, name: 'Leave Limited', code: `LEAVE-LIMITED-${suffix}`, description: null, status: 'ACTIVE' });
    await UserRoleAssignmentModel.create({ userId: limitedId, roleId: limited.id, scopeType: 'RESTAURANT', scopeId: a.restaurantId });
    await RolePermissionModel.create({ roleId: limited.id, permissionId: unrelated!.id });
    const login = async (email: string) => { const response = await request(app).post('/api/v1/auth/login').send({ email, password: 'Leave040Pass!' }); expect(response.status).toBe(200); return response.body.data.accessToken as string; };
    tokenA = await login(`leave-a-manager-${suffix}@example.com`);
    tokenB = await login(`leave-b-manager-${suffix}@example.com`);
    limitedToken = await login(`leave-limited-${suffix}@example.com`);
  });
  afterAll(async () => { await manager.close(); });

  it('creates a type, policy and balance then reserves, uses, rejects and restores leave', async () => {
    const auth = headers(a, tokenA);
    const type = await request(app).post('/api/v1/workforce/leave-types').set(auth).send({ code: 'ANNUAL', name: 'Annual', isPaid: true, requiresApproval: true, allowHalfDay: true, allowHourly: true, requiresReason: true, maxConsecutiveDays: 10 });
    expect(type.status).toBe(201);
    typeId = type.body.data.id;
    const policy = await request(app).post('/api/v1/workforce/leave-policies').set(auth).send({ leaveTypeId: typeId, annualAllocation: '10', carryForwardAllowed: false, maxCarryForwardDays: '0', allowNegativeBalance: false, minNoticeDays: 0, maxConsecutiveDays: 10, effectiveFrom: '2026-01-01', effectiveTo: '2026-12-31' });
    expect(policy.status).toBe(201);
    const account = await request(app).post('/api/v1/workforce/leave-balances').set(auth).set('Idempotency-Key', randomUUID()).send({ staffProfileId: a.staffId, leaveTypeId: typeId, year: 2026, allocatedDays: '10' });
    expect(account.status).toBe(201);
    balanceId = account.body.data.id;
    expect(account.body.data.availableDays).toBe('10.0000');
    const key = randomUUID();
    const created = await request(app).post('/api/v1/workforce/leave-requests').set(auth).set('Idempotency-Key', key).send(payload('2026-11-03', '2026-11-04'));
    expect(created.status).toBe(201);
    expect((await request(app).post('/api/v1/workforce/leave-requests').set(auth).set('Idempotency-Key', key).send(payload('2026-11-03', '2026-11-04'))).body.data.id).toBe(created.body.data.id);
    expect((await request(app).post('/api/v1/workforce/leave-requests').set(auth).set('Idempotency-Key', key).send(payload('2026-11-03', '2026-11-05'))).status).toBe(409);
    const id = created.body.data.id as string;
    const submitted = await request(app).post(`/api/v1/workforce/leave-requests/${id}/submit`).set(auth).set('Idempotency-Key', randomUUID()).send({});
    expect(submitted.body.error).toBeUndefined();
    expect(submitted.body.data.status).toBe('PENDING');
    expect((await request(app).get(`/api/v1/workforce/leave-balances/${balanceId}`).set(auth)).body.data).toMatchObject({ pendingDays: '2.0000', availableDays: '8.0000' });
    expect((await request(app).post(`/api/v1/workforce/leave-requests/${id}/approve`).set(auth).set('Idempotency-Key', randomUUID()).send({})).body.data.status).toBe('APPROVED');
    expect((await request(app).get(`/api/v1/workforce/leave-balances/${balanceId}`).set(auth)).body.data).toMatchObject({ pendingDays: '0.0000', usedDays: '2.0000', availableDays: '8.0000' });
    const workforce = workforceModels(manager.connect()!);
    expect(await workforce.attendance.count({ where: { leaveRequestId: id, status: 'ON_LEAVE', checkInAt: null } })).toBe(2);
    const denied = await request(app).post('/api/v1/workforce/attendance/check-in').set(auth).set('Idempotency-Key', randomUUID()).send({ staffProfileId: a.staffId, outletId: a.outletId, source: 'ADMIN', checkInAt: '2026-11-03T09:00:00.000Z' });
    expect(denied.body.error).toMatchObject({ code: 'WORKFORCE_SCHEDULE_CONFLICT', details: { reason: 'APPROVED_LEAVE' } });
    expect(await AuditLogModel.count({ where: { domain: 'WORKFORCE', resourceType: 'ATTENDANCE_CHECK_IN_BLOCKED_LEAVE', resourceId: id, status: 'DENIED' } })).toBe(1);
    const rejected = await request(app).post('/api/v1/workforce/leave-requests').set(auth).set('Idempotency-Key', randomUUID()).send(payload('2026-11-10', '2026-11-10'));
    expect(rejected.status).toBe(201);
    expect((await request(app).post(`/api/v1/workforce/leave-requests/${rejected.body.data.id}/submit`).set(auth).set('Idempotency-Key', randomUUID()).send({})).status).toBe(200);
    expect((await request(app).post(`/api/v1/workforce/leave-requests/${rejected.body.data.id}/reject`).set(auth).set('Idempotency-Key', randomUUID()).send({ reason: 'Coverage required' })).body.data.status).toBe('REJECTED');
    expect((await request(app).get(`/api/v1/workforce/leave-balances/${balanceId}`).set(auth)).body.data.availableDays).toBe('8.0000');
    expect((await request(app).post(`/api/v1/workforce/leave-requests/${id}/cancel`).set(auth).set('Idempotency-Key', randomUUID()).send({ reason: 'Plans changed' })).body.data.status).toBe('CANCELLED');
    expect(await workforce.attendance.count({ where: { leaveRequestId: id } })).toBe(0);
    expect((await request(app).get(`/api/v1/workforce/leave-balances/${balanceId}`).set(auth)).body.data).toMatchObject({ usedDays: '0.0000', pendingDays: '0.0000', availableDays: '10.0000' });
    expect(await AuditLogModel.count({ where: { domain: 'WORKFORCE', resourceType: 'LEAVE_REQUEST', actorUserId: a.userId } })).toBeGreaterThan(0);
  });

  it('manages scoped holidays and overriding workday rules without duplicates', async () => {
    const auth = headers(a, tokenA);
    const wide = { name: 'Restaurant closure', holidayDate: '2026-11-20', holidayType: 'RESTAURANT' };
    const created = await request(app).post('/api/v1/workforce/holidays').set(auth).set('Idempotency-Key', randomUUID()).send(wide);
    expect(created.status).toBe(201);
    expect(await workforceModels(manager.connect()!).attendance.count({ where: { restaurantId: a.restaurantId, attendanceDate: '2026-11-20' } })).toBe(0);
    expect((await request(app).post('/api/v1/workforce/holidays').set(auth).set('Idempotency-Key', randomUUID()).send(wide)).status).toBe(409);
    const outlet = await request(app).post('/api/v1/workforce/holidays').set(auth).set('Idempotency-Key', randomUUID()).send({ name: 'Outlet event', holidayDate: '2026-11-20', holidayType: 'OUTLET', outletId: a.outletId });
    expect(outlet.status).toBe(201);
    expect((await request(app).post('/api/v1/workforce/holidays').set(auth).set('Idempotency-Key', randomUUID()).send({ ...wide, outletId: b.outletId })).status).toBe(404);
    const visible = await request(app).get('/api/v1/workforce/holidays').set(auth).query({ outletId: a.outletId });
    expect(visible.status).toBe(200);
    expect(visible.body.data).toHaveLength(2);
    expect((await request(app).patch(`/api/v1/workforce/holidays/${outlet.body.data.id}`).set(auth).send({ name: 'Outlet celebration' })).body.data.name).toBe('Outlet celebration');
    expect((await request(app).delete(`/api/v1/workforce/holidays/${outlet.body.data.id}`).set(auth)).body.data.status).toBe('INACTIVE');
    const sunday = await request(app).post('/api/v1/workforce/workday-rules').set(auth).send({ dayOfWeek: 0, isWorkingDay: false });
    expect(sunday.status).toBe(201);
    expect((await request(app).post('/api/v1/workforce/workday-rules').set(auth).send({ dayOfWeek: 1, isWorkingDay: true, defaultShiftDefinitionId: randomUUID() })).status).toBe(404);
    expect((await request(app).post('/api/v1/workforce/workday-rules').set(auth).send({ dayOfWeek: 0, isWorkingDay: false })).status).toBe(409);
    const outletRule = await request(app).post('/api/v1/workforce/workday-rules').set(auth).send({ dayOfWeek: 0, isWorkingDay: true, outletId: a.outletId });
    expect(outletRule.status).toBe(201);
    expect((await request(app).patch(`/api/v1/workforce/workday-rules/${outletRule.body.data.id}`).set(auth).send({ isWorkingDay: false })).body.data.isWorkingDay).toBe(false);
    expect((await request(app).delete(`/api/v1/workforce/workday-rules/${outletRule.body.data.id}`).set(auth)).body.data.status).toBe('INACTIVE');
    expect((await request(app).get(`/api/v1/workforce/holidays/${created.body.data.id}`).set(headers(b, tokenB))).status).toBe(404);
  });

  it('blocks leave, holiday, non-working-day and unavailable shifts unless explicitly overridden', async () => {
    const auth = headers(a, tokenA);
    const shift = await request(app).post('/api/v1/workforce/shifts').set(auth).send({ name: 'Day', code: 'DAY', startTime: '09:00', endTime: '17:00', crossesMidnight: false });
    expect(shift.status).toBe(201);
    const assign = async (workDate: string) => request(app).post('/api/v1/workforce/shift-assignments').set(auth).set('Idempotency-Key', randomUUID()).send({ staffProfileId: a.staffId, outletId: a.outletId, shiftDefinitionId: shift.body.data.id, workDate });
    const holiday = await assign('2026-11-20');
    expect(holiday.status).toBe(409);
    expect(holiday.body.error).toMatchObject({ code: 'WORKFORCE_SCHEDULE_CONFLICT', details: { reason: 'HOLIDAY' } });
    const night = await request(app).post('/api/v1/workforce/shifts').set(auth).send({ name: 'Night', code: 'NIGHT', startTime: '22:00', endTime: '06:00', crossesMidnight: true });
    expect(night.status).toBe(201);
    const overnight = await request(app).post('/api/v1/workforce/shift-assignments').set(auth).set('Idempotency-Key', randomUUID()).send({ staffProfileId: a.staffId, outletId: a.outletId, shiftDefinitionId: night.body.data.id, workDate: '2026-11-19' });
    expect(overnight.body.error).toMatchObject({ code: 'WORKFORCE_SCHEDULE_CONFLICT', details: { reason: 'HOLIDAY', date: '2026-11-20' } });
    expect(overnight.body.error.details.conflicts).toEqual(expect.arrayContaining([expect.objectContaining({ reason: 'HOLIDAY', date: '2026-11-20' })]));
    const sunday = await assign('2026-11-22');
    expect(sunday.body.error).toMatchObject({ code: 'WORKFORCE_SCHEDULE_CONFLICT', details: { reason: 'NON_WORKING_DAY' } });
    const requestBody = payload('2026-11-25', '2026-11-26');
    const leaveRequest = await request(app).post('/api/v1/workforce/leave-requests').set(auth).set('Idempotency-Key', randomUUID()).send(requestBody);
    expect(leaveRequest.status).toBe(201);
    expect((await request(app).post(`/api/v1/workforce/leave-requests/${leaveRequest.body.data.id}/submit`).set(auth).set('Idempotency-Key', randomUUID()).send({})).status).toBe(200);
    expect((await request(app).post(`/api/v1/workforce/leave-requests/${leaveRequest.body.data.id}/approve`).set(auth).set('Idempotency-Key', randomUUID()).send({})).status).toBe(200);
    const onLeave = await assign('2026-11-25');
    expect(onLeave.body.error).toMatchObject({ code: 'WORKFORCE_SCHEDULE_CONFLICT', details: { reason: 'LEAVE' } });
    const unavailable = await request(app).post(`/api/v1/workforce/staff/${a.staffId}/availability`).set(auth).send({ dayOfWeek: 5, isAvailable: false, effectiveFrom: '2026-11-01', effectiveTo: '2026-12-31' });
    expect(unavailable.status).toBe(201);
    expect((await assign('2026-11-27')).body.error).toMatchObject({ code: 'WORKFORCE_SCHEDULE_CONFLICT', details: { reason: 'UNAVAILABLE' } });
    const overrideKey = randomUUID();
    const overrideBody = { staffProfileId: a.staffId, outletId: a.outletId, shiftDefinitionId: shift.body.data.id, workDate: '2026-11-20', reason: 'Operational coverage required' };
    const override = await request(app).post('/api/v1/workforce/shift-assignments/override').set(auth).set('Idempotency-Key', overrideKey).send(overrideBody);
    expect(override.status).toBe(201);
    expect(override.body.data.overrideConflicts).toEqual(expect.arrayContaining([expect.objectContaining({ reason: 'HOLIDAY' })]));
    expect((await request(app).post('/api/v1/workforce/shift-assignments/override').set(auth).set('Idempotency-Key', overrideKey).send(overrideBody)).body.data.id).toBe(override.body.data.id);
    expect((await request(app).post('/api/v1/workforce/shift-assignments/override').set(auth).set('Idempotency-Key', overrideKey).send({ ...overrideBody, reason: 'Different coverage reason' })).status).toBe(409);
    expect((await request(app).post('/api/v1/workforce/shift-assignments/override').set(headers(a, limitedToken)).set('Idempotency-Key', randomUUID()).send(overrideBody)).status).toBe(403);
    expect((await request(app).post('/api/v1/workforce/shift-assignments/override').set(auth).set('Idempotency-Key', randomUUID()).send({ staffProfileId: a.staffId, outletId: a.outletId, shiftDefinitionId: shift.body.data.id, workDate: '2026-11-20', reason: 'Another coverage need' })).body.error.details.reason).toBe('SHIFT_OVERLAP');
    expect(await AuditLogModel.count({ where: { domain: 'WORKFORCE', resourceType: 'SHIFT_ASSIGNMENT_OVERRIDE', resourceId: override.body.data.id } })).toBe(1);
  });

  it('allows the remaining half-day and deducts hourly leave without fake clock events', async () => {
    const auth = headers(a, tokenA);
    const approve = async (body: Record<string, unknown>) => {
      const created = await request(app).post('/api/v1/workforce/leave-requests').set(auth).set('Idempotency-Key', randomUUID()).send(body);
      expect(created.status).toBe(201);
      const id = created.body.data.id as string;
      expect((await request(app).post(`/api/v1/workforce/leave-requests/${id}/submit`).set(auth).set('Idempotency-Key', randomUUID()).send({})).status).toBe(200);
      expect((await request(app).post(`/api/v1/workforce/leave-requests/${id}/approve`).set(auth).set('Idempotency-Key', randomUUID()).send({})).status).toBe(200);
      return id;
    };
    const half = await approve(payload('2026-12-01', '2026-12-01', { isHalfDay: true, startTime: '09:00', endTime: '13:00' }));
    const denied = await request(app).post('/api/v1/workforce/attendance/check-in').set(auth).set('Idempotency-Key', randomUUID()).send({ staffProfileId: a.staffId, outletId: a.outletId, source: 'ADMIN', checkInAt: '2026-12-01T10:00:00.000Z' });
    expect(denied.body.error.details.reason).toBe('APPROVED_LEAVE');
    const halfCheckIn = await request(app).post('/api/v1/workforce/attendance/check-in').set(auth).set('Idempotency-Key', randomUUID()).send({ staffProfileId: a.staffId, outletId: a.outletId, source: 'ADMIN', checkInAt: '2026-12-01T13:00:00.000Z' });
    expect(halfCheckIn.status).toBe(201);
    expect((await request(app).post('/api/v1/workforce/attendance/check-out').set(auth).set('Idempotency-Key', randomUUID()).send({ attendanceId: halfCheckIn.body.data.id, checkOutAt: '2026-12-01T17:00:00.000Z' })).body.data.workedMinutes).toBe(240);
    const hourly = await approve(payload('2026-12-02', '2026-12-02', { startTime: '12:00', endTime: '14:00' }));
    const hourlyCheckIn = await request(app).post('/api/v1/workforce/attendance/check-in').set(auth).set('Idempotency-Key', randomUUID()).send({ staffProfileId: a.staffId, outletId: a.outletId, source: 'ADMIN', checkInAt: '2026-12-02T09:00:00.000Z' });
    expect(hourlyCheckIn.status).toBe(201);
    const checkout = await request(app).post('/api/v1/workforce/attendance/check-out').set(auth).set('Idempotency-Key', randomUUID()).send({ attendanceId: hourlyCheckIn.body.data.id, checkOutAt: '2026-12-02T17:00:00.000Z' });
    expect(checkout.status).toBe(200);
    expect(checkout.body.data).toMatchObject({ workedMinutes: 360, approvedLeaveMinutes: 120, totalBreakMinutes: 0 });
    const workforce = workforceModels(manager.connect()!);
    expect(await workforce.attendance.count({ where: { leaveRequestId: [half, hourly] } })).toBe(0);
  });

  it('returns five source-backed event types without crossing tenant or outlet boundaries', async () => {
    const path = '/api/v1/workforce/calendar';
    const filters = { dateFrom: '2026-11-20', dateTo: '2026-12-02', outletId: a.outletId, staffId: a.staffId, pageSize: 100 };
    const own = await request(app).get(path).set(headers(a, tokenA)).query(filters);
    expect(own.status).toBe(200);
    expect(new Set(own.body.data.map((item: { type: string }) => item.type))).toEqual(new Set(['SHIFT', 'LEAVE', 'HOLIDAY', 'AVAILABILITY', 'ATTENDANCE']));
    expect(own.body.data.every((item: { id: string; sourceId: string }) => item.id === item.sourceId)).toBe(true);
    expect((await request(app).get(path).set(headers(b, tokenB)).query({ dateFrom: filters.dateFrom, dateTo: filters.dateTo })).body.data).toHaveLength(0);
    expect((await request(app).get(path).set(headers(a, tokenA)).query({ ...filters, outletId: b.outletId })).status).toBe(404);
    expect((await request(app).get(path).set({ ...headers(a, tokenA), 'x-restaurant-id': b.restaurantId }).query(filters)).status).toBe(403);
    expect((await request(app).get(path).set(headers(a, tokenA)).query({ dateFrom: '2026-01-01', dateTo: '2026-12-31' })).status).toBe(400);
  });

  it('validates leave policy dates, reason, overlap and explicitly allowed negative balances', async () => {
    const auth = headers(a, tokenA);
    const overlapping = await request(app).post('/api/v1/workforce/leave-policies').set(auth).send({ leaveTypeId: typeId, annualAllocation: '10', carryForwardAllowed: false, maxCarryForwardDays: '0', allowNegativeBalance: false, minNoticeDays: 0, effectiveFrom: '2026-06-01', effectiveTo: '2026-12-31' });
    expect(overlapping.status).toBe(409);
    expect((await request(app).post('/api/v1/workforce/leave-requests').set(auth).set('Idempotency-Key', randomUUID()).send(payload('2026-12-10', '2026-12-09'))).status).toBe(400);
    expect((await request(app).post('/api/v1/workforce/leave-requests').set(auth).set('Idempotency-Key', randomUUID()).send(payload('2026-12-10', '2026-12-10', { reason: null }))).status).toBe(400);
    const conflicting = await request(app).post('/api/v1/workforce/leave-requests').set(auth).set('Idempotency-Key', randomUUID()).send(payload('2026-11-25', '2026-11-25'));
    expect(conflicting.status).toBe(201);
    expect((await request(app).post(`/api/v1/workforce/leave-requests/${conflicting.body.data.id}/submit`).set(auth).set('Idempotency-Key', randomUUID()).send({})).status).toBe(409);
    const negativeType = await request(app).post('/api/v1/workforce/leave-types').set(auth).send({ code: 'NEGATIVE', name: 'Exception Leave', isPaid: false, requiresApproval: true, allowHalfDay: false, allowHourly: false, requiresReason: true });
    expect(negativeType.status).toBe(201);
    const negativePolicy = await request(app).post('/api/v1/workforce/leave-policies').set(auth).send({ leaveTypeId: negativeType.body.data.id, annualAllocation: '1', carryForwardAllowed: false, maxCarryForwardDays: '0', allowNegativeBalance: true, minNoticeDays: 0, effectiveFrom: '2026-01-01', effectiveTo: '2026-12-31' });
    expect(negativePolicy.status).toBe(201);
    const negativeBalance = await request(app).post('/api/v1/workforce/leave-balances').set(auth).set('Idempotency-Key', randomUUID()).send({ staffProfileId: a.staffId, leaveTypeId: negativeType.body.data.id, year: 2026, allocatedDays: '1' });
    expect(negativeBalance.status).toBe(201);
    const requestBody = payload('2026-12-07', '2026-12-08', { leaveTypeId: negativeType.body.data.id });
    const draft = await request(app).post('/api/v1/workforce/leave-requests').set(auth).set('Idempotency-Key', randomUUID()).send(requestBody);
    expect(draft.status).toBe(201);
    expect((await request(app).post(`/api/v1/workforce/leave-requests/${draft.body.data.id}/submit`).set(auth).set('Idempotency-Key', randomUUID()).send({})).status).toBe(200);
    expect((await request(app).post(`/api/v1/workforce/leave-requests/${draft.body.data.id}/approve`).set(auth).set('Idempotency-Key', randomUUID()).send({})).status).toBe(200);
    expect((await request(app).get(`/api/v1/workforce/leave-balances/${negativeBalance.body.data.id}`).set(auth)).body.data).toMatchObject({ usedDays: '2.0000', availableDays: '-1.0000' });
    expect((await request(app).patch(`/api/v1/workforce/leave-policies/${negativePolicy.body.data.id}`).set(auth).send({ minNoticeDays: 365 })).status).toBe(200);
    expect((await request(app).get(`/api/v1/workforce/leave-requests/${draft.body.data.id}`).set(auth)).body.data.durationDays).toBe('2.0000');
    expect((await request(app).post('/api/v1/workforce/leave-requests').set(auth).set('Idempotency-Key', randomUUID()).send(payload('2026-12-20', '2026-12-20', { leaveTypeId: negativeType.body.data.id }))).status).toBe(400);
  });

  it('serializes limited balances, ten approvals, overlapping requests and same-key creation', async () => {
    const auth = headers(a, tokenA);
    const models = workforceModels(manager.connect()!);
    const makeStaff = async () => {
      const userId = randomUUID(); const staffId = randomUUID();
      await UserModel.create({ id: userId, organizationId: a.organizationId, email: `leave-concurrent-${userId}@example.com`, firstName: 'Concurrent', lastName: 'Worker', displayName: null, phone: null, passwordHash: null, status: 'ACTIVE' });
      await models.staff.create({ id: staffId, userId, organizationId: a.organizationId, workspaceId: a.workspaceId, restaurantId: a.restaurantId, primaryOutletId: a.outletId, employeeNumber: `EMP-${staffId.slice(0, 8)}`, firstName: 'Concurrent', lastName: 'Worker', displayName: null, phone: null, email: null, joiningDate: '2026-01-01', employmentType: 'FULL_TIME', employmentStatus: 'ACTIVE', departmentId: null, jobTitleId: null, notes: null });
      await models.outlets.create({ staffProfileId: staffId, restaurantId: a.restaurantId, outletId: a.outletId, isPrimary: true, startDate: '2026-01-01', endDate: null, status: 'ACTIVE' });
      const created = await request(app).post('/api/v1/workforce/leave-balances').set(auth).set('Idempotency-Key', randomUUID()).send({ staffProfileId: staffId, leaveTypeId: typeId, year: 2026, allocatedDays: '10' });
      expect(created.status).toBe(201);
      return { staffId, balanceId: created.body.data.id as string };
    };
    const limited = await makeStaff();
    const create = async (staffId: string, startDate: string, endDate = startDate, key = randomUUID()) => request(app).post('/api/v1/workforce/leave-requests').set(auth).set('Idempotency-Key', key).send({ ...payload(startDate, endDate), staffProfileId: staffId });
    const six = await create(limited.staffId, '2026-12-03', '2026-12-08');
    const five = await create(limited.staffId, '2026-12-10', '2026-12-14');
    expect([six.status, five.status]).toEqual([201, 201]);
    const compete = await Promise.all([six.body.data.id, five.body.data.id].map((id: string) => request(app).post(`/api/v1/workforce/leave-requests/${id}/submit`).set(auth).set('Idempotency-Key', randomUUID()).send({})));
    expect(compete.filter((result) => result.status === 200)).toHaveLength(1);
    expect(compete.filter((result) => result.status === 409)).toHaveLength(1);
    const limitedBalance = await request(app).get(`/api/v1/workforce/leave-balances/${limited.balanceId}`).set(auth);
    expect(Number(limitedBalance.body.data.availableDays)).toBeGreaterThanOrEqual(0);
    expect(Number(limitedBalance.body.data.pendingDays)).toBeGreaterThanOrEqual(5);

    const approvers = await makeStaff();
    const pendingIds: string[] = [];
    for (let index = 0; index < 10; index += 1) {
      const day = `2026-11-${String(1 + index).padStart(2, '0')}`;
      const draft = await create(approvers.staffId, day);
      expect(draft.status).toBe(201);
      pendingIds.push(draft.body.data.id);
      expect((await request(app).post(`/api/v1/workforce/leave-requests/${draft.body.data.id}/submit`).set(auth).set('Idempotency-Key', randomUUID()).send({})).status).toBe(200);
    }
    const approvals = await Promise.all(pendingIds.map((id) => request(app).post(`/api/v1/workforce/leave-requests/${id}/approve`).set(auth).set('Idempotency-Key', randomUUID()).send({})));
    expect(approvals.map((result) => result.status)).toEqual(Array(10).fill(200));
    expect((await request(app).get(`/api/v1/workforce/leave-balances/${approvers.balanceId}`).set(auth)).body.data).toMatchObject({ usedDays: '10.0000', availableDays: '0.0000' });

    const overlapping = await makeStaff();
    const duplicateKey = randomUUID();
    const sameKey = await Promise.all(Array.from({ length: 10 }, () => create(overlapping.staffId, '2026-12-20', '2026-12-20', duplicateKey)));
    expect(sameKey.map((result) => result.status)).toEqual(Array(10).fill(201));
    expect(new Set(sameKey.map((result) => result.body.data.id)).size).toBe(1);
    const drafts = await Promise.all(Array.from({ length: 10 }, (_value, index) => create(overlapping.staffId, '2026-12-21', '2026-12-21', `leave-overlap-${index}-${randomUUID()}`)));
    expect(drafts.map((result) => result.status)).toEqual(Array(10).fill(201));
    const submissions = await Promise.all(drafts.map((result) => request(app).post(`/api/v1/workforce/leave-requests/${result.body.data.id}/submit`).set(auth).set('Idempotency-Key', randomUUID()).send({})));
    expect(submissions.filter((result) => result.status === 200)).toHaveLength(1);
    expect(submissions.filter((result) => result.status === 409)).toHaveLength(9);
    expect((await request(app).get(`/api/v1/workforce/leave-balances/${overlapping.balanceId}`).set(auth)).body.data).toMatchObject({ pendingDays: '1.0000', availableDays: '9.0000' });
    expect((await request(app).patch(`/api/v1/workforce/leave-balances/${overlapping.balanceId}`).set(auth).set('Idempotency-Key', randomUUID()).send({ allocatedDays: '3' })).status).toBe(200);
    const competingDrafts = await Promise.all(Array.from({ length: 10 }, (_value, index) => create(overlapping.staffId, `2026-12-${String(index + 1).padStart(2, '0')}`)));
    expect(competingDrafts.map((result) => result.status)).toEqual(Array(10).fill(201));
    const competingSubmissions = await Promise.all(competingDrafts.map((result) => request(app).post(`/api/v1/workforce/leave-requests/${result.body.data.id}/submit`).set(auth).set('Idempotency-Key', randomUUID()).send({})));
    expect(competingSubmissions.filter((result) => result.status === 200)).toHaveLength(2);
    expect(competingSubmissions.filter((result) => result.status === 409)).toHaveLength(8);
    expect((await request(app).get(`/api/v1/workforce/leave-balances/${overlapping.balanceId}`).set(auth)).body.data).toMatchObject({ allocatedDays: '3.0000', pendingDays: '3.0000', availableDays: '0.0000' });
  });

  it('rolls back leave transitions, holiday, balance mutation and schedule override', async () => {
    const auth = headers(a, tokenA);
    const models = workforceLeaveModels(manager.connect()!);
    const workforce = workforceModels(manager.connect()!);
    const draft = await request(app).post('/api/v1/workforce/leave-requests').set(auth).set('Idempotency-Key', randomUUID()).send(payload('2026-12-15', '2026-12-15'));
    expect(draft.status).toBe(201);
    const id = draft.body.data.id as string;
    const current = async () => (await request(app).get(`/api/v1/workforce/leave-balances/${balanceId}`).set(auth)).body.data;
    const before = await current();
    const runForced = async (operation: string, method: () => Promise<request.Response>) => {
      process.env.WORKFORCE_LEAVE_FORCE_FAILURE = operation;
      try { const result = await method(); expect(result.status).toBe(503); }
      finally { delete process.env.WORKFORCE_LEAVE_FORCE_FAILURE; }
    };
    const submitKey = randomUUID();
    const submit = () => request(app).post(`/api/v1/workforce/leave-requests/${id}/submit`).set(auth).set('Idempotency-Key', submitKey).send({});
    await runForced('leave-pending', submit);
    expect((await models.requests.findByPk(id))?.get('status')).toBe('DRAFT');
    expect((await current()).pendingDays).toBe(before.pendingDays);
    expect(await workforce.idempotency.count({ where: { idempotencyKey: submitKey } })).toBe(0);
    expect((await submit()).status).toBe(200);
    const approveKey = randomUUID();
    const approve = () => request(app).post(`/api/v1/workforce/leave-requests/${id}/approve`).set(auth).set('Idempotency-Key', approveKey).send({});
    await runForced('leave-approved', approve);
    expect((await models.requests.findByPk(id))?.get('status')).toBe('PENDING');
    expect((await current()).usedDays).toBe(before.usedDays);
    expect(await workforce.idempotency.count({ where: { idempotencyKey: approveKey } })).toBe(0);
    expect((await approve()).status).toBe(200);
    const cancelKey = randomUUID();
    const cancel = () => request(app).post(`/api/v1/workforce/leave-requests/${id}/cancel`).set(auth).set('Idempotency-Key', cancelKey).send({ reason: 'Plans changed' });
    await runForced('leave-cancelled', cancel);
    expect((await models.requests.findByPk(id))?.get('status')).toBe('APPROVED');
    expect(await workforce.attendance.count({ where: { leaveRequestId: id, status: 'ON_LEAVE' } })).toBe(1);
    expect(await workforce.idempotency.count({ where: { idempotencyKey: cancelKey } })).toBe(0);
    expect((await cancel()).status).toBe(200);
    expect((await current()).usedDays).toBe(before.usedDays);
    expect(await workforce.attendance.count({ where: { leaveRequestId: id } })).toBe(0);
    const holidayKey = randomUUID();
    const holiday = () => request(app).post('/api/v1/workforce/holidays').set(auth).set('Idempotency-Key', holidayKey).send({ name: 'Rollback holiday', holidayDate: '2026-12-18', holidayType: 'RESTAURANT' });
    const auditBefore = await AuditLogModel.count({ where: { domain: 'WORKFORCE', resourceType: 'HOLIDAY', status: 'SUCCESS' } });
    await runForced('holiday-create', holiday);
    expect(await models.holidays.count({ where: { name: 'Rollback holiday', restaurantId: a.restaurantId } })).toBe(0);
    expect(await workforce.idempotency.count({ where: { idempotencyKey: holidayKey } })).toBe(0);
    expect(await AuditLogModel.count({ where: { domain: 'WORKFORCE', resourceType: 'HOLIDAY', status: 'SUCCESS' } })).toBe(auditBefore);
    expect((await holiday()).status).toBe(201);
    const balanceKey = randomUUID();
    const balanceUpdate = () => request(app).patch(`/api/v1/workforce/leave-balances/${balanceId}`).set(auth).set('Idempotency-Key', balanceKey).send({ allocatedDays: '11' });
    await runForced('balance-update', balanceUpdate);
    expect((await current()).allocatedDays).toBe(before.allocatedDays);
    expect((await balanceUpdate()).status).toBe(200);
    const shift = (await request(app).get('/api/v1/workforce/shifts').set(auth)).body.data[0];
    const overrideKey = randomUUID();
    const override = () => request(app).post('/api/v1/workforce/shift-assignments/override').set(auth).set('Idempotency-Key', overrideKey).send({ staffProfileId: a.staffId, outletId: a.outletId, shiftDefinitionId: shift.id, workDate: '2026-11-29', reason: 'Necessary coverage' });
    process.env.WORKFORCE_RUNTIME = '1'; process.env.WORKFORCE_FORCE_FAILURE = 'shift-assignment';
    try { expect((await override()).status).toBe(503); }
    finally { delete process.env.WORKFORCE_FORCE_FAILURE; delete process.env.WORKFORCE_RUNTIME; }
    expect(await workforce.assignments.count({ where: { restaurantId: a.restaurantId, workDate: '2026-11-29' } })).toBe(0);
    expect(await workforce.idempotency.count({ where: { idempotencyKey: overrideKey } })).toBe(0);
    expect((await override()).status).toBe(201);
  });

  it('denies invalid tokens, unrelated capability, foreign tenants and context overrides', async () => {
    const auth = headers(a, tokenA);
    const type = (await request(app).get('/api/v1/workforce/leave-types').set(auth)).body.data[0];
    const requestRow = (await request(app).get('/api/v1/workforce/leave-requests').set(auth).query({ pageSize: 100 })).body.data[0];
    const paths = ['/api/v1/workforce/leave-types', '/api/v1/workforce/leave-policies', '/api/v1/workforce/leave-balances', '/api/v1/workforce/leave-requests', '/api/v1/workforce/holidays', '/api/v1/workforce/workday-rules', '/api/v1/workforce/calendar?dateFrom=2026-11-01&dateTo=2026-11-02'];
    const inactiveId = randomUUID(); const email = `leave-inactive-${inactiveId}@example.com`;
    await UserModel.create({ id: inactiveId, organizationId: a.organizationId, email, firstName: 'Inactive', lastName: 'Worker', displayName: null, phone: null, passwordHash: await bcrypt.hash('Leave040Pass!', 10), status: 'ACTIVE' });
    const inactiveLogin = await request(app).post('/api/v1/auth/login').send({ email, password: 'Leave040Pass!' });
    expect(inactiveLogin.status).toBe(200);
    await UserModel.update({ status: 'INACTIVE' }, { where: { id: inactiveId } });
    const expired = jwt.sign({ tokenType: 'access', organizationId: a.organizationId, sessionId: randomUUID() }, config().auth.accessSecret, { subject: a.userId, issuer: config().auth.issuer, audience: config().auth.audience, expiresIn: '-1s' });
    for (const path of paths) {
      expect((await request(app).get(path).set('x-restaurant-id', a.restaurantId)).status).toBe(401);
      expect((await request(app).get(path).set({ ...auth, Authorization: 'Bearer' })).status).toBe(401);
      expect((await request(app).get(path).set({ ...auth, Authorization: 'Bearer invalid.token.value' })).status).toBe(401);
      expect((await request(app).get(path).set(headers(a, expired))).status).toBe(401);
      expect((await request(app).get(path).set(headers(a, inactiveLogin.body.data.accessToken))).status).toBe(403);
      const denied = await request(app).get(path).set(headers(a, limitedToken));
      expect(denied.status).toBe(403);
      expect(denied.body.requestId).toBeTruthy();
    }
    expect((await request(app).get(`/api/v1/workforce/leave-types/${type.id}`).set(headers(b, tokenB))).status).toBe(404);
    expect((await request(app).get(`/api/v1/workforce/leave-requests/${requestRow.id}`).set(headers(b, tokenB))).status).toBe(404);
    const orgOverride = await request(app).get('/api/v1/workforce/leave-types').set({ ...auth, 'x-organization-id': b.organizationId });
    const workspaceOverride = await request(app).get('/api/v1/workforce/leave-types').set({ ...auth, 'x-workspace-id': b.workspaceId });
    expect(orgOverride.status).toBe(403);
    expect(workspaceOverride.status).toBe(403);
    expect((await request(app).get('/api/v1/workforce/leave-types').set({ ...auth, 'x-restaurant-id': b.restaurantId })).status).toBe(403);
    expect((await request(app).get('/api/v1/workforce/holidays').set(auth).query({ outletId: b.outletId })).status).toBe(404);
    expect((await request(app).get('/api/v1/workforce/calendar').set(auth).query({ dateFrom: '2026-11-01', dateTo: '2026-11-02', outletId: b.outletId })).status).toBe(404);
    expect((await request(app).get('/api/v1/workforce/leave-requests').set(auth).query({ restaurantId: b.restaurantId })).status).toBe(400);
    expect((await request(app).post('/api/v1/workforce/leave-requests').set(auth).set('Idempotency-Key', randomUUID()).send({ ...payload('2026-12-29', '2026-12-29'), restaurantId: b.restaurantId })).status).toBe(400);
    expect((await request(app).post('/api/v1/workforce/leave-requests').set(headers(a, limitedToken)).set('Idempotency-Key', randomUUID()).send(payload('2026-12-29', '2026-12-29'))).status).toBe(403);
    expect(await AuditLogModel.count({ where: { domain: 'AUTHORIZATION', action: 'AUTHORIZATION_DENIED', status: 'DENIED' } })).toBeGreaterThanOrEqual(paths.length);
  });

  it('deducts approved hourly leave using the outlet timezone rather than UTC wall time', async () => {
    const auth = headers(a, tokenA);
    await OutletModel.update({ timezone: 'Asia/Kolkata' }, { where: { id: a.outletA2, restaurantId: a.restaurantId } });
    const workforce = workforceModels(manager.connect()!);
    await workforce.outlets.create({ staffProfileId: a.staffId, restaurantId: a.restaurantId, outletId: a.outletA2, isPrimary: false, startDate: '2026-01-01', endDate: null, status: 'ACTIVE' });
    const body = payload('2026-12-17', '2026-12-17', { outletId: a.outletA2, startTime: '09:00', endTime: '11:00' });
    const created = await request(app).post('/api/v1/workforce/leave-requests').set(auth).set('Idempotency-Key', randomUUID()).send(body);
    expect(created.status).toBe(201);
    const id = created.body.data.id;
    expect((await request(app).post(`/api/v1/workforce/leave-requests/${id}/submit`).set(auth).set('Idempotency-Key', randomUUID()).send({})).status).toBe(200);
    expect((await request(app).post(`/api/v1/workforce/leave-requests/${id}/approve`).set(auth).set('Idempotency-Key', randomUUID()).send({})).status).toBe(200);
    const checkIn = await request(app).post('/api/v1/workforce/attendance/check-in').set(auth).set('Idempotency-Key', randomUUID()).send({ staffProfileId: a.staffId, outletId: a.outletA2, source: 'ADMIN', checkInAt: '2026-12-17T02:30:00.000Z' });
    expect(checkIn.status).toBe(201);
    expect(checkIn.body.data.attendanceDate).toBe('2026-12-17');
    const checkout = await request(app).post('/api/v1/workforce/attendance/check-out').set(auth).set('Idempotency-Key', randomUUID()).send({ attendanceId: checkIn.body.data.id, checkOutAt: '2026-12-17T06:30:00.000Z' });
    expect(checkout.body.data).toMatchObject({ workedMinutes: 120, approvedLeaveMinutes: 120 });
  });

  it('deactivates unused type/policy and enforces terminal rejection', async () => {
    const auth = headers(a, tokenA);
    const type = await request(app).post('/api/v1/workforce/leave-types').set(auth).send({ code: 'TEMPORARY', name: 'Temporary Leave', isPaid: false, requiresApproval: true, allowHalfDay: false, allowHourly: false, requiresReason: true });
    expect(type.status).toBe(201);
    expect((await request(app).patch(`/api/v1/workforce/leave-types/${type.body.data.id}`).set(auth).send({ name: 'Special Leave' })).body.data.name).toBe('Special Leave');
    const policy = await request(app).post('/api/v1/workforce/leave-policies').set(auth).send({ leaveTypeId: type.body.data.id, annualAllocation: '1', carryForwardAllowed: false, maxCarryForwardDays: '0', allowNegativeBalance: false, minNoticeDays: 0, effectiveFrom: '2026-01-01', effectiveTo: '2026-12-31' });
    expect(policy.status).toBe(201);
    expect((await request(app).get(`/api/v1/workforce/leave-policies/${policy.body.data.id}`).set(auth)).status).toBe(200);
    expect((await request(app).post(`/api/v1/workforce/leave-policies/${policy.body.data.id}/deactivate`).set(auth).send({})).body.data.status).toBe('INACTIVE');
    expect((await request(app).post(`/api/v1/workforce/leave-types/${type.body.data.id}/deactivate`).set(auth).send({})).body.data.status).toBe('INACTIVE');
    expect((await request(app).post('/api/v1/workforce/leave-requests').set(auth).set('Idempotency-Key', randomUUID()).send(payload('2026-12-28', '2026-12-28', { leaveTypeId: type.body.data.id }))).status).toBe(409);
    const rejected = (await request(app).get('/api/v1/workforce/leave-requests').set(auth).query({ status: 'REJECTED', pageSize: 100 })).body.data[0];
    expect(rejected).toBeTruthy();
    expect((await request(app).post(`/api/v1/workforce/leave-requests/${rejected.id}/approve`).set(auth).set('Idempotency-Key', randomUUID()).send({})).status).toBe(409);
    expect((await request(app).post(`/api/v1/workforce/leave-requests/${rejected.id}/cancel`).set(auth).set('Idempotency-Key', randomUUID()).send({ reason: 'Cannot cancel rejection' })).status).toBe(409);
  });
});