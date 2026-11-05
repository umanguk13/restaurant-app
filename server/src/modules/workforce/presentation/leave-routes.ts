import { NextFunction, Request, Response, Router } from 'express';
import Joi from 'joi';
import { Op, QueryTypes } from 'sequelize';
import { AppConfig } from '../../../config/app.config';
import { DatabaseManager } from '../../../infrastructure/database/sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { validateRequest } from '../../../shared/validation/validation';
import { buildAuthSecurity } from '../../auth/infrastructure/security';
import { SequelizeAuthUserRepository } from '../../auth/infrastructure/repositories';
import { SequelizeRolePermissionRepository, SequelizeUserRoleAssignmentRepository } from '../../access/infrastructure/repositories';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../tenancy/infrastructure/repositories';
import { createAuthorizationMiddleware, createAuthorizationService } from '../../authorization';
import { createStaffService, view, WorkforceActor, workforceError } from '../application/staff';
import { createLeaveService } from '../application/leave';
import { createShiftService } from '../application/shifts';
import { createWorkforceCalendar } from '../application/calendar';
import { workforceModels } from '../infrastructure/models';
import { workforceLeaveModels, WorkforceLeaveModels } from '../infrastructure/leave-models';

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });
const day = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).custom((value: string, helpers) => { const date = new Date(`${value}T00:00:00.000Z`); return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : helpers.error('date.format'); });
const hhmm = Joi.string().pattern(/^([01]\d|2[0-3]):[0-5]\d$/);
const nonnegative = Joi.string().pattern(/^(0|[1-9]\d{0,7})(\.\d{1,4})?$/);
const params = Joi.object({ id: uuid.required() }).unknown(false);
const list = Joi.object({ page: Joi.number().integer().min(1).default(1), pageSize: Joi.number().integer().min(1).max(100).default(20), staffId: uuid, outletId: uuid, leaveTypeId: uuid, status: Joi.string().max(24), dateFrom: day, dateTo: day, year: Joi.number().integer().min(2000).max(2200) }).unknown(false);
const typeCreate = Joi.object({ code: Joi.string().uppercase().pattern(/^[A-Z][A-Z0-9_]{0,59}$/).required(), name: Joi.string().trim().min(1).max(120).required(), description: Joi.string().max(2000).allow(null, ''), isPaid: Joi.boolean().required(), requiresApproval: Joi.boolean().required(), allowHalfDay: Joi.boolean().required(), allowHourly: Joi.boolean().required(), requiresReason: Joi.boolean().required(), maxConsecutiveDays: Joi.number().integer().positive().allow(null) }).unknown(false);
const typeUpdate = Joi.object({ name: Joi.string().trim().min(1).max(120), description: Joi.string().max(2000).allow(null, ''), isPaid: Joi.boolean(), requiresApproval: Joi.boolean(), allowHalfDay: Joi.boolean(), allowHourly: Joi.boolean(), requiresReason: Joi.boolean(), maxConsecutiveDays: Joi.number().integer().positive().allow(null) }).min(1).unknown(false);
const policyCreate = Joi.object({ leaveTypeId: uuid.required(), annualAllocation: nonnegative.required(), carryForwardAllowed: Joi.boolean().required(), maxCarryForwardDays: nonnegative.required(), allowNegativeBalance: Joi.boolean().required(), minNoticeDays: Joi.number().integer().min(0).required(), maxConsecutiveDays: Joi.number().integer().positive().allow(null), effectiveFrom: day.required(), effectiveTo: day.allow(null) }).unknown(false);
const policyUpdate = Joi.object({ annualAllocation: nonnegative, carryForwardAllowed: Joi.boolean(), maxCarryForwardDays: nonnegative, allowNegativeBalance: Joi.boolean(), minNoticeDays: Joi.number().integer().min(0), maxConsecutiveDays: Joi.number().integer().positive().allow(null), effectiveFrom: day, effectiveTo: day.allow(null) }).min(1).unknown(false);
const balanceCreate = Joi.object({ staffProfileId: uuid.required(), leaveTypeId: uuid.required(), year: Joi.number().integer().min(2000).max(2200).required(), allocatedDays: nonnegative.required(), carriedForwardDays: nonnegative.default('0') }).unknown(false);
const balanceUpdate = Joi.object({ allocatedDays: nonnegative, carriedForwardDays: nonnegative }).min(1).unknown(false);
const requestCreate = Joi.object({ staffProfileId: uuid.required(), outletId: uuid.allow(null), leaveTypeId: uuid.required(), startDate: day.required(), endDate: day.required(), startTime: hhmm, endTime: hhmm, isHalfDay: Joi.boolean().default(false), reason: Joi.string().max(2000).allow(null, '') }).unknown(false);
const requestUpdate = Joi.object({ outletId: uuid.allow(null), leaveTypeId: uuid, startDate: day, endDate: day, startTime: hhmm.allow(null), endTime: hhmm.allow(null), isHalfDay: Joi.boolean(), reason: Joi.string().max(2000).allow(null, '') }).min(1).unknown(false);
const reason = Joi.object({ reason: Joi.string().trim().min(3).max(1000).required() }).unknown(false);
const holidayCreate = Joi.object({ outletId: uuid.allow(null), name: Joi.string().trim().min(1).max(120).required(), holidayDate: day.required(), holidayType: Joi.string().valid('PUBLIC', 'RESTAURANT', 'OUTLET', 'OPTIONAL', 'OTHER').required(), description: Joi.string().max(2000).allow(null, '') }).unknown(false);
const holidayUpdate = Joi.object({ name: Joi.string().trim().min(1).max(120), holidayDate: day, holidayType: Joi.string().valid('PUBLIC', 'RESTAURANT', 'OUTLET', 'OPTIONAL', 'OTHER'), outletId: uuid.allow(null), description: Joi.string().max(2000).allow(null, '') }).min(1).unknown(false);
const workdayCreate = Joi.object({ outletId: uuid.allow(null), dayOfWeek: Joi.number().integer().min(0).max(6).required(), isWorkingDay: Joi.boolean().required(), defaultShiftDefinitionId: uuid.allow(null) }).unknown(false);
const workdayUpdate = Joi.object({ outletId: uuid.allow(null), dayOfWeek: Joi.number().integer().min(0).max(6), isWorkingDay: Joi.boolean(), defaultShiftDefinitionId: uuid.allow(null) }).min(1).unknown(false);
const overrideBody = Joi.object({ staffProfileId: uuid.required(), outletId: uuid.required(), shiftDefinitionId: uuid.required(), workDate: day.required(), notes: Joi.string().max(2000).allow(null, ''), reason: Joi.string().trim().min(3).max(1000).required() }).unknown(false);
const calendarQuery = Joi.object({ dateFrom: day.required(), dateTo: day.required(), outletId: uuid, staffId: uuid, page: Joi.number().integer().min(1).default(1), pageSize: Joi.number().integer().min(1).max(100).default(50) }).unknown(false);

