import { createHash } from 'crypto';
import { Op, QueryTypes, Sequelize, Transaction, UniqueConstraintError } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { WorkforceModels } from '../infrastructure/models';
import { WorkforceLeaveModels } from '../infrastructure/leave-models';
import { attendanceMinutes } from '../domain/time';
import { createStaffService, WorkforceActor, view, workforceError } from './staff';
import { OutletModel } from '../../tenancy/infrastructure/models';
import { createAuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';

type Values = Record<string, unknown>;

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === 'object') return Object.keys(value as Values).sort().reduce<Values>((sorted, key) => { sorted[key] = canonical((value as Values)[key]); return sorted; }, {});
  return value;
}

export function createAttendanceService(sequelize: Sequelize, models: WorkforceModels, leave?: WorkforceLeaveModels) {
  const staff = createStaffService(sequelize, models);
  const audit = createAuditService(new SequelizeAuditLogRepository());

  async function get(actor: WorkforceActor, id: string, transaction?: Transaction) {
    const record = await models.attendance.findOne({ where: { id, restaurantId: actor.restaurantId, ...(actor.outletId ? { outletId: actor.outletId } : {}) }, transaction, ...(transaction ? { lock: transaction.LOCK.UPDATE } : {}) });
    if (!record) workforceError('Attendance not found.', 404);
    return record;
  }

  async function replay(actor: WorkforceActor, key: string, hash: string, operation: string, transaction?: Transaction) {
    const row = await models.idempotency.findOne({ where: { restaurantId: actor.restaurantId, actorUserId: actor.userId, idempotencyKey: key }, transaction });
    if (!row) return null;
    if (row.get('requestHash') !== hash || row.get('operation') !== operation) workforceError('Idempotency-Key was used with another operation or payload.', 409);
    if (!row.get('resourceId') || !row.get('responseData')) workforceError('Idempotent operation is still in progress.', 409);
    return row.get('responseData') as Values;
  }

  async function command(actor: WorkforceActor, key: string, operation: string, input: Values, work: (transaction: Transaction) => Promise<Values>): Promise<Values> {
    if (!key || key.length > 120) workforceError('Idempotency-Key is required and must be at most 120 characters.');
    const hash = createHash('sha256').update(JSON.stringify(canonical({ operation, input }))).digest('hex');
    try {
      return await sequelize.transaction(async (transaction) => {
        const existing = await replay(actor, key, hash, operation, transaction);
        if (existing) return existing;
        const record = await models.idempotency.create({ restaurantId: actor.restaurantId, actorUserId: actor.userId, idempotencyKey: key, requestHash: hash, operation, resourceId: null, responseData: null }, { transaction });
        const result = await work(transaction);
        await record.update({ resourceId: result['id'], responseData: result }, { transaction });
        if (process.env.NODE_ENV === 'test' && process.env.WORKFORCE_RUNTIME === '1' && process.env.WORKFORCE_FORCE_FAILURE === operation) throw new AppError('DATABASE_ERROR', 'Forced Workforce rollback.', 503);
        return result;
      });
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        const existing = await replay(actor, key, hash, operation);
        if (existing) return existing;
        workforceError('Conflicting attendance event.', 409);
      }
      throw error;
    }
  }

  async function checkIn(actor: WorkforceActor, key: string, input: Values) {
    try {
      return await command(actor, key, 'check-in', input, async (transaction) => {
      const member = await staff.staff(actor, String(input['staffProfileId']), transaction);
      if (member.get('employmentStatus') !== 'ACTIVE') workforceError('Staff must be active.', 409);
      if (input['source'] === 'STAFF' && member.get('userId') !== actor.userId) throw new AppError('FORBIDDEN', 'Staff can only check themselves in.', 403);
      const outletId = String(input['outletId']);
      if (actor.outletId && actor.outletId !== outletId) workforceError('Outlet not found.', 404);
      const outlet = await staff.checkOutlet(actor, outletId, transaction);
      const time = input['checkInAt'] ? new Date(String(input['checkInAt'])) : new Date();
      if (!Number.isFinite(time.getTime())) workforceError('Invalid check-in time.');
      const localDay = await sequelize.query<{ work_date: string; local_time: string }>("SELECT to_char(CAST(:checkInAt AS timestamptz) AT TIME ZONE :zone, 'YYYY-MM-DD') AS work_date, to_char(CAST(:checkInAt AS timestamptz) AT TIME ZONE :zone, 'HH24:MI') AS local_time", { replacements: { checkInAt: time.toISOString(), zone: outlet.timezone ?? 'UTC' }, transaction, type: QueryTypes.SELECT });
      const workDate = localDay[0].work_date;
      if (leave) {
        const approved = await leave.requests.findAll({ where: { staffProfileId: member.get('id'), restaurantId: actor.restaurantId, status: 'APPROVED', startDate: { [Op.lte]: workDate }, endDate: { [Op.gte]: workDate } }, transaction });
        for (const request of approved) {
          if (!request.get('startTime') || (localDay[0].local_time >= String(request.get('startTime')) && localDay[0].local_time < String(request.get('endTime')))) throw new AppError('WORKFORCE_SCHEDULE_CONFLICT', 'Check-in overlaps approved leave.', 409, { reason: 'APPROVED_LEAVE', leaveRequestId: request.get('id'), date: workDate });
        }
      }
      const memberOutlet = await models.outlets.findOne({ where: { staffProfileId: member.get('id'), restaurantId: actor.restaurantId, outletId, status: 'ACTIVE', startDate: { [Op.lte]: workDate }, [Op.or]: [{ endDate: null }, { endDate: { [Op.gte]: workDate } }] }, transaction });
      if (!memberOutlet) workforceError('Staff is not assigned to this outlet.', 409);
      const existingStatus = await models.attendance.findOne({ where: { staffProfileId: member.get('id'), outletId, attendanceDate: workDate, checkInAt: null }, transaction });
      if (existingStatus) workforceError('A non-clock attendance status exists for this date.', 409);
      const open = await models.attendance.findOne({ where: { staffProfileId: member.get('id'), checkInAt: { [Op.not]: null }, checkOutAt: null }, transaction });
      if (open) workforceError('Staff already has open attendance.', 409);
      let assignment = null;
      let shift = null;
      if (input['shiftAssignmentId']) {
        assignment = await models.assignments.findOne({ where: { id: input['shiftAssignmentId'], staffProfileId: member.get('id'), outletId, restaurantId: actor.restaurantId, status: { [Op.in]: ['SCHEDULED', 'CONFIRMED'] } }, transaction });
        if (!assignment) workforceError('Shift assignment not found.', 404);
        shift = await models.shifts.findOne({ where: { id: assignment.get('shiftDefinitionId'), restaurantId: actor.restaurantId }, transaction });
      }
      const scheduledStartAt = assignment ? assignment.get('scheduledStartAt') as Date : null;
      const gracePeriodMinutes = Number(shift?.get('gracePeriodMinutes') ?? 0);
      const created = await models.attendance.create({ staffProfileId: member.get('id'), restaurantId: actor.restaurantId, outletId, shiftAssignmentId: assignment?.get('id') ?? null, leaveRequestId: null, attendanceDate: assignment?.get('workDate') ?? workDate, checkInAt: time, checkOutAt: null, scheduledStartAt, scheduledEndAt: assignment?.get('scheduledEndAt') ?? null, scheduledMinutes: assignment ? Math.floor(((assignment.get('scheduledEndAt') as Date).getTime() - scheduledStartAt!.getTime()) / 60000) : 0, approvedLeaveMinutes: 0, gracePeriodMinutes, overtimeAfterMinutes: shift?.get('overtimeAfterMinutes') ?? 0, totalBreakMinutes: 0, workedMinutes: 0, lateMinutes: scheduledStartAt ? Math.max(0, Math.floor((time.getTime() - scheduledStartAt.getTime()) / 60000) - gracePeriodMinutes) : 0, earlyLeaveMinutes: 0, overtimeMinutes: 0, status: scheduledStartAt && time.getTime() > scheduledStartAt.getTime() + gracePeriodMinutes * 60000 ? 'LATE' : 'PRESENT', source: input['source'], notes: input['notes'] ?? null }, { transaction });
      if (assignment) await assignment.update({ status: 'IN_PROGRESS' }, { transaction });
      await staff.audit(actor, 'CREATE', 'ATTENDANCE_CHECK_IN', String(created.get('id')), transaction, undefined, { checkInAt: time.toISOString() }, outletId);
      return view(created);
      });
    } catch (error) {
      if (error instanceof AppError && error.code === 'WORKFORCE_SCHEDULE_CONFLICT' && error.details['reason'] === 'APPROVED_LEAVE') {
        await audit.record({ organizationId: actor.organizationId, workspaceId: actor.workspaceId, restaurantId: actor.restaurantId, outletId: String(input['outletId']), actorType: 'USER', actorUserId: actor.userId, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action: 'CREATE', domain: 'WORKFORCE', resourceType: 'ATTENDANCE_CHECK_IN_BLOCKED_LEAVE', resourceId: String(error.details['leaveRequestId']), scopeType: 'OUTLET', scopeId: String(input['outletId']), status: 'DENIED', metadata: { reason: 'APPROVED_LEAVE', date: error.details['date'] } });
      }
      throw error;
    }
  }

  async function approvedLeaveMinutes(record: Values, checkInAt: Date, checkOutAt: Date, breaks: Values[], transaction: Transaction): Promise<number> {
    if (!leave) return 0;
    const approved = await leave.requests.findAll({ where: { staffProfileId: record['staffProfileId'], restaurantId: record['restaurantId'], status: 'APPROVED', startDate: { [Op.lte]: record['attendanceDate'] }, endDate: { [Op.gte]: record['attendanceDate'] }, startTime: { [Op.not]: null } }, transaction });
    if (!approved.length) return 0;
    const outlet = await OutletModel.findOne({ where: { id: String(record['outletId']), restaurantId: String(record['restaurantId']), status: 'ACTIVE' }, transaction });
    if (!outlet) workforceError('Attendance outlet not found.', 404);
    const zone = outlet.timezone ?? 'UTC';
    let total = 0;
    for (const request of approved) {
      const [window] = await sequelize.query<{ start_at: Date; end_at: Date }>('SELECT (CAST(:date AS date)+CAST(:startTime AS time)) AT TIME ZONE :zone AS start_at, (CAST(:date AS date)+CAST(:endTime AS time)) AT TIME ZONE :zone AS end_at', { replacements: { date: record['attendanceDate'], startTime: request.get('startTime'), endTime: request.get('endTime'), zone }, type: QueryTypes.SELECT, transaction });
      const start = Math.max(checkInAt.getTime(), window.start_at.getTime());
      const end = Math.min(checkOutAt.getTime(), window.end_at.getTime());
      if (end <= start) continue;
      let minutes = Math.floor((end - start) / 60000);
      for (const pause of breaks) {
        if (!pause['breakEndAt']) continue;
        const overlap = Math.min(end, new Date(String(pause['breakEndAt'])).getTime()) - Math.max(start, new Date(String(pause['breakStartAt'])).getTime());
        if (overlap > 0) minutes -= Math.floor(overlap / 60000);
      }
      total += Math.max(0, minutes);
    }
    return total;
  }

  async function checkOut(actor: WorkforceActor, key: string, input: Values) {
    return command(actor, key, 'check-out', input, async (transaction) => {
      const record = await get(actor, String(input['attendanceId']), transaction);
      if (!record.get('checkInAt')) workforceError('No check-in exists for this attendance.', 409);
      if (record.get('checkOutAt')) workforceError('Attendance is already closed.', 409);
      const member = await staff.staff(actor, String(record.get('staffProfileId')), transaction);
      if (record.get('source') === 'STAFF' && member.get('userId') !== actor.userId) throw new AppError('FORBIDDEN', 'Staff can only check themselves out.', 403);
      const openBreak = await models.breaks.findOne({ where: { attendanceRecordId: record.get('id'), breakEndAt: null }, transaction });
      if (openBreak) workforceError('End the open break before checking out.', 409);
      const checkOutAt = input['checkOutAt'] ? new Date(String(input['checkOutAt'])) : new Date();
      const breaks = await models.breaks.findAll({ where: { attendanceRecordId: record.get('id') }, transaction });
      const totalBreakMinutes = breaks.reduce((sum, item) => sum + Number(item.get('durationMinutes')), 0);
      const leaveMinutes = await approvedLeaveMinutes(view(record), record.get('checkInAt') as Date, checkOutAt, breaks.map(view), transaction);
      const calculation = attendanceMinutes({ checkInAt: record.get('checkInAt') as Date, checkOutAt, totalBreakMinutes: totalBreakMinutes + leaveMinutes, scheduledStartAt: record.get('scheduledStartAt') as Date | null, scheduledEndAt: record.get('scheduledEndAt') as Date | null, gracePeriodMinutes: Number(record.get('gracePeriodMinutes')), overtimeAfterMinutes: Number(record.get('overtimeAfterMinutes')) });
      const previous = { checkOutAt: null, workedMinutes: 0 };
      await record.update({ checkOutAt, totalBreakMinutes, approvedLeaveMinutes: leaveMinutes, ...calculation, status: calculation.lateMinutes > 0 ? 'LATE' : calculation.earlyLeaveMinutes > 0 ? 'EARLY_LEAVE' : 'PRESENT' }, { transaction });
      if (record.get('shiftAssignmentId')) {
        const assignment = await models.assignments.findByPk(String(record.get('shiftAssignmentId')), { transaction });
        if (assignment) await assignment.update({ status: 'COMPLETED' }, { transaction });
      }
      await staff.audit(actor, 'UPDATE', 'ATTENDANCE_CHECK_OUT', String(record.get('id')), transaction, previous, { checkOutAt: checkOutAt.toISOString(), workedMinutes: calculation.workedMinutes }, String(record.get('outletId')));
      return view(record);
    });
  }

  async function startBreak(actor: WorkforceActor, key: string, attendanceId: string, input: Values) {
    return command(actor, key, 'break-start', { attendanceId, ...input }, async (transaction) => {
      const attendance = await get(actor, attendanceId, transaction);
      if (!attendance.get('checkInAt')) workforceError('No check-in exists for this attendance.', 409);
      if (attendance.get('checkOutAt')) workforceError('Attendance is closed.', 409);
      const member = await staff.staff(actor, String(attendance.get('staffProfileId')), transaction);
      if (attendance.get('source') === 'STAFF' && member.get('userId') !== actor.userId) throw new AppError('FORBIDDEN', 'Staff can only start their own break.', 403);
      const start = input['breakStartAt'] ? new Date(String(input['breakStartAt'])) : new Date();
      if (!Number.isFinite(start.getTime()) || start < (attendance.get('checkInAt') as Date)) workforceError('Break must start after check-in.');
      if (await models.breaks.findOne({ where: { attendanceRecordId: attendanceId, [Op.or]: [{ breakEndAt: null }, { breakEndAt: { [Op.gt]: start } }, { breakStartAt: { [Op.gte]: start } }] }, transaction })) workforceError('Break overlaps another break.', 409);
      const created = await models.breaks.create({ attendanceRecordId: attendanceId, breakStartAt: start, breakEndAt: null, durationMinutes: 0, type: input['type'] }, { transaction });
      await staff.audit(actor, 'CREATE', 'ATTENDANCE_BREAK_START', String(created.get('id')), transaction, undefined, { attendanceId }, String(attendance.get('outletId')));
      return view(created);
    });
  }

  async function endBreak(actor: WorkforceActor, key: string, attendanceId: string, breakId: string, input: Values) {
    return command(actor, key, 'break-end', { attendanceId, breakId, ...input }, async (transaction) => {
      const attendance = await get(actor, attendanceId, transaction);
      if (!attendance.get('checkInAt')) workforceError('No check-in exists for this attendance.', 409);
      if (attendance.get('checkOutAt')) workforceError('Attendance is closed.', 409);
      const member = await staff.staff(actor, String(attendance.get('staffProfileId')), transaction);
      if (attendance.get('source') === 'STAFF' && member.get('userId') !== actor.userId) throw new AppError('FORBIDDEN', 'Staff can only end their own break.', 403);
      const record = await models.breaks.findOne({ where: { id: breakId, attendanceRecordId: attendanceId, breakEndAt: null }, transaction });
      if (!record) workforceError('Open break not found.', 404);
      const end = input['breakEndAt'] ? new Date(String(input['breakEndAt'])) : new Date();
      const durationMinutes = Math.floor((end.getTime() - (record.get('breakStartAt') as Date).getTime()) / 60000);
      if (!Number.isFinite(durationMinutes) || durationMinutes < 0) workforceError('Break must end after it starts.');
      await record.update({ breakEndAt: end, durationMinutes }, { transaction });
      await attendance.update({ totalBreakMinutes: Number(attendance.get('totalBreakMinutes')) + durationMinutes }, { transaction });
      await staff.audit(actor, 'UPDATE', 'ATTENDANCE_BREAK_END', breakId, transaction, { breakEndAt: null }, { breakEndAt: end.toISOString(), durationMinutes }, String(attendance.get('outletId')));
      return view(record);
    });
  }

  async function correct(actor: WorkforceActor, attendanceId: string, input: Values) {
    return sequelize.transaction(async (transaction) => {
      const record = await get(actor, attendanceId, transaction);
      if (!record.get('checkOutAt')) workforceError('Only closed attendance can be corrected.', 409);
      const beforeState = { checkInAt: record.get('checkInAt'), checkOutAt: record.get('checkOutAt'), totalBreakMinutes: record.get('totalBreakMinutes'), workedMinutes: record.get('workedMinutes') };
      const checkInAt = input['checkInAt'] ? new Date(String(input['checkInAt'])) : record.get('checkInAt') as Date;
      const checkOutAt = input['checkOutAt'] ? new Date(String(input['checkOutAt'])) : record.get('checkOutAt') as Date;
      const totalBreakMinutes = input['totalBreakMinutes'] === undefined ? Number(record.get('totalBreakMinutes')) : Number(input['totalBreakMinutes']);
      const pauses = await models.breaks.findAll({ where: { attendanceRecordId: attendanceId }, transaction });
      const leaveMinutes = await approvedLeaveMinutes(view(record), checkInAt, checkOutAt, pauses.map(view), transaction);
      const calculation = attendanceMinutes({ checkInAt, checkOutAt, totalBreakMinutes: totalBreakMinutes + leaveMinutes, scheduledStartAt: record.get('scheduledStartAt') as Date | null, scheduledEndAt: record.get('scheduledEndAt') as Date | null, gracePeriodMinutes: Number(record.get('gracePeriodMinutes')), overtimeAfterMinutes: Number(record.get('overtimeAfterMinutes')) });
      await record.update({ checkInAt, checkOutAt, totalBreakMinutes, approvedLeaveMinutes: leaveMinutes, ...calculation, status: 'CORRECTED' }, { transaction });
      const afterState = { checkInAt, checkOutAt, totalBreakMinutes, workedMinutes: calculation.workedMinutes };
      await models.corrections.create({ attendanceRecordId: attendanceId, actorUserId: actor.userId, reason: input['reason'], beforeState, afterState }, { transaction });
      await staff.audit(actor, 'UPDATE', 'ATTENDANCE_CORRECTION', attendanceId, transaction, beforeState, afterState, String(record.get('outletId')));
      return view(record);
    });
  }

  async function setStatus(actor: WorkforceActor, key: string, input: Values) {
    return command(actor, key, 'attendance-status', input, async (transaction) => {
      const member = await staff.staff(actor, String(input['staffProfileId']), transaction);
      if (member.get('employmentStatus') !== 'ACTIVE') workforceError('Staff must be active.', 409);
      const outletId = String(input['outletId']);
      if (actor.outletId && actor.outletId !== outletId) workforceError('Outlet not found.', 404);
      await staff.checkOutlet(actor, outletId, transaction);
      const memberOutlet = await models.outlets.findOne({ where: { staffProfileId: member.get('id'), outletId, restaurantId: actor.restaurantId, status: 'ACTIVE', startDate: { [Op.lte]: input['attendanceDate'] }, [Op.or]: [{ endDate: null }, { endDate: { [Op.gte]: input['attendanceDate'] } }] }, transaction });
      if (!memberOutlet) workforceError('Staff is not assigned to this outlet on the attendance date.', 409);
      const existing = await models.attendance.findOne({ where: { staffProfileId: member.get('id'), outletId, attendanceDate: input['attendanceDate'] }, transaction });
      if (existing) workforceError('Attendance already exists for this date.', 409);
      const created = await models.attendance.create({ staffProfileId: member.get('id'), restaurantId: actor.restaurantId, outletId, shiftAssignmentId: null, attendanceDate: input['attendanceDate'], checkInAt: null, checkOutAt: null, scheduledStartAt: null, scheduledEndAt: null, scheduledMinutes: 0, gracePeriodMinutes: 0, overtimeAfterMinutes: 0, totalBreakMinutes: 0, workedMinutes: 0, lateMinutes: 0, earlyLeaveMinutes: 0, overtimeMinutes: 0, status: input['status'], source: 'ADMIN', notes: input['notes'] ?? null }, { transaction });
      await staff.audit(actor, 'CREATE', 'ATTENDANCE_STATUS', String(created.get('id')), transaction, undefined, { status: input['status'], attendanceDate: input['attendanceDate'] }, outletId);
      return view(created);
    });
  }

  async function list(actor: WorkforceActor, filters: Values) {
    const page = Number(filters['page'] ?? 1); const pageSize = Number(filters['pageSize'] ?? 20);
    if (actor.outletId && filters['outletId'] && actor.outletId !== filters['outletId']) workforceError('Outlet not found.', 404);
    if (filters['outletId']) await staff.checkOutlet(actor, String(filters['outletId']));
    const where: Values = { restaurantId: actor.restaurantId, ...(actor.outletId ? { outletId: actor.outletId } : {}) };
    for (const [filter, column] of [['staffId', 'staffProfileId'], ['outletId', 'outletId'], ['status', 'status'], ['source', 'source']] as const) if (filters[filter]) where[column] = filters[filter];
    if (filters['dateFrom'] || filters['dateTo']) where['attendanceDate'] = { ...(filters['dateFrom'] ? { [Op.gte]: filters['dateFrom'] } : {}), ...(filters['dateTo'] ? { [Op.lte]: filters['dateTo'] } : {}) };
    const result = await models.attendance.findAndCountAll({ where, limit: pageSize, offset: (page - 1) * pageSize, order: [['checkInAt', 'DESC'], ['id', 'DESC']] });
    return { data: result.rows.map(view), pagination: { page, pageSize, total: result.count, totalPages: Math.ceil(result.count / pageSize) } };
  }

  return { get, list, checkIn, checkOut, startBreak, endBreak, correct, setStatus };
}