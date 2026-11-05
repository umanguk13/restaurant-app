import { attendanceMinutes, scheduledWindow } from '../../src/modules/workforce/domain/time';

describe('workforce time calculations', () => {
  it('snapshots same-day and overnight shifts in UTC', () => {
    expect(scheduledWindow('2026-10-01', '09:00', '17:00', false)).toEqual({ start: new Date('2026-10-01T09:00:00Z'), end: new Date('2026-10-01T17:00:00Z'), minutes: 480 });
    expect(scheduledWindow('2026-10-01', '22:00', '06:00', true)).toEqual({ start: new Date('2026-10-01T22:00:00Z'), end: new Date('2026-10-02T06:00:00Z'), minutes: 480 });
    expect(() => scheduledWindow('2026-10-01', '25:00', '06:00', true)).toThrow();
    expect(() => scheduledWindow('2026-10-01', '22:00', '06:00', false)).toThrow();
  });

  it('deducts breaks and calculates late, early leave, and overtime without negatives', () => {
    const scheduledStartAt = new Date('2026-10-01T09:00:00Z');
    const scheduledEndAt = new Date('2026-10-01T17:00:00Z');
    expect(attendanceMinutes({ checkInAt: new Date('2026-10-01T09:15:00Z'), checkOutAt: new Date('2026-10-01T18:00:00Z'), totalBreakMinutes: 30, scheduledStartAt, scheduledEndAt, gracePeriodMinutes: 5, overtimeAfterMinutes: 15 })).toEqual({ scheduledMinutes: 480, workedMinutes: 495, lateMinutes: 10, earlyLeaveMinutes: 0, overtimeMinutes: 0 });
    expect(() => attendanceMinutes({ checkInAt: scheduledEndAt, checkOutAt: scheduledStartAt, totalBreakMinutes: 0 })).toThrow();
    expect(() => attendanceMinutes({ checkInAt: scheduledStartAt, checkOutAt: scheduledEndAt, totalBreakMinutes: 481 })).toThrow();
  });
});