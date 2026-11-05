import { DataTypes, Model, ModelStatic, Sequelize } from 'sequelize';

type WorkforceRow = Model<Record<string, unknown>, Record<string, unknown>>;
export type WorkforceTable = ModelStatic<WorkforceRow>;

function columns(fields: Record<string, unknown>): Record<string, unknown> {
  return { id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true }, ...fields };
}

const uuid = { type: DataTypes.UUID, allowNull: false };
const nullableUuid = { type: DataTypes.UUID, allowNull: true };
const date = { type: DataTypes.DATE, allowNull: false };
const optionalDate = { type: DataTypes.DATE, allowNull: true };
const text = { type: DataTypes.STRING, allowNull: false };
const optionalText = { type: DataTypes.STRING, allowNull: true };
const minutes = { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 };

export function initWorkforceModels(sequelize: Sequelize) {
  const define = (name: string, tableName: string, fields: Record<string, unknown>): WorkforceTable => sequelize.define<WorkforceRow>(name, columns(Object.fromEntries(Object.entries(fields).map(([key, options]) => [key, { ...(options as object) }]))) as never, { tableName, underscored: true, timestamps: true });
  return {
    staff: define('WorkforceStaff', 'staff_profiles', { userId: uuid, organizationId: uuid, workspaceId: uuid, restaurantId: uuid, primaryOutletId: nullableUuid, employeeNumber: text, firstName: text, lastName: text, displayName: optionalText, phone: optionalText, email: optionalText, joiningDate: { type: DataTypes.DATEONLY, allowNull: false }, employmentType: text, employmentStatus: text, departmentId: nullableUuid, jobTitleId: nullableUuid, notes: optionalText }),
    outlets: define('WorkforceStaffOutlet', 'staff_outlet_assignments', { staffProfileId: uuid, restaurantId: uuid, outletId: uuid, isPrimary: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }, startDate: { type: DataTypes.DATEONLY, allowNull: false }, endDate: { type: DataTypes.DATEONLY, allowNull: true }, status: text }),
    departments: define('WorkforceDepartment', 'staff_departments', { restaurantId: uuid, code: text, name: text, status: text }),
    jobTitles: define('WorkforceJobTitle', 'staff_job_titles', { restaurantId: uuid, code: text, name: text, status: text }),
    shifts: define('WorkforceShift', 'shift_definitions', { restaurantId: uuid, outletId: nullableUuid, name: text, code: text, startTime: text, endTime: text, crossesMidnight: { type: DataTypes.BOOLEAN, allowNull: false }, breakDurationMinutes: minutes, gracePeriodMinutes: minutes, overtimeAfterMinutes: minutes, status: text }),
    assignments: define('WorkforceShiftAssignment', 'shift_assignments', { staffProfileId: uuid, restaurantId: uuid, outletId: uuid, shiftDefinitionId: uuid, workDate: { type: DataTypes.DATEONLY, allowNull: false }, scheduledStartAt: date, scheduledEndAt: date, breakDurationMinutes: minutes, status: text, notes: optionalText, overrideReason: optionalText, overrideByUserId: nullableUuid, overrideConflicts: { type: DataTypes.JSONB, allowNull: true } }),
    attendance: define('WorkforceAttendance', 'attendance_records', { staffProfileId: uuid, restaurantId: uuid, outletId: uuid, shiftAssignmentId: nullableUuid, leaveRequestId: nullableUuid, attendanceDate: { type: DataTypes.DATEONLY, allowNull: false }, checkInAt: optionalDate, checkOutAt: optionalDate, scheduledStartAt: optionalDate, scheduledEndAt: optionalDate, scheduledMinutes: minutes, approvedLeaveMinutes: minutes, gracePeriodMinutes: minutes, overtimeAfterMinutes: minutes, totalBreakMinutes: minutes, workedMinutes: minutes, lateMinutes: minutes, earlyLeaveMinutes: minutes, overtimeMinutes: minutes, status: text, source: text, notes: optionalText }),
    breaks: define('WorkforceBreak', 'attendance_breaks', { attendanceRecordId: uuid, breakStartAt: date, breakEndAt: optionalDate, durationMinutes: minutes, type: text }),
    corrections: define('WorkforceCorrection', 'attendance_corrections', { attendanceRecordId: uuid, actorUserId: uuid, reason: text, beforeState: { type: DataTypes.JSONB, allowNull: false }, afterState: { type: DataTypes.JSONB, allowNull: false } }),
    availability: define('WorkforceAvailability', 'staff_availabilities', { staffProfileId: uuid, restaurantId: uuid, dayOfWeek: { type: DataTypes.INTEGER, allowNull: false }, availableFrom: optionalText, availableTo: optionalText, isAvailable: { type: DataTypes.BOOLEAN, allowNull: false }, effectiveFrom: { type: DataTypes.DATEONLY, allowNull: false }, effectiveTo: { type: DataTypes.DATEONLY, allowNull: true } }),
    idempotency: define('WorkforceIdempotency', 'workforce_idempotency_keys', { restaurantId: uuid, actorUserId: uuid, idempotencyKey: text, requestHash: text, operation: text, resourceId: nullableUuid, responseData: { type: DataTypes.JSONB, allowNull: true } }),
  };
}

export type WorkforceModels = ReturnType<typeof initWorkforceModels>;

export function workforceModels(sequelize: Sequelize): WorkforceModels {
  const table = (name: string): WorkforceTable => sequelize.models[name] as WorkforceTable;
  return {
    staff: table('WorkforceStaff'), outlets: table('WorkforceStaffOutlet'), departments: table('WorkforceDepartment'), jobTitles: table('WorkforceJobTitle'),
    shifts: table('WorkforceShift'), assignments: table('WorkforceShiftAssignment'), attendance: table('WorkforceAttendance'), breaks: table('WorkforceBreak'),
    corrections: table('WorkforceCorrection'), availability: table('WorkforceAvailability'), idempotency: table('WorkforceIdempotency'),
  };
}