import { AppError } from '../../../shared/errors/app-error';

function invalidTime(): never {
  throw new AppError('VALIDATION_ERROR', 'Invalid workforce time interval.', 400);
}

function minuteOfDay(value: string): number {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) invalidTime();
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

export function scheduledWindow(workDate: string, startTime: string, endTime: string, crossesMidnight: boolean): { start: Date; end: Date; minutes: number } {
  const startMinutes = minuteOfDay(startTime);
  const endMinutes = minuteOfDay(endTime);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(workDate)) invalidTime();
  const midnight = new Date(`${workDate}T00:00:00.000Z`);
  if (Number.isNaN(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== workDate) invalidTime();
  const duration = endMinutes - startMinutes + (crossesMidnight ? 1440 : 0);
  if (duration <= 0 || duration > 1440 || (crossesMidnight && endMinutes >= startMinutes)) invalidTime();
  return { start: new Date(midnight.getTime() + startMinutes * 60000), end: new Date(midnight.getTime() + (startMinutes + duration) * 60000), minutes: duration };
}

export function attendanceMinutes(input: {
  checkInAt: Date;
  checkOutAt: Date;
  totalBreakMinutes: number;
  scheduledStartAt?: Date | null;
  scheduledEndAt?: Date | null;
  gracePeriodMinutes?: number;
  overtimeAfterMinutes?: number;
}): { scheduledMinutes: number; workedMinutes: number; lateMinutes: number; earlyLeaveMinutes: number; overtimeMinutes: number } {
  const elapsed = Math.floor((input.checkOutAt.getTime() - input.checkInAt.getTime()) / 60000);
  const { totalBreakMinutes, gracePeriodMinutes = 0, overtimeAfterMinutes = 0 } = input;
  if (!Number.isFinite(elapsed) || elapsed < 0 || !Number.isInteger(totalBreakMinutes) || totalBreakMinutes < 0 || totalBreakMinutes > elapsed || !Number.isInteger(gracePeriodMinutes) || gracePeriodMinutes < 0 || !Number.isInteger(overtimeAfterMinutes) || overtimeAfterMinutes < 0) invalidTime();
  const start = input.scheduledStartAt?.getTime();
  const end = input.scheduledEndAt?.getTime();
  if ((start === undefined) !== (end === undefined) || (start !== undefined && end !== undefined && (!Number.isFinite(start) || !Number.isFinite(end) || end <= start))) invalidTime();
  const scheduledMinutes = start === undefined || end === undefined ? 0 : Math.floor((end - start) / 60000);
  const workedMinutes = elapsed - totalBreakMinutes;
  return {
    scheduledMinutes,
    workedMinutes,
    lateMinutes: start === undefined ? 0 : Math.max(0, Math.floor((input.checkInAt.getTime() - start) / 60000) - gracePeriodMinutes),
    earlyLeaveMinutes: end === undefined ? 0 : Math.max(0, Math.floor((end - input.checkOutAt.getTime()) / 60000)),
    overtimeMinutes: scheduledMinutes ? Math.max(0, workedMinutes - scheduledMinutes - overtimeAfterMinutes) : 0,
  };
}