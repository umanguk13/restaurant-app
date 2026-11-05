import { Op, Sequelize } from 'sequelize';
import { WorkforceActor, createStaffService, workforceError } from './staff';
import { WorkforceModels } from '../infrastructure/models';
import { WorkforceLeaveModels } from '../infrastructure/leave-models';

interface CalendarEvent { id: string; sourceId: string; type: 'SHIFT' | 'LEAVE' | 'HOLIDAY' | 'AVAILABILITY' | 'ATTENDANCE'; start: string; end: string; staffId: string | null; outletId: string | null; status: string; }

export function createWorkforceCalendar(sequelize: Sequelize, workforce: WorkforceModels, leave: WorkforceLeaveModels) {
  const staff = createStaffService(sequelize, workforce);
  return async (actor: WorkforceActor, query: { dateFrom: string; dateTo: string; outletId?: string; staffId?: string; page: number; pageSize: number }) => {
    await staff.checkTenant(actor);
    const from = new Date(`${query.dateFrom}T00:00:00.000Z`);
    const to = new Date(`${query.dateTo}T00:00:00.000Z`);
    if (to < from || to.getTime() - from.getTime() > 31 * 86400000) workforceError('Calendar range must be at most 31 days.');
    const outletId = query.outletId ?? actor.outletId ?? null;
    if (actor.outletId && outletId !== actor.outletId) workforceError('Outlet not found.', 404);
    if (outletId) await staff.checkOutlet(actor, outletId);
    if (query.staffId) await staff.staff(actor, query.staffId);
    const scope = { restaurantId: actor.restaurantId, ...(outletId ? { outletId } : {}) };
    const person = query.staffId ? { staffProfileId: query.staffId } : {};
    const [shifts, requests, holidays, availability, attendance] = await Promise.all([
      workforce.assignments.findAll({ where: { ...scope, ...person, workDate: { [Op.between]: [query.dateFrom, query.dateTo] } }, order: [['id', 'ASC']], limit: 1001 }),
      leave.requests.findAll({ where: { restaurantId: actor.restaurantId, ...person, status: { [Op.in]: ['PENDING', 'APPROVED'] }, startDate: { [Op.lte]: query.dateTo }, endDate: { [Op.gte]: query.dateFrom }, ...(outletId ? { [Op.or]: [{ outletId: null }, { outletId }] } : {}) }, order: [['id', 'ASC']], limit: 1001 }),
      leave.holidays.findAll({ where: { restaurantId: actor.restaurantId, status: 'ACTIVE', holidayDate: { [Op.between]: [query.dateFrom, query.dateTo] }, ...(outletId ? { [Op.or]: [{ outletId: null }, { outletId }] } : {}) }, order: [['id', 'ASC']], limit: 1001 }),
      workforce.availability.findAll({ where: { restaurantId: actor.restaurantId, ...person, effectiveFrom: { [Op.lte]: query.dateTo }, [Op.or]: [{ effectiveTo: null }, { effectiveTo: { [Op.gte]: query.dateFrom } }] }, order: [['id', 'ASC']], limit: 1001 }),
      workforce.attendance.findAll({ where: { ...scope, ...person, attendanceDate: { [Op.between]: [query.dateFrom, query.dateTo] } }, order: [['id', 'ASC']], limit: 1001 }),
    ]);
    if ([shifts, requests, holidays, availability, attendance].some((group) => group.length > 1000)) workforceError('Narrow the calendar range to retrieve all events.');
    const event = (id: unknown, type: CalendarEvent['type'], start: unknown, end: unknown, staffId: unknown, eventOutletId: unknown, status: unknown): CalendarEvent => ({ id: String(id), sourceId: String(id), type, start: start instanceof Date ? start.toISOString() : String(start), end: end instanceof Date ? end.toISOString() : String(end), staffId: staffId ? String(staffId) : null, outletId: eventOutletId ? String(eventOutletId) : null, status: String(status) });
    const events = [
      ...shifts.map((row) => event(row.get('id'), 'SHIFT', row.get('scheduledStartAt'), row.get('scheduledEndAt'), row.get('staffProfileId'), row.get('outletId'), row.get('status'))),
      ...requests.map((row) => event(row.get('id'), 'LEAVE', row.get('startDate'), row.get('endDate'), row.get('staffProfileId'), row.get('outletId'), row.get('status'))),
      ...holidays.map((row) => event(row.get('id'), 'HOLIDAY', row.get('holidayDate'), row.get('holidayDate'), null, row.get('outletId'), row.get('status'))),
      ...availability.map((row) => event(row.get('id'), 'AVAILABILITY', row.get('effectiveFrom'), row.get('effectiveTo') ?? row.get('effectiveFrom'), row.get('staffProfileId'), null, row.get('isAvailable') ? 'AVAILABLE' : 'UNAVAILABLE')),
      ...attendance.map((row) => event(row.get('id'), 'ATTENDANCE', row.get('checkInAt') ?? row.get('attendanceDate'), row.get('checkOutAt') ?? row.get('attendanceDate'), row.get('staffProfileId'), row.get('outletId'), row.get('status'))),
    ].sort((firstEvent, secondEvent) => firstEvent.start.localeCompare(secondEvent.start) || firstEvent.id.localeCompare(secondEvent.id));
    const { page, pageSize } = query;
    return { data: events.slice((page - 1) * pageSize, page * pageSize), pagination: { page, pageSize, total: events.length, totalPages: Math.ceil(events.length / pageSize) } };
  };
}