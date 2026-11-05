import { createHash } from 'crypto';
import { DatabaseError, Op, QueryTypes, Sequelize, UniqueConstraintError } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { WorkforceModels } from '../infrastructure/models';
import { scheduledWindow } from '../domain/time';
import { createStaffService, view, workforceError, WorkforceActor } from './staff';
import { WorkforceLeaveModels } from '../infrastructure/leave-models';
import { createScheduleValidator } from './scheduling';
import { ScheduleConflict } from '../domain/schedule-conflict';

type Values = Record<string, unknown>;

export function createShiftService(sequelize: Sequelize, models: WorkforceModels, leaveModels?: WorkforceLeaveModels) {
  const staff = createStaffService(sequelize, models);
  async function definition(actor: WorkforceActor, id: string) {
    const found = await models.shifts.findOne({ where: { id, restaurantId: actor.restaurantId } });
    if (!found) workforceError('Shift not found.', 404);
    return found;
  }
  async function assignment(actor: WorkforceActor, id: string) {
    const found = await models.assignments.findOne({ where: { id, restaurantId: actor.restaurantId } });
    if (!found) workforceError('Shift assignment not found.', 404);
    return found;
  }
  function verifyTimes(input: Values): void {
    const window = scheduledWindow('2026-01-01', String(input['startTime']), String(input['endTime']), Boolean(input['crossesMidnight']));
    if (Number(input['breakDurationMinutes'] ?? 0) >= window.minutes) workforceError('Break duration must be less than shift duration.');
  }

  async function create(actor: WorkforceActor, input: Values) {
    if (input['outletId']) await staff.checkOutlet(actor, String(input['outletId']));
    verifyTimes(input);
    return sequelize.transaction(async (transaction) => {
      const created = await models.shifts.create({ ...input, restaurantId: actor.restaurantId, status: 'ACTIVE' }, { transaction });
      await staff.audit(actor, 'CREATE', 'SHIFT_DEFINITION', String(created.get('id')), transaction, undefined, { code: input['code'] }, input['outletId'] as string | null);
      return view(created);
    });
  }

  async function update(actor: WorkforceActor, id: string, input: Values) {
    const current = await definition(actor, id);
    if (input['outletId']) await staff.checkOutlet(actor, String(input['outletId']));
    const merged = { ...view(current), ...input };
    verifyTimes(merged);
    return sequelize.transaction(async (transaction) => {
      const before = { startTime: current.get('startTime'), endTime: current.get('endTime'), status: current.get('status') };
      await current.update(input, { transaction });
      await staff.audit(actor, 'UPDATE', 'SHIFT_DEFINITION', id, transaction, before, { startTime: current.get('startTime'), endTime: current.get('endTime'), status: current.get('status') }, current.get('outletId') as string | null);
      return view(current);
    });
  }

  async function schedule(actor: WorkforceActor, input: Values, idempotencyKey: string, overrideReason?: string) {
    if (!idempotencyKey || idempotencyKey.length > 120) workforceError('Idempotency-Key is required.');
    const requestHash = createHash('sha256').update(JSON.stringify({ ...Object.keys(input).sort().reduce<Values>((sorted, name) => { sorted[name] = input[name]; return sorted; }, {}), overrideReason: overrideReason ?? null })).digest('hex');
    const operation = overrideReason ? 'shift-assignment-override' : 'shift-assignment';
    const replay = async () => {
      const record = await models.idempotency.findOne({ where: { restaurantId: actor.restaurantId, actorUserId: actor.userId, idempotencyKey } });
      if (!record) return null;
      if (record.get('requestHash') !== requestHash || record.get('operation') !== operation) workforceError('Idempotency-Key was reused with another payload.', 409);
      if (!record.get('responseData')) workforceError('Idempotent operation is still in progress.', 409);
      return record.get('responseData') as Values;
    };
    const prior = await replay();
    if (prior) return prior;
    const member = await staff.staff(actor, String(input['staffProfileId']));
    const shift = await definition(actor, String(input['shiftDefinitionId']));
    if (member.get('employmentStatus') !== 'ACTIVE' || shift.get('status') !== 'ACTIVE') workforceError('Staff and shift must be active.', 409);
    const outletId = String(input['outletId']);
    const outlet = await staff.checkOutlet(actor, outletId);
    if (shift.get('outletId') && shift.get('outletId') !== outletId) workforceError('Shift does not apply to this outlet.', 404);
    const membership = await models.outlets.findOne({ where: { staffProfileId: member.get('id'), restaurantId: actor.restaurantId, outletId, status: 'ACTIVE', startDate: { [Op.lte]: input['workDate'] }, [Op.or]: [{ endDate: null }, { endDate: { [Op.gte]: input['workDate'] } }] } });
    if (!membership) throw new AppError('WORKFORCE_SCHEDULE_CONFLICT', 'Staff is not assigned to this outlet on the work date.', 409, { reason: 'OUTLET_ASSIGNMENT', date: input['workDate'] });
    const window = scheduledWindow(String(input['workDate']), String(shift.get('startTime')), String(shift.get('endTime')), Boolean(shift.get('crossesMidnight')));
    const zone = outlet.timezone ?? 'UTC';
    const localized = await sequelize.query<{ start_at: Date; end_at: Date }>(`SELECT (CAST(:workDate AS date) + CAST(:startTime AS time)) AT TIME ZONE :zone AS start_at, (CAST(:workDate AS date) + :dayOffset + CAST(:endTime AS time)) AT TIME ZONE :zone AS end_at`, { replacements: { workDate: input['workDate'], startTime: shift.get('startTime'), endTime: shift.get('endTime'), dayOffset: shift.get('crossesMidnight') ? 1 : 0, zone }, type: QueryTypes.SELECT });
    const scheduledStartAt = localized[0].start_at;
    const scheduledEndAt = localized[0].end_at;
    if (scheduledEndAt <= scheduledStartAt || window.minutes <= 0) workforceError('Invalid scheduled shift interval.');
    const overlapping = await models.assignments.findOne({ where: { staffProfileId: member.get('id'), status: { [Op.notIn]: ['CANCELLED', 'NO_SHOW'] }, scheduledStartAt: { [Op.lt]: scheduledEndAt }, scheduledEndAt: { [Op.gt]: scheduledStartAt } } });
    if (overlapping) throw new AppError('WORKFORCE_SCHEDULE_CONFLICT', 'Staff has an overlapping shift assignment.', 409, { reason: 'SHIFT_OVERLAP', date: input['workDate'], shiftAssignmentId: overlapping.get('id') });
    const conflicts: ScheduleConflict[] = leaveModels ? await createScheduleValidator(models, leaveModels).conflicts(actor, { staffId: String(member.get('id')), outletId, workDate: String(input['workDate']), startTime: String(shift.get('startTime')), endTime: String(shift.get('endTime')), crossesMidnight: Boolean(shift.get('crossesMidnight')) }) : [];
    if (conflicts.length && !overrideReason) throw new AppError('WORKFORCE_SCHEDULE_CONFLICT', 'Shift cannot be assigned because the staff member is unavailable.', 409, { reason: conflicts[0].reason, date: conflicts[0].date, conflicts });
    try {
      return await sequelize.transaction(async (transaction) => {
        const idempotency = await models.idempotency.create({ restaurantId: actor.restaurantId, actorUserId: actor.userId, idempotencyKey, requestHash, operation, resourceId: null, responseData: null }, { transaction });
        const created = await models.assignments.create({ staffProfileId: member.get('id'), restaurantId: actor.restaurantId, outletId, shiftDefinitionId: shift.get('id'), workDate: input['workDate'], scheduledStartAt, scheduledEndAt, breakDurationMinutes: shift.get('breakDurationMinutes'), status: 'SCHEDULED', notes: input['notes'] ?? null, overrideReason: overrideReason ?? null, overrideByUserId: overrideReason ? actor.userId : null, overrideConflicts: overrideReason ? conflicts : null }, { transaction });
        await idempotency.update({ resourceId: created.get('id'), responseData: view(created) }, { transaction });
        if (process.env.NODE_ENV === 'test' && process.env.WORKFORCE_RUNTIME === '1' && process.env.WORKFORCE_FORCE_FAILURE === 'shift-assignment') throw new AppError('DATABASE_ERROR', 'Forced Workforce rollback.', 503);
        await staff.audit(actor, 'CREATE', overrideReason ? 'SHIFT_ASSIGNMENT_OVERRIDE' : 'SHIFT_ASSIGNMENT', String(created.get('id')), transaction, undefined, { scheduledStartAt, scheduledEndAt, ...(overrideReason ? { overrideReason, conflicts } : {}) }, outletId);
        return view(created);
      });
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        const previous = await replay();
        if (previous) return previous;
      }
      if (error instanceof DatabaseError && (error.parent as { code?: string }).code === '23P01') throw new AppError('WORKFORCE_SCHEDULE_CONFLICT', 'Staff has an overlapping shift assignment.', 409, { reason: 'SHIFT_OVERLAP', date: input['workDate'] });
      throw error;
    }
  }

  async function transition(actor: WorkforceActor, id: string, next: 'CONFIRMED' | 'CANCELLED' | 'NO_SHOW') {
    const current = await assignment(actor, id);
    const previous = String(current.get('status'));
    if (previous === next) return view(current);
    if ((next === 'CONFIRMED' && previous !== 'SCHEDULED') || (next === 'NO_SHOW' && !['SCHEDULED', 'CONFIRMED'].includes(previous)) || (next === 'CANCELLED' && !['SCHEDULED', 'CONFIRMED'].includes(previous))) workforceError('Invalid shift assignment transition.', 409);
    return sequelize.transaction(async (transaction) => {
      await current.update({ status: next }, { transaction });
      await staff.audit(actor, 'UPDATE', 'SHIFT_ASSIGNMENT', id, transaction, { status: previous }, { status: next }, String(current.get('outletId')));
      return view(current);
    });
  }

  return { definition, assignment, create, update, schedule, transition };
}