import { DataTypes, Model, ModelStatic, Sequelize } from 'sequelize';

type LeaveRow = Model<Record<string, unknown>, Record<string, unknown>>;
export type LeaveTable = ModelStatic<LeaveRow>;
const uuid = { type: DataTypes.UUID, allowNull: false };
const nullableUuid = { type: DataTypes.UUID, allowNull: true };
const text = { type: DataTypes.STRING, allowNull: false };
const optionalText = { type: DataTypes.STRING, allowNull: true };
const day = { type: DataTypes.DATEONLY, allowNull: false };
const optionalDay = { type: DataTypes.DATEONLY, allowNull: true };
const decimal = { type: DataTypes.DECIMAL(12, 4), allowNull: false, defaultValue: '0.0000' };
const flag = { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false };

export function initWorkforceLeaveModels(sequelize: Sequelize) {
  const define = (name: string, tableName: string, fields: Record<string, unknown>): LeaveTable => sequelize.define<LeaveRow>(name, { id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true }, ...Object.fromEntries(Object.entries(fields).map(([key, options]) => [key, { ...(options as object) }])) } as never, { tableName, underscored: true, timestamps: true });
  return {
    types: define('WorkforceLeaveType', 'workforce_leave_types', { organizationId: uuid, workspaceId: uuid, restaurantId: uuid, code: text, name: text, description: optionalText, isPaid: flag, requiresApproval: flag, allowHalfDay: flag, allowHourly: flag, requiresReason: flag, maxConsecutiveDays: { type: DataTypes.INTEGER, allowNull: true }, status: text }),
    policies: define('WorkforceLeavePolicy', 'workforce_leave_policies', { restaurantId: uuid, leaveTypeId: uuid, annualAllocation: decimal, carryForwardAllowed: flag, maxCarryForwardDays: decimal, allowNegativeBalance: flag, minNoticeDays: { type: DataTypes.INTEGER, allowNull: false }, maxConsecutiveDays: { type: DataTypes.INTEGER, allowNull: true }, status: text, effectiveFrom: day, effectiveTo: optionalDay }),
    balances: define('WorkforceLeaveBalance', 'workforce_leave_balances', { staffProfileId: uuid, restaurantId: uuid, leaveTypeId: uuid, year: { type: DataTypes.INTEGER, allowNull: false }, allocatedDays: decimal, carriedForwardDays: decimal, usedDays: decimal, pendingDays: decimal, availableDays: { type: DataTypes.DECIMAL(12, 4), allowNull: true }, status: text }),
    requests: define('WorkforceLeaveRequest', 'workforce_leave_requests', { staffProfileId: uuid, restaurantId: uuid, outletId: nullableUuid, leaveTypeId: uuid, leaveBalanceId: nullableUuid, startDate: day, endDate: day, startTime: optionalText, endTime: optionalText, durationDays: decimal, durationMinutes: { type: DataTypes.INTEGER, allowNull: true }, isHalfDay: flag, reason: optionalText, status: text, requestedAt: { type: DataTypes.DATE, allowNull: false }, reviewedAt: { type: DataTypes.DATE, allowNull: true }, reviewedByUserId: nullableUuid, rejectionReason: optionalText, cancellationReason: optionalText }),
    holidays: define('WorkforceHoliday', 'workforce_holidays', { organizationId: uuid, workspaceId: uuid, restaurantId: uuid, outletId: nullableUuid, name: text, holidayDate: day, holidayType: text, description: optionalText, status: text }),
    workdays: define('WorkforceWorkdayRule', 'workforce_workday_rules', { restaurantId: uuid, outletId: nullableUuid, dayOfWeek: { type: DataTypes.INTEGER, allowNull: false }, isWorkingDay: flag, defaultShiftDefinitionId: nullableUuid, status: text }),
  };
}

export type WorkforceLeaveModels = ReturnType<typeof initWorkforceLeaveModels>;

export function workforceLeaveModels(sequelize: Sequelize): WorkforceLeaveModels {
  const table = (name: string): LeaveTable => sequelize.models[name] as LeaveTable;
  return { types: table('WorkforceLeaveType'), policies: table('WorkforceLeavePolicy'), balances: table('WorkforceLeaveBalance'), requests: table('WorkforceLeaveRequest'), holidays: table('WorkforceHoliday'), workdays: table('WorkforceWorkdayRule') };
}