function asyncRoute(handler: (req: Request, res: Response) => Promise<void>) { return (req: Request, res: Response, next: NextFunction): void => { void handler(req, res).catch(next); }; }
function actor(req: Request): WorkforceActor {
  const context = req.context;
  if (!context?.authenticatedUserId || !context.organizationId || !context.workspaceId || !context.restaurantId) throw new AppError('UNAUTHORIZED', 'Restaurant authentication required.', 401);
  return { userId: context.authenticatedUserId, organizationId: context.organizationId, workspaceId: context.workspaceId, restaurantId: context.restaurantId, outletId: context.outletId, sessionId: context.sessionId, requestId: context.requestId ?? req.requestId };
}

export function createWorkforceLeaveRouter(dependencies: { config: AppConfig; databaseManager: DatabaseManager }): Router {
  const router = Router();
  const sequelize = dependencies.databaseManager.connect();
  if (!sequelize) { router.use('/workforce', (_req, _res, next) => next(new AppError('DATABASE_ERROR', 'Workforce leave requires a database.', 503))); return router; }
  const models = workforceLeaveModels(sequelize);
  const workforce = workforceModels(sequelize);
  const staff = createStaffService(sequelize, workforce);
  const leave = createLeaveService(sequelize, workforce, models);
  const shifts = createShiftService(sequelize, workforce, models);
  const calendar = createWorkforceCalendar(sequelize, workforce, models);
  const auth = buildAuthSecurity(dependencies.config, dependencies.databaseManager);
  const authorization = createAuthorizationService({ users: new SequelizeAuthUserRepository(), assignments: new SequelizeUserRoleAssignmentRepository(), rolePermissions: new SequelizeRolePermissionRepository(), organizations: new SequelizeOrganizationRepository(), workspaces: new SequelizeWorkspaceRepository(), restaurants: new SequelizeRestaurantRepository(), outlets: new SequelizeOutletRepository() });
  const permit = (domain: string, action: 'READ' | 'CREATE' | 'UPDATE' | 'DEACTIVATE' | 'SUBMIT' | 'APPROVE' | 'REJECT' | 'CANCEL' | 'DELETE' | 'OVERRIDE') => createAuthorizationMiddleware(authorization, { capability: { domain, action, scope: 'RESTAURANT' }, resolveScope: (req) => req.context?.restaurantId ? { scopeType: 'RESTAURANT', scopeId: req.context.restaurantId } : null });
  const handler = (fn: (req: Request, res: Response) => Promise<void>) => asyncRoute(fn);
  const key = (req: Request) => req.header('Idempotency-Key')?.trim() ?? '';
  const page = async (req: Request, res: Response, table: WorkforceLeaveModels[keyof WorkforceLeaveModels], extra: Record<string, unknown> = {}) => {
    const current = actor(req); const query = req.query;
    const where: Record<string, unknown> = { restaurantId: current.restaurantId, ...extra };
    const allowed = table === models.types ? ['status'] : table === models.policies ? ['leaveTypeId', 'status'] : table === models.balances ? ['staffId', 'leaveTypeId', 'year', 'status'] : table === models.requests ? ['staffId', 'leaveTypeId', 'outletId', 'status', 'dateFrom', 'dateTo'] : ['outletId', 'status'];
    for (const field of ['staffId', 'leaveTypeId', 'outletId', 'status', 'year', 'dateFrom', 'dateTo']) if (query[field] && !allowed.includes(field)) workforceError(`Filter ${field} is not supported on this resource.`);
    for (const [param, field] of [['staffId', 'staffProfileId'], ['leaveTypeId', 'leaveTypeId'], ['outletId', 'outletId'], ['status', 'status'], ['year', 'year']] as const) if (query[param]) where[field] = query[param];
    if (current.outletId && query['outletId'] && query['outletId'] !== current.outletId) workforceError('Outlet not found.', 404);
    if (query['outletId']) await staff.checkOutlet(current, String(query['outletId']));
    if (query['staffId']) await staff.staff(current, String(query['staffId']));
    if (table === models.requests && (query['dateFrom'] || query['dateTo'])) {
      if (query['dateFrom']) where['endDate'] = { [Op.gte]: query['dateFrom'] };
      if (query['dateTo']) where['startDate'] = { [Op.lte]: query['dateTo'] };
    }
    const currentPage = Number(query['page']); const pageSize = Number(query['pageSize']);
    const result = await table.findAndCountAll({ where, limit: pageSize, offset: (currentPage - 1) * pageSize, order: [['createdAt', 'DESC'], ['id', 'DESC']] });
    res.json({ data: result.rows.map(view), pagination: { page: currentPage, pageSize, total: result.count, totalPages: Math.ceil(result.count / pageSize) } });
  };
  router.use('/workforce', auth.authMiddleware);

  router.post('/workforce/leave-types', validateRequest({ body: typeCreate }), permit('workforce-leave-types', 'CREATE'), handler(async (req, res) => {
    const current = actor(req);
    const created = await sequelize.transaction(async (transaction) => { const item = await models.types.create({ ...req.body, organizationId: current.organizationId, workspaceId: current.workspaceId, restaurantId: current.restaurantId, status: 'ACTIVE', description: req.body.description ?? null, maxConsecutiveDays: req.body.maxConsecutiveDays ?? null }, { transaction }); await staff.audit(current, 'CREATE', 'LEAVE_TYPE', String(item.get('id')), transaction, undefined, { code: item.get('code') }); return view(item); });
    res.status(201).json({ data: created });
  }));
  router.get('/workforce/leave-types', validateRequest({ query: list }), permit('workforce-leave-types', 'READ'), handler((req, res) => page(req, res, models.types)));
  router.get('/workforce/leave-types/:id', validateRequest({ params }), permit('workforce-leave-types', 'READ'), handler(async (req, res) => { res.json({ data: view(await leave.owned(actor(req), models.types, req.params['id']!)) }); }));
  router.patch('/workforce/leave-types/:id', validateRequest({ params, body: typeUpdate }), permit('workforce-leave-types', 'UPDATE'), handler(async (req, res) => {
    const current = actor(req); const item = await leave.owned(current, models.types, req.params['id']!);
    await sequelize.transaction(async (transaction) => { await item.update(req.body, { transaction }); await staff.audit(current, 'UPDATE', 'LEAVE_TYPE', String(item.get('id')), transaction, undefined, { status: item.get('status') }); });
    res.json({ data: view(item) });
  }));
  router.post('/workforce/leave-types/:id/deactivate', validateRequest({ params }), permit('workforce-leave-types', 'DEACTIVATE'), handler(async (req, res) => {
    const current = actor(req); const item = await leave.owned(current, models.types, req.params['id']!);
    await sequelize.transaction(async (transaction) => { await item.update({ status: 'INACTIVE' }, { transaction }); await staff.audit(current, 'UPDATE', 'LEAVE_TYPE', String(item.get('id')), transaction, { status: 'ACTIVE' }, { status: 'INACTIVE' }); });
    res.json({ data: view(item) });
  }));

  router.post('/workforce/leave-policies', validateRequest({ body: policyCreate }), permit('workforce-leave-policies', 'CREATE'), handler(async (req, res) => {
    const current = actor(req); await leave.leaveType(current, req.body.leaveTypeId);
    if (req.body.effectiveTo && req.body.effectiveTo < req.body.effectiveFrom) workforceError('Policy dates are invalid.');
    const created = await sequelize.transaction(async (transaction) => { const item = await models.policies.create({ ...req.body, restaurantId: current.restaurantId, effectiveTo: req.body.effectiveTo ?? null, maxConsecutiveDays: req.body.maxConsecutiveDays ?? null, status: 'ACTIVE' }, { transaction }); await staff.audit(current, 'CREATE', 'LEAVE_POLICY', String(item.get('id')), transaction, undefined, { leaveTypeId: req.body.leaveTypeId }); return view(item); });
    res.status(201).json({ data: created });
  }));
  router.get('/workforce/leave-policies', validateRequest({ query: list }), permit('workforce-leave-policies', 'READ'), handler((req, res) => page(req, res, models.policies)));
  router.get('/workforce/leave-policies/:id', validateRequest({ params }), permit('workforce-leave-policies', 'READ'), handler(async (req, res) => { res.json({ data: view(await leave.owned(actor(req), models.policies, req.params['id']!)) }); }));
  router.patch('/workforce/leave-policies/:id', validateRequest({ params, body: policyUpdate }), permit('workforce-leave-policies', 'UPDATE'), handler(async (req, res) => {
    const current = actor(req); const item = await leave.owned(current, models.policies, req.params['id']!);
    const merged = { ...view(item), ...req.body }; if (merged['effectiveTo'] && merged['effectiveTo'] < merged['effectiveFrom']) workforceError('Policy dates are invalid.');
    await sequelize.transaction(async (transaction) => { await item.update(req.body, { transaction }); await staff.audit(current, 'UPDATE', 'LEAVE_POLICY', String(item.get('id')), transaction); });
    res.json({ data: view(item) });
  }));
  router.post('/workforce/leave-policies/:id/deactivate', validateRequest({ params }), permit('workforce-leave-policies', 'DEACTIVATE'), handler(async (req, res) => {
    const current = actor(req); const item = await leave.owned(current, models.policies, req.params['id']!);
    await sequelize.transaction(async (transaction) => { await item.update({ status: 'INACTIVE' }, { transaction }); await staff.audit(current, 'UPDATE', 'LEAVE_POLICY', String(item.get('id')), transaction, { status: item.get('status') }, { status: 'INACTIVE' }); });
    res.json({ data: view(item) });
  }));

  router.post('/workforce/leave-balances', validateRequest({ body: balanceCreate }), permit('workforce-leave-balances', 'CREATE'), handler(async (req, res) => {
    const current = actor(req);
    const created = await leave.command(current, key(req), 'balance-create', req.body, async (transaction) => {
      await staff.staff(current, req.body.staffProfileId, transaction); await leave.leaveType(current, req.body.leaveTypeId, transaction);
      const activePolicy = await leave.policy(current, req.body.leaveTypeId, `${req.body.year}-01-01`, transaction);
      const [valid] = await sequelize.query<{ valid: boolean }>('SELECT CAST(:carry AS numeric)<=CAST(:maximum AS numeric) AND CAST(:carry AS numeric)+CAST(:allocated AS numeric)>=0 AS valid', { replacements: { carry: req.body.carriedForwardDays, maximum: activePolicy.get('maxCarryForwardDays'), allocated: req.body.allocatedDays }, type: QueryTypes.SELECT, transaction });
      if ((!activePolicy.get('carryForwardAllowed') && req.body.carriedForwardDays !== '0' && req.body.carriedForwardDays !== '0.0000') || !valid.valid) workforceError('Invalid carry-forward allocation.');
      const item = await models.balances.create({ ...req.body, restaurantId: current.restaurantId, usedDays: '0', pendingDays: '0', status: 'ACTIVE' }, { transaction }); await item.reload({ transaction }); await staff.audit(current, 'CREATE', 'LEAVE_BALANCE', String(item.get('id')), transaction, undefined, { allocatedDays: item.get('allocatedDays') }); return view(item);
    });
    res.status(201).json({ data: created });
  }));
  router.get('/workforce/leave-balances', validateRequest({ query: list }), permit('workforce-leave-balances', 'READ'), handler((req, res) => page(req, res, models.balances)));
  router.get('/workforce/leave-balances/:id', validateRequest({ params }), permit('workforce-leave-balances', 'READ'), handler(async (req, res) => { res.json({ data: view(await leave.owned(actor(req), models.balances, req.params['id']!)) }); }));
  router.patch('/workforce/leave-balances/:id', validateRequest({ params, body: balanceUpdate }), permit('workforce-leave-balances', 'UPDATE'), handler(async (req, res) => {
    const current = actor(req);
    const updated = await leave.command(current, key(req), 'balance-update', { id: req.params['id'], ...req.body }, async (transaction) => {
      const item = await leave.owned(current, models.balances, req.params['id']!, transaction);
      const activePolicy = await leave.policy(current, String(item.get('leaveTypeId')), `${item.get('year')}-01-01`, transaction);
      const before = { allocatedDays: item.get('allocatedDays'), carriedForwardDays: item.get('carriedForwardDays') };
      const merged = { ...before, ...req.body };
      const [valid] = await sequelize.query<{ allowed: boolean }>('SELECT (CAST(:carry AS numeric)<=CAST(:maximum AS numeric) AND (CAST(:allocated AS numeric)+CAST(:carry AS numeric)-CAST(:used AS numeric)-CAST(:pending AS numeric)>=0 OR :negative)) AS allowed', { replacements: { carry: merged.carriedForwardDays, maximum: activePolicy.get('maxCarryForwardDays'), allocated: merged.allocatedDays, used: item.get('usedDays'), pending: item.get('pendingDays'), negative: activePolicy.get('allowNegativeBalance') }, transaction, type: QueryTypes.SELECT });
      if (!valid.allowed) workforceError('Balance update would violate leave policy.');
      await item.update(req.body, { transaction }); await item.reload({ transaction });
      await staff.audit(current, 'UPDATE', 'LEAVE_BALANCE', String(item.get('id')), transaction, before, { allocatedDays: item.get('allocatedDays'), carriedForwardDays: item.get('carriedForwardDays') });
      return view(item);
    });
    res.json({ data: updated });
  }));

  router.post('/workforce/leave-requests', validateRequest({ body: requestCreate }), permit('workforce-leave-requests', 'CREATE'), handler(async (req, res) => { res.status(201).json({ data: await leave.create(actor(req), key(req), req.body) }); }));
  router.get('/workforce/leave-requests', validateRequest({ query: list }), permit('workforce-leave-requests', 'READ'), handler((req, res) => page(req, res, models.requests)));
  router.get('/workforce/leave-requests/:id', validateRequest({ params }), permit('workforce-leave-requests', 'READ'), handler(async (req, res) => { res.json({ data: view(await leave.owned(actor(req), models.requests, req.params['id']!)) }); }));
  router.patch('/workforce/leave-requests/:id', validateRequest({ params, body: requestUpdate }), permit('workforce-leave-requests', 'UPDATE'), handler(async (req, res) => { res.json({ data: await leave.editDraft(actor(req), req.params['id']!, req.body) }); }));
  for (const [action, next] of [['submit', 'PENDING'], ['approve', 'APPROVED'], ['reject', 'REJECTED'], ['cancel', 'CANCELLED']] as const) {
    router.post(`/workforce/leave-requests/:id/${action}`, validateRequest({ params, ...(action === 'reject' || action === 'cancel' ? { body: reason } : {}) }), permit('workforce-leave-requests', action.toUpperCase() as 'SUBMIT' | 'APPROVE' | 'REJECT' | 'CANCEL'), handler(async (req, res) => { res.json({ data: await leave.transition(actor(req), key(req), req.params['id']!, next, req.body?.reason) }); }));
  }

  router.post('/workforce/holidays', validateRequest({ body: holidayCreate }), permit('workforce-holidays', 'CREATE'), handler(async (req, res) => {
    const current = actor(req);
    const created = await leave.command(current, key(req), 'holiday-create', req.body, async (transaction) => {
      if (req.body.outletId) await staff.checkOutlet(current, req.body.outletId, transaction);
      const row = await models.holidays.create({ ...req.body, organizationId: current.organizationId, workspaceId: current.workspaceId, restaurantId: current.restaurantId, outletId: req.body.outletId ?? null, description: req.body.description ?? null, status: 'ACTIVE' }, { transaction });
      await staff.audit(current, 'CREATE', 'HOLIDAY', String(row.get('id')), transaction, undefined, { holidayDate: row.get('holidayDate') }, req.body.outletId ?? null);
      return view(row);
    });
    res.status(201).json({ data: created });
  }));
  router.get('/workforce/holidays', validateRequest({ query: list }), permit('workforce-holidays', 'READ'), handler(async (req, res) => {
    const current = actor(req); const where: Record<string, unknown> = { restaurantId: current.restaurantId };
    if (req.query['outletId']) { if (current.outletId && current.outletId !== req.query['outletId']) workforceError('Outlet not found.', 404); await staff.checkOutlet(current, String(req.query['outletId'])); where['outletId'] = { [Op.or]: [null, req.query['outletId']] }; }
    if (req.query['status']) where['status'] = req.query['status'];
    if (req.query['dateFrom'] || req.query['dateTo']) where['holidayDate'] = { ...(req.query['dateFrom'] ? { [Op.gte]: req.query['dateFrom'] } : {}), ...(req.query['dateTo'] ? { [Op.lte]: req.query['dateTo'] } : {}) };
    const pageNumber = Number(req.query['page']); const pageSize = Number(req.query['pageSize']);
    const result = await models.holidays.findAndCountAll({ where, limit: pageSize, offset: (pageNumber - 1) * pageSize, order: [['holidayDate', 'ASC'], ['id', 'ASC']] });
    res.json({ data: result.rows.map(view), pagination: { page: pageNumber, pageSize, total: result.count, totalPages: Math.ceil(result.count / pageSize) } });
  }));
  router.get('/workforce/holidays/:id', validateRequest({ params }), permit('workforce-holidays', 'READ'), handler(async (req, res) => { res.json({ data: view(await leave.owned(actor(req), models.holidays, req.params['id']!)) }); }));
  router.patch('/workforce/holidays/:id', validateRequest({ params, body: holidayUpdate }), permit('workforce-holidays', 'UPDATE'), handler(async (req, res) => {
    const current = actor(req);
    const updated = await sequelize.transaction(async (transaction) => {
      const row = await leave.owned(current, models.holidays, req.params['id']!, transaction);
      if (req.body.outletId) await staff.checkOutlet(current, req.body.outletId, transaction);
      const before = { holidayDate: row.get('holidayDate'), outletId: row.get('outletId') };
      await row.update(req.body, { transaction });
      await staff.audit(current, 'UPDATE', 'HOLIDAY', String(row.get('id')), transaction, before, { holidayDate: row.get('holidayDate'), outletId: row.get('outletId') }, row.get('outletId') as string | null);
      return view(row);
    });
    res.json({ data: updated });
  }));
  router.delete('/workforce/holidays/:id', validateRequest({ params }), permit('workforce-holidays', 'DELETE'), handler(async (req, res) => {
    const current = actor(req);
    const updated = await sequelize.transaction(async (transaction) => { const row = await leave.owned(current, models.holidays, req.params['id']!, transaction); await row.update({ status: 'INACTIVE' }, { transaction }); await staff.audit(current, 'DELETE', 'HOLIDAY', String(row.get('id')), transaction, undefined, { status: 'INACTIVE' }, row.get('outletId') as string | null); return view(row); });
    res.json({ data: updated });
  }));

  async function checkWorkday(actorValue: WorkforceActor, input: Record<string, unknown>) {
    if (input['outletId']) await staff.checkOutlet(actorValue, String(input['outletId']));
    if (input['defaultShiftDefinitionId']) {
      const shift = await workforce.shifts.findOne({ where: { id: input['defaultShiftDefinitionId'], restaurantId: actorValue.restaurantId, status: 'ACTIVE' } });
      if (!shift || (shift.get('outletId') && shift.get('outletId') !== input['outletId'])) workforceError('Default shift is not active in this scope.', 404);
    }
  }
  router.post('/workforce/workday-rules', validateRequest({ body: workdayCreate }), permit('workforce-workday-rules', 'CREATE'), handler(async (req, res) => {
    const current = actor(req); await checkWorkday(current, req.body);
    const created = await sequelize.transaction(async (transaction) => { const row = await models.workdays.create({ ...req.body, restaurantId: current.restaurantId, outletId: req.body.outletId ?? null, defaultShiftDefinitionId: req.body.defaultShiftDefinitionId ?? null, status: 'ACTIVE' }, { transaction }); await staff.audit(current, 'CREATE', 'WORKDAY_RULE', String(row.get('id')), transaction, undefined, { dayOfWeek: row.get('dayOfWeek') }, req.body.outletId ?? null); return view(row); });
    res.status(201).json({ data: created });
  }));
  router.get('/workforce/workday-rules', validateRequest({ query: list }), permit('workforce-workday-rules', 'READ'), handler((req, res) => page(req, res, models.workdays)));
  router.get('/workforce/workday-rules/:id', validateRequest({ params }), permit('workforce-workday-rules', 'READ'), handler(async (req, res) => { res.json({ data: view(await leave.owned(actor(req), models.workdays, req.params['id']!)) }); }));
  router.patch('/workforce/workday-rules/:id', validateRequest({ params, body: workdayUpdate }), permit('workforce-workday-rules', 'UPDATE'), handler(async (req, res) => {
    const current = actor(req); const row = await leave.owned(current, models.workdays, req.params['id']!);
    await checkWorkday(current, { ...view(row), ...req.body });
    await sequelize.transaction(async (transaction) => { await row.update(req.body, { transaction }); await staff.audit(current, 'UPDATE', 'WORKDAY_RULE', String(row.get('id')), transaction); });
    res.json({ data: view(row) });
  }));
  router.delete('/workforce/workday-rules/:id', validateRequest({ params }), permit('workforce-workday-rules', 'DELETE'), handler(async (req, res) => {
    const current = actor(req); const row = await leave.owned(current, models.workdays, req.params['id']!);
    await sequelize.transaction(async (transaction) => { await row.update({ status: 'INACTIVE' }, { transaction }); await staff.audit(current, 'DELETE', 'WORKDAY_RULE', String(row.get('id')), transaction); });
    res.json({ data: view(row) });
  }));
  router.post('/workforce/shift-assignments/override', validateRequest({ body: overrideBody }), permit('workforce-schedule', 'OVERRIDE'), handler(async (req, res) => {
    const { reason: overrideReason, ...assignment } = req.body;
    res.status(201).json({ data: await shifts.schedule(actor(req), assignment, key(req), overrideReason) });
  }));
  router.get('/workforce/calendar', validateRequest({ query: calendarQuery }), permit('workforce-calendar', 'READ'), handler(async (req, res) => { res.json(await calendar(actor(req), req.query as never)); }));
  return router;
}