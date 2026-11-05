import { NextFunction, Request, Response, Router } from 'express';
import Joi from 'joi';
import { Op } from 'sequelize';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { validateRequest } from '../../../shared/validation/validation';
import { buildAuthSecurity } from '../../auth/infrastructure/security';
import { SequelizeAuthUserRepository } from '../../auth/infrastructure/repositories';
import { SequelizeRolePermissionRepository, SequelizeUserRoleAssignmentRepository } from '../../access/infrastructure/repositories';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';
import { createAuthorizationMiddleware, createAuthorizationService } from '../../authorization';
import { createStaffService, WorkforceActor, view, workforceError } from '../application/staff';
import { createShiftService } from '../application/shifts';
import { createAttendanceService } from '../application/attendance';
import { workforceModels, WorkforceModels } from '../infrastructure/models';
import { workforceLeaveModels } from '../infrastructure/leave-models';

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });
const day = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).custom((value: string, helpers) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : helpers.error('date.format');
});
const identifier = Joi.object({ id: uuid.required() }).unknown(false);
const assignmentIds = Joi.object({ id: uuid.required(), assignmentId: uuid.required() }).unknown(false);
const staffCreate = Joi.object({ userId: uuid.required(), primaryOutletId: uuid.required(), firstName: Joi.string().trim().min(1).max(100).required(), lastName: Joi.string().trim().min(1).max(100).required(), displayName: Joi.string().trim().max(200).allow(null, ''), phone: Joi.string().max(50).allow(null, ''), email: Joi.string().email().max(255).allow(null, ''), joiningDate: day.required(), employmentType: Joi.string().valid('FULL_TIME', 'PART_TIME', 'CONTRACT', 'TEMPORARY', 'INTERN', 'CASUAL').required(), departmentId: uuid.allow(null), jobTitleId: uuid.allow(null), notes: Joi.string().max(2000).allow(null, '') }).unknown(false);
const staffUpdate = Joi.object({ firstName: Joi.string().trim().min(1).max(100), lastName: Joi.string().trim().min(1).max(100), displayName: Joi.string().trim().max(200).allow(null, ''), phone: Joi.string().max(50).allow(null, ''), email: Joi.string().email().max(255).allow(null, ''), employmentType: Joi.string().valid('FULL_TIME', 'PART_TIME', 'CONTRACT', 'TEMPORARY', 'INTERN', 'CASUAL'), employmentStatus: Joi.string().valid('ACTIVE', 'INACTIVE', 'SUSPENDED', 'TERMINATED'), departmentId: uuid.allow(null), jobTitleId: uuid.allow(null), notes: Joi.string().max(2000).allow(null, '') }).min(1).unknown(false);
const listStaff = Joi.object({ page: Joi.number().integer().min(1).default(1), pageSize: Joi.number().integer().min(1).max(100).default(20), outletId: uuid, primaryOutletId: uuid, departmentId: uuid, jobTitleId: uuid, employmentStatus: Joi.string().valid('ACTIVE', 'INACTIVE', 'SUSPENDED', 'TERMINATED'), employmentType: Joi.string().valid('FULL_TIME', 'PART_TIME', 'CONTRACT', 'TEMPORARY', 'INTERN', 'CASUAL'), employeeNumber: Joi.string().max(32), search: Joi.string().trim().max(100) }).unknown(false);
const outletCreate = Joi.object({ outletId: uuid.required(), startDate: day.required(), endDate: day.allow(null), isPrimary: Joi.boolean().default(false) }).unknown(false);
const outletUpdate = Joi.object({ endDate: day.allow(null), isPrimary: Joi.boolean(), status: Joi.string().valid('ACTIVE', 'INACTIVE') }).min(1).unknown(false);
const catalogCreate = Joi.object({ name: Joi.string().trim().min(1).max(120).required(), code: Joi.string().trim().uppercase().pattern(/^[A-Z][A-Z0-9_]{0,59}$/).required() }).unknown(false);
const catalogUpdate = Joi.object({ name: Joi.string().trim().min(1).max(120), status: Joi.string().valid('ACTIVE', 'INACTIVE') }).min(1).unknown(false);
const hhmm = Joi.string().pattern(/^([01]\d|2[0-3]):[0-5]\d$/);
const shiftCreate = Joi.object({ outletId: uuid.allow(null), name: Joi.string().trim().min(1).max(120).required(), code: Joi.string().trim().uppercase().pattern(/^[A-Z][A-Z0-9_]{0,59}$/).required(), startTime: hhmm.required(), endTime: hhmm.required(), crossesMidnight: Joi.boolean().required(), breakDurationMinutes: Joi.number().integer().min(0).max(1439).default(0), gracePeriodMinutes: Joi.number().integer().min(0).max(1440).default(0), overtimeAfterMinutes: Joi.number().integer().min(0).max(1440).default(0) }).unknown(false);
const shiftUpdate = Joi.object({ name: Joi.string().trim().min(1).max(120), startTime: hhmm, endTime: hhmm, crossesMidnight: Joi.boolean(), breakDurationMinutes: Joi.number().integer().min(0).max(1439), gracePeriodMinutes: Joi.number().integer().min(0).max(1440), overtimeAfterMinutes: Joi.number().integer().min(0).max(1440), outletId: uuid.allow(null) }).min(1).unknown(false);
const shiftFilters = Joi.object({ outletId: uuid, status: Joi.string().valid('ACTIVE', 'INACTIVE'), page: Joi.number().integer().min(1).default(1), pageSize: Joi.number().integer().min(1).max(100).default(20) }).unknown(false);
const assignmentCreate = Joi.object({ staffProfileId: uuid.required(), outletId: uuid.required(), shiftDefinitionId: uuid.required(), workDate: day.required(), notes: Joi.string().max(2000).allow(null, '') }).unknown(false);
const assignmentFilters = Joi.object({ dateFrom: day, dateTo: day, staffId: uuid, outletId: uuid, shiftDefinitionId: uuid, status: Joi.string().valid('SCHEDULED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'), page: Joi.number().integer().min(1).default(1), pageSize: Joi.number().integer().min(1).max(100).default(20) }).unknown(false);
const timestamp = Joi.string().isoDate().raw();
const checkInBody = Joi.object({ staffProfileId: uuid.required(), outletId: uuid.required(), shiftAssignmentId: uuid, checkInAt: timestamp, source: Joi.string().valid('MANUAL', 'STAFF', 'ADMIN', 'IMPORT').required(), notes: Joi.string().max(2000).allow(null, '') }).unknown(false);
const checkOutBody = Joi.object({ attendanceId: uuid.required(), checkOutAt: timestamp }).unknown(false);
const attendanceStatusBody = Joi.object({ staffProfileId: uuid.required(), outletId: uuid.required(), attendanceDate: day.required(), status: Joi.string().valid('ABSENT', 'HALF_DAY', 'ON_LEAVE', 'OFF_DAY').required(), notes: Joi.string().max(2000).allow(null, '') }).unknown(false);
const breakBody = Joi.object({ type: Joi.string().valid('MEAL', 'REST', 'OTHER').required(), breakStartAt: timestamp }).unknown(false);
const endBreakBody = Joi.object({ breakEndAt: timestamp }).unknown(false);
const correctionBody = Joi.object({ reason: Joi.string().trim().min(3).max(1000).required(), checkInAt: timestamp, checkOutAt: timestamp, totalBreakMinutes: Joi.number().integer().min(0) }).or('checkInAt', 'checkOutAt', 'totalBreakMinutes').unknown(false);
const attendanceFilters = Joi.object({ dateFrom: day, dateTo: day, staffId: uuid, outletId: uuid, status: Joi.string().valid('PRESENT', 'LATE', 'EARLY_LEAVE', 'ABSENT', 'HALF_DAY', 'ON_LEAVE', 'OFF_DAY', 'CORRECTED'), source: Joi.string().valid('MANUAL', 'STAFF', 'ADMIN', 'IMPORT'), page: Joi.number().integer().min(1).default(1), pageSize: Joi.number().integer().min(1).max(100).default(20) }).unknown(false);
const breakIds = Joi.object({ id: uuid.required(), breakId: uuid.required() }).unknown(false);
const availabilityCreate = Joi.object({ dayOfWeek: Joi.number().integer().min(0).max(6).required(), availableFrom: hhmm.allow(null), availableTo: hhmm.allow(null), isAvailable: Joi.boolean().required(), effectiveFrom: day.required(), effectiveTo: day.allow(null) }).unknown(false);
const availabilityUpdate = Joi.object({ dayOfWeek: Joi.number().integer().min(0).max(6), availableFrom: hhmm.allow(null), availableTo: hhmm.allow(null), isAvailable: Joi.boolean(), effectiveFrom: day, effectiveTo: day.allow(null) }).min(1).unknown(false);

