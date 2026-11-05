import { overlapsLeavePeriod } from '../../src/modules/workforce/domain/schedule-conflict';

describe('Workforce scheduling conflict windows', () => {
  it('blocks full-day leave and only overlapping partial-day shifts', () => {
    const base = { workDate: '2026-10-20', shiftStart: '09:00', shiftEnd: '17:00', leaveStart: '2026-10-20', leaveEnd: '2026-10-20' };
    expect(overlapsLeavePeriod(base)).toBe(true);
    expect(overlapsLeavePeriod({ ...base, leaveStartTime: '09:00', leaveEndTime: '12:00' })).toBe(true);
    expect(overlapsLeavePeriod({ ...base, shiftStart: '12:00', leaveStartTime: '09:00', leaveEndTime: '12:00' })).toBe(false);
    expect(overlapsLeavePeriod({ ...base, workDate: '2026-10-21' })).toBe(false);
  });
});