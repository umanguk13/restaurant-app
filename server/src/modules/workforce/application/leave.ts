import { createHash } from 'crypto';
import { DatabaseError, Op, QueryTypes, Sequelize, Transaction, UniqueConstraintError } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { WorkforceActor, createStaffService, view, workforceError } from './staff';
import { WorkforceModels } from '../infrastructure/models';
import { WorkforceLeaveModels } from '../infrastructure/leave-models';

type Values = Record<string, unknown>;
type LeaveModel = WorkforceLeaveModels['requests'];

function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (value && typeof value === 'object') return Object.keys(value as Values).sort().reduce<Values>((result, key) => { result[key] = sorted((value as Values)[key]); return result; }, {});
  return value;
}

function conflict(message: string, details: Values = {}): never { throw new AppError('RESOURCE_CONFLICT', message, 409, details); }

export function createLeaveService(sequelize: Sequelize, workforce: WorkforceModels, models: WorkforceLeaveModels) {
  const staffService = createStaffService(sequelize, workforce);

  async function owned(actor: WorkforceActor, table: LeaveModel, id: string, transaction?: Transaction) {
    const item = await table.findOne({ where: { id, restaurantId: actor.restaurantId }, transaction, ...(transaction ? { lock: transaction.LOCK.UPDATE } : {}) });
    if (!item) workforceError('Workforce leave resource not found.', 404);
    return item;
  }

  async function leaveType(actor: WorkforceActor, id: string, transaction?: Transaction) {
    const item = await owned(actor, models.types, id, transaction);
    if (item.get('status') !== 'ACTIVE') conflict('Leave type is inactive.');
    return item;
  }

  async function policy(actor: WorkforceActor, typeId: string, date: string, transaction?: Transaction) {
    const item = await models.policies.findOne({ where: { restaurantId: actor.restaurantId, leaveTypeId: typeId, status: 'ACTIVE', effectiveFrom: { [Op.lte]: date }, [Op.or]: [{ effectiveTo: null }, { effectiveTo: { [Op.gte]: date } }] }, transaction });
    if (!item) workforceError('No active leave policy applies.', 404);
    return item;
  }

  async function balance(actor: WorkforceActor, staffId: string, typeId: string, year: number, transaction: Transaction) {
    const item = await models.balances.findOne({ where: { restaurantId: actor.restaurantId, staffProfileId: staffId, leaveTypeId: typeId, year, status: 'ACTIVE' }, transaction, lock: transaction.LOCK.UPDATE });
    if (!item) workforceError('Leave balance not found.', 404);
    return item;
  }

  async function duration(input: Values, type: Values): Promise<{ days: string; minutes: number | null; calendarDays: number }> {
    const from = String(input['startDate']); const to = String(input['endDate']);
    if (to < from || from.slice(0, 4) !== to.slice(0, 4)) workforceError('Leave dates must be ordered within one balance year.');
    const [result] = await sequelize.query<{ calendar_days: number }>('SELECT (CAST(:endDate AS date) - CAST(:startDate AS date) + 1)::int AS calendar_days', { replacements: { startDate: from, endDate: to }, type: QueryTypes.SELECT });
    const calendarDays = Number(result.calendar_days);
    if (calendarDays < 1 || calendarDays > 366) workforceError('Invalid leave duration.');
    if (input['isHalfDay'] && !type['allowHalfDay']) workforceError('Half-day leave is not supported.');
    if (input['isHalfDay'] && calendarDays !== 1) workforceError('Half-day leave must be one date.');
    if (input['isHalfDay'] && (!input['startTime'] || !input['endTime'])) workforceError('Half-day leave needs a four-hour time window.');
    if (input['startTime'] || input['endTime']) {
      if (!input['startTime'] || !input['endTime'] || calendarDays !== 1) workforceError('Partial-day leave requires two times on one date.');
      if (!input['isHalfDay'] && !type['allowHourly']) workforceError('Hourly leave is not supported.');
      const start = String(input['startTime']); const end = String(input['endTime']);
      const minutes = (Number(end.slice(0, 2)) * 60 + Number(end.slice(3))) - (Number(start.slice(0, 2)) * 60 + Number(start.slice(3)));
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 480) workforceError('Hourly leave duration must be 1 to 480 minutes.');
      if (input['isHalfDay']) {
        if (minutes !== 240) workforceError('Half-day leave must cover four hours.');
        return { days: '0.5000', minutes, calendarDays };
      }
      const [value] = await sequelize.query<{ days: string }>('SELECT round(CAST(:minutes AS numeric) / 480, 4)::text AS days', { replacements: { minutes }, type: QueryTypes.SELECT });
      return { days: value.days, minutes, calendarDays };
    }
    return { days: input['isHalfDay'] ? '0.5000' : String(calendarDays), minutes: null, calendarDays };
  }

  async function checkRules(actor: WorkforceActor, input: Values, transaction?: Transaction) {
    const member = await staffService.staff(actor, String(input['staffProfileId']), transaction);
    if (member.get('employmentStatus') !== 'ACTIVE') conflict('Staff must be active.');
    if (input['outletId']) {
      const outletId = String(input['outletId']);
      if (actor.outletId && actor.outletId !== outletId) workforceError('Outlet not found.', 404);
      await staffService.checkOutlet(actor, outletId, transaction);
      const assignment = await workforce.outlets.findOne({ where: { staffProfileId: member.get('id'), restaurantId: actor.restaurantId, outletId, status: 'ACTIVE', startDate: { [Op.lte]: input['startDate'] }, [Op.or]: [{ endDate: null }, { endDate: { [Op.gte]: input['endDate'] } }] }, transaction });
      if (!assignment) conflict('Staff has no active outlet assignment for the leave dates.');
    }
    const type = await leaveType(actor, String(input['leaveTypeId']), transaction);
    const activePolicy = await policy(actor, String(type.get('id')), String(input['startDate']), transaction);
    if (activePolicy.get('effectiveTo') && String(activePolicy.get('effectiveTo')) < String(input['endDate'])) workforceError('Policy does not cover the entire leave range.');
    if (type.get('requiresReason') && !String(input['reason'] ?? '').trim()) workforceError('A leave reason is required.');
    const computed = await duration(input, view(type));
    const maximum = activePolicy.get('maxConsecutiveDays') ?? type.get('maxConsecutiveDays');
    if (maximum && computed.calendarDays > Number(maximum)) workforceError('Leave exceeds consecutive-day limit.');
    const [notice] = await sequelize.query<{ remaining: number }>('SELECT (CAST(:startDate AS date) - CURRENT_DATE)::int AS remaining', { replacements: { startDate: input['startDate'] }, type: QueryTypes.SELECT, transaction });
    if (Number(notice.remaining) < Number(activePolicy.get('minNoticeDays'))) workforceError('Leave notice period is too short.');
    return { member, type, activePolicy, computed };
  }

  async function overlap(actor: WorkforceActor, input: Values, exceptId?: string, transaction?: Transaction): Promise<void> {
    const existing = await models.requests.findAll({ where: { staffProfileId: input['staffProfileId'], restaurantId: actor.restaurantId, status: { [Op.in]: ['PENDING', 'APPROVED'] }, startDate: { [Op.lte]: input['endDate'] }, endDate: { [Op.gte]: input['startDate'] }, ...(exceptId ? { id: { [Op.ne]: exceptId } } : {}) }, transaction });
    for (const row of existing) {
      if (!input['startTime'] || !input['endTime'] || !row.get('startTime') || !row.get('endTime') || input['startDate'] !== row.get('startDate') || (String(input['startTime']) < String(row.get('endTime')) && String(input['endTime']) > String(row.get('startTime')))) conflict('Leave overlaps a pending or approved request.', { leaveRequestId: row.get('id') });
    }
  }

  async function amount(actor: WorkforceActor, item: ReturnType<typeof view>, previous: 'DRAFT' | 'PENDING' | 'APPROVED', next: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED', transaction: Transaction) {
    const activePolicy = next === 'PENDING' || next === 'APPROVED' ? await policy(actor, String(item['leaveTypeId']), String(item['startDate']), transaction) : null;
    const account = await balance(actor, String(item['staffProfileId']), String(item['leaveTypeId']), Number(String(item['startDate']).slice(0, 4)), transaction);
    const days = String(item['durationDays']);
    if (next === 'PENDING' && !(activePolicy?.get('allowNegativeBalance'))) {
      const [available] = await sequelize.query<{ enough: boolean }>('SELECT available_days >= CAST(:days AS numeric) AS enough FROM workforce_leave_balances WHERE id=:id', { replacements: { days, id: account.get('id') }, transaction, type: QueryTypes.SELECT });
      if (!available.enough) conflict('Insufficient leave balance.');
    }
    const pending = previous === 'DRAFT' && next === 'PENDING' ? 1 : previous === 'PENDING' ? -1 : 0;
    const used = previous === 'PENDING' && next === 'APPROVED' ? 1 : previous === 'APPROVED' && next === 'CANCELLED' ? -1 : 0;
    if (pending || used) await sequelize.query('UPDATE workforce_leave_balances SET pending_days=pending_days + CAST(:days AS numeric) * CAST(:pending AS numeric), used_days=used_days + CAST(:days AS numeric) * CAST(:used AS numeric), updated_at=CURRENT_TIMESTAMP WHERE id=:id', { replacements: { id: account.get('id'), days, pending, used }, transaction });
    return account;
  }

  async function command(actor: WorkforceActor, key: string, operation: string, input: Values, work: (transaction: Transaction) => Promise<Values>) {
    if (!key || key.length > 120) workforceError('Idempotency-Key is required (maximum 120 characters).');
    const requestHash = createHash('sha256').update(JSON.stringify(sorted({ operation, input }))).digest('hex');
    const replay = async () => {
      const record = await workforce.idempotency.findOne({ where: { restaurantId: actor.restaurantId, actorUserId: actor.userId, idempotencyKey: key } });
      if (!record) return null;
      if (record.get('operation') !== operation || record.get('requestHash') !== requestHash) conflict('Idempotency-Key was used for another payload.');
      if (!record.get('responseData')) conflict('Idempotent command is still in progress.');
      return record.get('responseData') as Values;
    };
    const previous = await replay();
    if (previous) return previous;
    try {
      return await sequelize.transaction(async (transaction) => {
        const record = await workforce.idempotency.create({ restaurantId: actor.restaurantId, actorUserId: actor.userId, idempotencyKey: key, operation, requestHash, resourceId: null, responseData: null }, { transaction });
        const result = await work(transaction);
        await record.update({ resourceId: result['id'], responseData: result }, { transaction });
        if (process.env.NODE_ENV === 'test' && process.env.WORKFORCE_LEAVE_RUNTIME === '1' && process.env.WORKFORCE_LEAVE_FORCE_FAILURE === operation) throw new AppError('DATABASE_ERROR', 'Forced leave rollback.', 503);
        return result;
      });
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        const existing = await replay(); if (existing) return existing;
      }
      if (error instanceof DatabaseError && (error.parent as { code?: string }).code === '23P01') conflict('Leave overlaps another active request or policy.');
      throw error;
    }
  }

  async function create(actor: WorkforceActor, key: string, input: Values) {
    return command(actor, key, 'leave-create', input, async (transaction) => {
      const { computed } = await checkRules(actor, input, transaction);
      const row = await models.requests.create({ ...input, restaurantId: actor.restaurantId, leaveBalanceId: null, startTime: input['startTime'] ?? null, endTime: input['endTime'] ?? null, durationDays: computed.days, durationMinutes: computed.minutes, isHalfDay: input['isHalfDay'] ?? false, status: 'DRAFT', requestedAt: new Date(), reviewedAt: null, reviewedByUserId: null, rejectionReason: null, cancellationReason: null, reason: input['reason'] ?? null, outletId: input['outletId'] ?? null }, { transaction });
      await staffService.audit(actor, 'CREATE', 'LEAVE_REQUEST', String(row.get('id')), transaction, undefined, { status: 'DRAFT', staffProfileId: input['staffProfileId'] }, input['outletId'] as string | null);
      return view(row);
    });
  }

  async function editDraft(actor: WorkforceActor, id: string, input: Values) {
    return sequelize.transaction(async (transaction) => {
      const row = await owned(actor, models.requests, id, transaction);
      if (row.get('status') !== 'DRAFT') conflict('Only draft leave may be edited.');
      const merged = { ...view(row), ...input };
      const { computed } = await checkRules(actor, merged, transaction);
      await row.update({ ...input, durationDays: computed.days, durationMinutes: computed.minutes }, { transaction });
      await staffService.audit(actor, 'UPDATE', 'LEAVE_REQUEST', id, transaction, { status: 'DRAFT' }, { status: 'DRAFT' }, row.get('outletId') as string | null);
      return view(row);
    });
  }

  async function transition(actor: WorkforceActor, key: string, id: string, next: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED', reason?: string | null) {
    return command(actor, key, `leave-${next.toLowerCase()}`, { id, reason: reason ?? null }, async (transaction) => {
      const row = await owned(actor, models.requests, id, transaction);
      const previous = row.get('status') as 'DRAFT' | 'PENDING' | 'APPROVED';
      if (!((previous === 'DRAFT' && next === 'PENDING') || (previous === 'PENDING' && ['APPROVED', 'REJECTED', 'CANCELLED'].includes(next)) || (previous === 'APPROVED' && next === 'CANCELLED'))) conflict('Invalid leave lifecycle transition.');
      const data = view(row);
      if (next === 'PENDING' || next === 'APPROVED') {
        await checkRules(actor, data, transaction);
        await balance(actor, String(data['staffProfileId']), String(data['leaveTypeId']), Number(String(data['startDate']).slice(0, 4)), transaction);
        await overlap(actor, data, id, transaction);
      }
      const account = await amount(actor, data, previous, next, transaction);
      if (next === 'APPROVED' && !row.get('startTime') && !row.get('isHalfDay')) {
        const [dates] = await sequelize.query<{ days: string[] }>('SELECT array_agg(day::date::text ORDER BY day) AS days FROM generate_series(CAST(:startDate AS date),CAST(:endDate AS date),interval \'1 day\') day', { replacements: { startDate: row.get('startDate'), endDate: row.get('endDate') }, transaction, type: QueryTypes.SELECT });
        const member = await staffService.staff(actor, String(row.get('staffProfileId')), transaction);
        const outletId = String(row.get('outletId') ?? member.get('primaryOutletId'));
        await staffService.checkOutlet(actor, outletId, transaction);
        for (const attendanceDate of dates.days) {
          if (await workforce.attendance.findOne({ where: { staffProfileId: member.get('id'), outletId, attendanceDate }, transaction })) conflict('Attendance already exists on an approved leave date.', { date: attendanceDate });
          await workforce.attendance.create({ staffProfileId: member.get('id'), restaurantId: actor.restaurantId, outletId, shiftAssignmentId: null, leaveRequestId: row.get('id'), attendanceDate, checkInAt: null, checkOutAt: null, scheduledStartAt: null, scheduledEndAt: null, scheduledMinutes: 0, approvedLeaveMinutes: 0, gracePeriodMinutes: 0, overtimeAfterMinutes: 0, totalBreakMinutes: 0, workedMinutes: 0, lateMinutes: 0, earlyLeaveMinutes: 0, overtimeMinutes: 0, status: 'ON_LEAVE', source: 'ADMIN', notes: null }, { transaction });
        }
      }
      if (previous === 'APPROVED' && next === 'CANCELLED') await workforce.attendance.destroy({ where: { leaveRequestId: row.get('id'), status: 'ON_LEAVE', checkInAt: null }, transaction });
      const review = ['APPROVED', 'REJECTED'].includes(next);
      await row.update({ status: next, leaveBalanceId: account.get('id'), ...(review ? { reviewedByUserId: actor.userId, reviewedAt: new Date() } : {}), ...(next === 'REJECTED' ? { rejectionReason: reason } : {}), ...(next === 'CANCELLED' ? { cancellationReason: reason } : {}) }, { transaction });
      await staffService.audit(actor, 'UPDATE', 'LEAVE_REQUEST', id, transaction, { status: previous }, { status: next, reason: reason ?? null, staffProfileId: row.get('staffProfileId') }, row.get('outletId') as string | null);
      return view(row);
    });
  }

  return { owned, leaveType, policy, balance, duration, checkRules, overlap, command, create, editDraft, transition };
}