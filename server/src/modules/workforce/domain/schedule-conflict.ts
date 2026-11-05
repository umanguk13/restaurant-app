export type ScheduleConflictReason = 'LEAVE' | 'HOLIDAY' | 'UNAVAILABLE' | 'NON_WORKING_DAY';

export interface ScheduleConflict {
  reason: ScheduleConflictReason;
  date: string;
  sourceId: string;
}

export function overlapsLeavePeriod(input: {
  workDate: string;
  shiftStart: string;
  shiftEnd: string;
  leaveStart: string;
  leaveEnd: string;
  leaveStartTime?: string | null;
  leaveEndTime?: string | null;
}): boolean {
  if (input.workDate < input.leaveStart || input.workDate > input.leaveEnd) return false;
  if (!input.leaveStartTime || !input.leaveEndTime) return true;
  return input.shiftStart < input.leaveEndTime && input.shiftEnd > input.leaveStartTime;
}