function asyncRoute(handler: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction): void => { void handler(req, res).catch(next); };
}

function actor(req: Request): WorkforceActor {
  const context = req.context;
  if (!context?.organizationId || !context.workspaceId || !context.restaurantId || !context.authenticatedUserId) throw new AppError('UNAUTHORIZED', 'Restaurant authentication required.', 401);
  return { organizationId: context.organizationId, workspaceId: context.workspaceId, restaurantId: context.restaurantId, outletId: context.outletId, userId: context.authenticatedUserId, sessionId: context.sessionId, requestId: context.requestId ?? req.requestId };
}

export function createWorkforceRouter(dependencies: { config: AppConfig; databaseManager: DatabaseManager }): Router {
  const router = Router();
  const sequelize = dependencies.databaseManager.connect();
  if (!sequelize) {
    router.use('/workforce', (_req, _res, next) => next(new AppError('DATABASE_ERROR', 'Workforce requires a configured database.', 503)));
    return router;
  }
  const connection = sequelize;
  const models = workforceModels(sequelize);
  const staff = createStaffService(sequelize, models);
  const shifts = createShiftService(sequelize, models, workforceLeaveModels(sequelize));
  const attendance = createAttendanceService(sequelize, models, workforceLeaveModels(sequelize));
  const { authMiddleware } = buildAuthSecurity(dependencies.config, dependencies.databaseManager);
  const authorization = createAuthorizationService({ users: new SequelizeAuthUserRepository(), assignments: new SequelizeUserRoleAssignmentRepository(), rolePermissions: new SequelizeRolePermissionRepository(), organizations: new SequelizeOrganizationRepository(), workspaces: new SequelizeWorkspaceRepository(), restaurants: new SequelizeRestaurantRepository(), outlets: new SequelizeOutletRepository() });
  const permit = (domain: string, action: 'READ' | 'CREATE' | 'UPDATE' | 'DELETE' | 'DEACTIVATE' | 'CONFIRM' | 'CANCEL' | 'NO_SHOW' | 'CHECK_IN' | 'CHECK_OUT' | 'CORRECT') => {
    const resolveScope = (req: Request) => {
      const outletId = domain === 'workforce-attendance' ? (req.body?.outletId ?? req.context?.outletId) : null;
      if (outletId) return { scopeType: 'OUTLET' as const, scopeId: String(outletId) };
      return req.context?.restaurantId ? { scopeType: 'RESTAURANT' as const, scopeId: req.context.restaurantId } : null;
    };
    return createAuthorizationMiddleware(authorization, { capability: (req) => ({ domain, action, scope: resolveScope(req)?.scopeType ?? 'RESTAURANT' }), resolveScope });
  };
  const route = (handler: (req: Request, res: Response) => Promise<void>) => asyncRoute(handler);
  const key = (req: Request): string => req.header('Idempotency-Key')?.trim() ?? '';
  router.use('/workforce', authMiddleware);

  router.post('/workforce/staff', validateRequest({ body: staffCreate }), permit('workforce-staff', 'CREATE'), route(async (req, res) => { res.status(201).json({ data: await staff.create(actor(req), req.body) }); }));
  router.get('/workforce/staff', validateRequest({ query: listStaff }), permit('workforce-staff', 'READ'), route(async (req, res) => { res.json(await staff.list(actor(req), req.query as Record<string, unknown>)); }));
  router.get('/workforce/staff/:id', validateRequest({ params: identifier }), permit('workforce-staff', 'READ'), route(async (req, res) => { res.json({ data: view(await staff.staff(actor(req), req.params['id']!)) }); }));
  router.patch('/workforce/staff/:id', validateRequest({ params: identifier, body: staffUpdate }), permit('workforce-staff', 'UPDATE'), route(async (req, res) => { res.json({ data: await staff.update(actor(req), req.params['id']!, req.body) }); }));
  router.post('/workforce/staff/:id/deactivate', validateRequest({ params: identifier }), permit('workforce-staff', 'DEACTIVATE'), route(async (req, res) => { res.json({ data: await staff.changeStatus(actor(req), req.params['id']!, 'INACTIVE') }); }));
  router.post('/workforce/staff/:id/reactivate', validateRequest({ params: identifier }), permit('workforce-staff', 'DEACTIVATE'), route(async (req, res) => { res.json({ data: await staff.changeStatus(actor(req), req.params['id']!, 'ACTIVE') }); }));
  router.get('/workforce/staff/:id/outlets', validateRequest({ params: identifier }), permit('workforce-outlet-assignments', 'READ'), route(async (req, res) => { res.json({ data: await staff.outletAssignments(actor(req), req.params['id']!) }); }));
  router.post('/workforce/staff/:id/outlets', validateRequest({ params: identifier, body: outletCreate }), permit('workforce-outlet-assignments', 'CREATE'), route(async (req, res) => { res.status(201).json({ data: await staff.addOutlet(actor(req), req.params['id']!, req.body) }); }));
  router.patch('/workforce/staff/:id/outlets/:assignmentId', validateRequest({ params: assignmentIds, body: outletUpdate }), permit('workforce-outlet-assignments', 'UPDATE'), route(async (req, res) => {
    const current = actor(req);
    await staff.staff(current, req.params['id']!);
    const record = await models.outlets.findOne({ where: { id: req.params['assignmentId'], staffProfileId: req.params['id'], restaurantId: current.restaurantId } });
    if (!record) workforceError('Outlet assignment not found.', 404);
    if (req.body.isPrimary !== undefined && req.body.isPrimary !== record.get('isPrimary')) workforceError('Primary outlet must be changed through an explicit reassignment.', 409);
    if (req.body.endDate && String(req.body.endDate) < String(record.get('startDate'))) workforceError('End date precedes start date.');
    if (record.get('isPrimary') && req.body.status === 'INACTIVE') workforceError('Primary outlet cannot be deactivated while assigned.', 409);
    const updated = await sequelize.transaction(async (transaction) => { await record.update(req.body, { transaction }); await staff.audit(current, 'UPDATE', 'STAFF_OUTLET_ASSIGNMENT', String(record.get('id')), transaction, undefined, { status: record.get('status') }, String(record.get('outletId'))); return view(record); });
    res.json({ data: updated });
  }));
  router.delete('/workforce/staff/:id/outlets/:assignmentId', validateRequest({ params: assignmentIds }), permit('workforce-outlet-assignments', 'DELETE'), route(async (req, res) => {
    const current = actor(req);
    await staff.staff(current, req.params['id']!);
    const record = await models.outlets.findOne({ where: { id: req.params['assignmentId'], staffProfileId: req.params['id'], restaurantId: current.restaurantId } });
    if (!record) workforceError('Outlet assignment not found.', 404);
    if (record.get('isPrimary') === true) workforceError('Primary outlet cannot be removed while assigned.', 409);
    await sequelize.transaction(async (transaction) => { await record.update({ status: 'INACTIVE' }, { transaction }); await staff.audit(current, 'DELETE', 'STAFF_OUTLET_ASSIGNMENT', String(record.get('id')), transaction, undefined, { status: 'INACTIVE' }, String(record.get('outletId'))); });
    res.json({ data: view(record) });
  }));

  function catalogRoutes(path: 'departments' | 'job-titles', model: WorkforceModels['departments'], domain: string): void {
    const resource = path === 'departments' ? 'STAFF_DEPARTMENT' : 'STAFF_JOB_TITLE';
    router.get(`/workforce/${path}`, permit(domain, 'READ'), route(async (req, res) => { res.json({ data: (await model.findAll({ where: { restaurantId: actor(req).restaurantId }, order: [['code', 'ASC']] })).map(view) }); }));
    router.post(`/workforce/${path}`, validateRequest({ body: catalogCreate }), permit(domain, 'CREATE'), route(async (req, res) => {
      const current = actor(req);
      const created = await connection.transaction(async (transaction) => { const item = await model.create({ ...req.body, restaurantId: current.restaurantId, status: 'ACTIVE' }, { transaction }); await staff.audit(current, 'CREATE', resource, String(item.get('id')), transaction, undefined, { code: item.get('code') }); return view(item); });
      res.status(201).json({ data: created });
    }));
    router.patch(`/workforce/${path}/:id`, validateRequest({ params: identifier, body: catalogUpdate }), permit(domain, 'UPDATE'), route(async (req, res) => {
      const current = actor(req);
      const item = await model.findOne({ where: { id: req.params['id'], restaurantId: current.restaurantId } });
      if (!item) workforceError('Catalog entry not found.', 404);
      await connection.transaction(async (transaction) => { await item.update(req.body, { transaction }); await staff.audit(current, 'UPDATE', resource, String(item.get('id')), transaction, undefined, { status: item.get('status') }); });
      res.json({ data: view(item) });
    }));
    router.delete(`/workforce/${path}/:id`, validateRequest({ params: identifier }), permit(domain, 'DELETE'), route(async (req, res) => {
      const current = actor(req);
      const item = await model.findOne({ where: { id: req.params['id'], restaurantId: current.restaurantId } });
      if (!item) workforceError('Catalog entry not found.', 404);
      await connection.transaction(async (transaction) => { await item.update({ status: 'INACTIVE' }, { transaction }); await staff.audit(current, 'DELETE', resource, String(item.get('id')), transaction, undefined, { status: item.get('status') }); });
      res.json({ data: view(item) });
    }));
  }
  catalogRoutes('departments', models.departments, 'workforce-departments');
  catalogRoutes('job-titles', models.jobTitles, 'workforce-job-titles');

  router.post('/workforce/shifts', validateRequest({ body: shiftCreate }), permit('workforce-shifts', 'CREATE'), route(async (req, res) => { res.status(201).json({ data: await shifts.create(actor(req), req.body) }); }));
  router.get('/workforce/shifts', validateRequest({ query: shiftFilters }), permit('workforce-shifts', 'READ'), route(async (req, res) => {
    const current = actor(req); const query = req.query;
    if (query['outletId']) await staff.checkOutlet(current, String(query['outletId']));
    const where: Record<string, unknown> = { restaurantId: current.restaurantId };
    if (query['outletId']) where['outletId'] = query['outletId'];
    if (query['status']) where['status'] = query['status'];
    const page = Number(query['page']); const pageSize = Number(query['pageSize']);
    const result = await models.shifts.findAndCountAll({ where, order: [['createdAt', 'DESC'], ['id', 'DESC']], limit: pageSize, offset: (page - 1) * pageSize });
    res.json({ data: result.rows.map(view), pagination: { page, pageSize, total: result.count, totalPages: Math.ceil(result.count / pageSize) } });
  }));
  router.get('/workforce/shifts/:id', validateRequest({ params: identifier }), permit('workforce-shifts', 'READ'), route(async (req, res) => { res.json({ data: view(await shifts.definition(actor(req), req.params['id']!)) }); }));
  router.patch('/workforce/shifts/:id', validateRequest({ params: identifier, body: shiftUpdate }), permit('workforce-shifts', 'UPDATE'), route(async (req, res) => { res.json({ data: await shifts.update(actor(req), req.params['id']!, req.body) }); }));
  router.post('/workforce/shifts/:id/deactivate', validateRequest({ params: identifier }), permit('workforce-shifts', 'DEACTIVATE'), route(async (req, res) => { res.json({ data: await shifts.update(actor(req), req.params['id']!, { status: 'INACTIVE' }) }); }));

  router.post('/workforce/shift-assignments', validateRequest({ body: assignmentCreate }), permit('workforce-shift-assignments', 'CREATE'), route(async (req, res) => { res.status(201).json({ data: await shifts.schedule(actor(req), req.body, key(req)) }); }));
  router.get('/workforce/shift-assignments', validateRequest({ query: assignmentFilters }), permit('workforce-shift-assignments', 'READ'), route(async (req, res) => {
    const current = actor(req); const query = req.query;
    if (query['outletId']) await staff.checkOutlet(current, String(query['outletId']));
    const where: Record<string, unknown> = { restaurantId: current.restaurantId };
    for (const [key, value] of [['staffId', 'staffProfileId'], ['outletId', 'outletId'], ['shiftDefinitionId', 'shiftDefinitionId'], ['status', 'status']] as const) if (query[key]) where[value] = query[key];
    if (query['dateFrom'] || query['dateTo']) where['workDate'] = { ...(query['dateFrom'] ? { [Op.gte]: query['dateFrom'] } : {}), ...(query['dateTo'] ? { [Op.lte]: query['dateTo'] } : {}) };
    const page = Number(query['page']); const pageSize = Number(query['pageSize']);
    const result = await models.assignments.findAndCountAll({ where, order: [['scheduledStartAt', 'DESC'], ['id', 'DESC']], limit: pageSize, offset: (page - 1) * pageSize });
    res.json({ data: result.rows.map(view), pagination: { page, pageSize, total: result.count, totalPages: Math.ceil(result.count / pageSize) } });
  }));
  router.get('/workforce/shift-assignments/:id', validateRequest({ params: identifier }), permit('workforce-shift-assignments', 'READ'), route(async (req, res) => { res.json({ data: view(await shifts.assignment(actor(req), req.params['id']!)) }); }));
  router.patch('/workforce/shift-assignments/:id', validateRequest({ params: identifier, body: Joi.object({ notes: Joi.string().max(2000).allow(null, '') }).min(1).unknown(false) }), permit('workforce-shift-assignments', 'UPDATE'), route(async (req, res) => {
    const current = actor(req); const assignment = await shifts.assignment(current, req.params['id']!);
    const updated = await connection.transaction(async (transaction) => { await assignment.update(req.body, { transaction }); await staff.audit(current, 'UPDATE', 'SHIFT_ASSIGNMENT', String(assignment.get('id')), transaction, undefined, { notes: 'updated' }, String(assignment.get('outletId'))); return view(assignment); });
    res.json({ data: updated });
  }));
  for (const [command, status, action] of [['confirm', 'CONFIRMED', 'CONFIRM'], ['cancel', 'CANCELLED', 'CANCEL'], ['no-show', 'NO_SHOW', 'NO_SHOW']] as const) {
    router.post(`/workforce/shift-assignments/:id/${command}`, validateRequest({ params: identifier }), permit('workforce-shift-assignments', action), route(async (req, res) => { res.json({ data: await shifts.transition(actor(req), req.params['id']!, status) }); }));
  }

  router.post('/workforce/attendance/check-in', validateRequest({ body: checkInBody }), permit('workforce-attendance', 'CHECK_IN'), route(async (req, res) => { res.status(201).json({ data: await attendance.checkIn(actor(req), key(req), req.body) }); }));
  router.post('/workforce/attendance/check-out', validateRequest({ body: checkOutBody }), permit('workforce-attendance', 'CHECK_OUT'), route(async (req, res) => { res.json({ data: await attendance.checkOut(actor(req), key(req), req.body) }); }));
  router.post('/workforce/attendance/status', validateRequest({ body: attendanceStatusBody }), permit('workforce-attendance', 'UPDATE'), route(async (req, res) => { res.status(201).json({ data: await attendance.setStatus(actor(req), key(req), req.body) }); }));
  router.get('/workforce/attendance', validateRequest({ query: attendanceFilters }), permit('workforce-attendance', 'READ'), route(async (req, res) => { res.json(await attendance.list(actor(req), req.query as Record<string, unknown>)); }));
  router.get('/workforce/attendance/:id', validateRequest({ params: identifier }), permit('workforce-attendance', 'READ'), route(async (req, res) => { res.json({ data: view(await attendance.get(actor(req), req.params['id']!)) }); }));
  router.post('/workforce/attendance/:id/breaks/start', validateRequest({ params: identifier, body: breakBody }), permit('workforce-attendance', 'UPDATE'), route(async (req, res) => { res.status(201).json({ data: await attendance.startBreak(actor(req), key(req), req.params['id']!, req.body) }); }));
  router.post('/workforce/attendance/:id/breaks/:breakId/end', validateRequest({ params: breakIds, body: endBreakBody }), permit('workforce-attendance', 'UPDATE'), route(async (req, res) => { res.json({ data: await attendance.endBreak(actor(req), key(req), req.params['id']!, req.params['breakId']!, req.body) }); }));
  router.get('/workforce/attendance/:id/breaks', validateRequest({ params: identifier }), permit('workforce-attendance', 'READ'), route(async (req, res) => {
    const record = await attendance.get(actor(req), req.params['id']!);
    res.json({ data: (await models.breaks.findAll({ where: { attendanceRecordId: record.get('id') }, order: [['breakStartAt', 'ASC']] })).map(view) });
  }));
  router.patch('/workforce/attendance/:id/correction', validateRequest({ params: identifier, body: correctionBody }), permit('workforce-attendance', 'CORRECT'), route(async (req, res) => { res.json({ data: await attendance.correct(actor(req), req.params['id']!, req.body) }); }));

  const availabilityPath = '/workforce/staff/:id/availability';
  router.get(availabilityPath, validateRequest({ params: identifier }), permit('workforce-availability', 'READ'), route(async (req, res) => { const current = actor(req); await staff.staff(current, req.params['id']!); res.json({ data: (await models.availability.findAll({ where: { staffProfileId: req.params['id'], restaurantId: current.restaurantId }, order: [['dayOfWeek', 'ASC'], ['effectiveFrom', 'DESC']] })).map(view) }); }));
  router.post(availabilityPath, validateRequest({ params: identifier, body: availabilityCreate }), permit('workforce-availability', 'CREATE'), route(async (req, res) => {
    const current = actor(req); await staff.staff(current, req.params['id']!);
    if ((req.body.effectiveTo && req.body.effectiveTo < req.body.effectiveFrom) || (req.body.isAvailable && (!req.body.availableFrom || !req.body.availableTo || req.body.availableFrom >= req.body.availableTo))) workforceError('Invalid availability interval.');
    const created = await connection.transaction(async (transaction) => { const item = await models.availability.create({ ...req.body, staffProfileId: req.params['id'], restaurantId: current.restaurantId, effectiveTo: req.body.effectiveTo ?? null, availableFrom: req.body.availableFrom ?? null, availableTo: req.body.availableTo ?? null }, { transaction }); await staff.audit(current, 'CREATE', 'STAFF_AVAILABILITY', String(item.get('id')), transaction); return view(item); });
    res.status(201).json({ data: created });
  }));
  router.patch(`${availabilityPath}/:availabilityId`, validateRequest({ params: Joi.object({ id: uuid.required(), availabilityId: uuid.required() }).unknown(false), body: availabilityUpdate }), permit('workforce-availability', 'UPDATE'), route(async (req, res) => {
    const current = actor(req); await staff.staff(current, req.params['id']!);
    const item = await models.availability.findOne({ where: { id: req.params['availabilityId'], staffProfileId: req.params['id'], restaurantId: current.restaurantId } });
    if (!item) workforceError('Availability not found.', 404);
    const updated = { ...view(item), ...req.body };
    if ((updated['effectiveTo'] && updated['effectiveTo'] < updated['effectiveFrom']) || (updated['isAvailable'] && (!updated['availableFrom'] || !updated['availableTo'] || updated['availableFrom'] >= updated['availableTo']))) workforceError('Invalid availability interval.');
    await connection.transaction(async (transaction) => { await item.update(req.body, { transaction }); await staff.audit(current, 'UPDATE', 'STAFF_AVAILABILITY', String(item.get('id')), transaction); });
    res.json({ data: view(item) });
  }));
  router.delete(`${availabilityPath}/:availabilityId`, validateRequest({ params: Joi.object({ id: uuid.required(), availabilityId: uuid.required() }).unknown(false) }), permit('workforce-availability', 'DELETE'), route(async (req, res) => {
    const current = actor(req); await staff.staff(current, req.params['id']!);
    const item = await models.availability.findOne({ where: { id: req.params['availabilityId'], staffProfileId: req.params['id'], restaurantId: current.restaurantId } });
    if (!item) workforceError('Availability not found.', 404);
    await connection.transaction(async (transaction) => { await staff.audit(current, 'DELETE', 'STAFF_AVAILABILITY', String(item.get('id')), transaction); await item.destroy({ transaction }); });
    res.json({ data: { id: req.params['availabilityId'] } });
  }));

  return router;
}