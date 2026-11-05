import { Op } from 'sequelize';
import { WorkforceModels } from '../infrastructure/models';
import { WorkforceLeaveModels } from '../infrastructure/leave-models';
import { ScheduleConflict, overlapsLeavePeriod } from '../domain/schedule-conflict';
import { WorkforceActor } from './staff';

export function createScheduleValidator(workforce: WorkforceModels, leave: WorkforceLeaveModels) {
  async function conflicts(actor: WorkforceActor, input: { staffId: string; outletId: string; workDate: string; startTime: string; endTime: string; crossesMidnight: boolean }): Promise<ScheduleConflict[]> {
    const { staffId, outletId, workDate, startTime, endTime } = input;
    const result: ScheduleConflict[] = [];
    const days = [workDate, ...(input.crossesMidnight ? [new Date(Date.parse(`${workDate}T00:00:00.000Z`) + 86400000).toISOString().slice(0, 10)] : [])];
    for (const [index, date] of days.entries()) {
      const intervalStart = index ? '00:00' : startTime;
      const intervalEnd = input.crossesMidnight && !index ? '24:00' : endTime;
      const approved = await leave.requests.findAll({ where: { restaurantId: actor.restaurantId, staffProfileId: staffId, status: 'APPROVED', startDate: { [Op.lte]: date }, endDate: { [Op.gte]: date } } });
      for (const row of approved) {
        if (overlapsLeavePeriod({ workDate: date, shiftStart: intervalStart, shiftEnd: intervalEnd, leaveStart: String(row.get('startDate')), leaveEnd: String(row.get('endDate')), leaveStartTime: row.get('startTime') as string | null, leaveEndTime: row.get('endTime') as string | null })) result.push({ reason: 'LEAVE', date, sourceId: String(row.get('id')) });
      }
      const holidays = await leave.holidays.findAll({ where: { restaurantId: actor.restaurantId, holidayDate: date, status: 'ACTIVE', outletId: { [Op.or]: [null, outletId] } } });
      for (const row of holidays) result.push({ reason: 'HOLIDAY', date, sourceId: String(row.get('id')) });
      const dayOfWeek = new Date(`${date}T00:00:00.000Z`).getUTCDay();
      const rules = await leave.workdays.findAll({ where: { restaurantId: actor.restaurantId, status: 'ACTIVE', dayOfWeek, outletId: { [Op.or]: [null, outletId] } } });
      const rule = rules.find((row) => row.get('outletId') === outletId) ?? rules.find((row) => row.get('outletId') == null);
      if (rule && !rule.get('isWorkingDay')) result.push({ reason: 'NON_WORKING_DAY', date, sourceId: String(rule.get('id')) });
      const available = await workforce.availability.findAll({ where: { restaurantId: actor.restaurantId, staffProfileId: staffId, dayOfWeek, effectiveFrom: { [Op.lte]: date }, [Op.or]: [{ effectiveTo: null }, { effectiveTo: { [Op.gte]: date } }] }, order: [['effectiveFrom', 'DESC'], ['id', 'DESC']] });
      const window = available[0];
      if (window && (!window.get('isAvailable') || (window.get('availableFrom') && intervalStart < String(window.get('availableFrom'))) || (window.get('availableTo') && intervalEnd > String(window.get('availableTo'))))) result.push({ reason: 'UNAVAILABLE', date, sourceId: String(window.get('id')) });
    }
    return result;
  }
  return { conflicts };
}