import { DataTypes, Op, QueryInterface, Sequelize } from 'sequelize';

const lifecycle = { created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') }, updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') } };

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.addColumn('orders', 'operator_staff_id', { type: DataTypes.UUID, allowNull: true, references: { model: 'staff_profiles', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'SET NULL' });
  await queryInterface.addIndex('orders', ['operator_staff_id'], { name: 'orders_operator_staff_id_idx' });

  await queryInterface.createTable('workforce_metric_catalog', {
    metric_code: { type: DataTypes.STRING(80), primaryKey: true }, name: { type: DataTypes.STRING(160), allowNull: false }, description: { type: DataTypes.STRING(1000), allowNull: false }, source_domain: { type: DataTypes.STRING(80), allowNull: false }, aggregation_type: { type: DataTypes.STRING(20), allowNull: false }, unit: { type: DataTypes.STRING(20), allowNull: false }, supported_scope: { type: DataTypes.STRING(20), allowNull: false }, direction: { type: DataTypes.STRING(30), allowNull: false }, active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }, ...lifecycle,
  });
  await queryInterface.bulkInsert('workforce_metric_catalog', [
    ['ORDERS_HANDLED', 'Orders handled', 'Orders attributed to the operator staff member.', 'Orders', 'COUNT', 'COUNT', 'STAFF', 'HIGHER_IS_BETTER'],
    ['COMPLETED_ORDERS', 'Completed orders', 'Completed orders attributed to the operator staff member.', 'Orders', 'COUNT', 'COUNT', 'STAFF', 'HIGHER_IS_BETTER'],
    ['CANCELLED_ORDERS', 'Cancelled orders', 'Cancelled orders attributed to the operator staff member.', 'Orders', 'COUNT', 'COUNT', 'STAFF', 'LOWER_IS_BETTER'],
    ['SALES_VALUE', 'Sales value', 'Grand total of completed orders; order source of truth.', 'Orders', 'SUM', 'CURRENCY', 'RESTAURANT', 'HIGHER_IS_BETTER'],
    ['AVERAGE_ORDER_VALUE', 'Average order value', 'Completed order sales value divided by completed orders.', 'Orders', 'AVG', 'CURRENCY', 'STAFF', 'HIGHER_IS_BETTER'],
    ['SCHEDULED_MINUTES', 'Scheduled minutes', 'Sum of scheduled shift assignment minutes.', 'Workforce', 'SUM', 'MINUTES', 'STAFF', 'TARGET_MATCH'],
    ['WORKED_MINUTES', 'Worked minutes', 'Sum of valid attendance worked minutes.', 'Workforce', 'SUM', 'MINUTES', 'STAFF', 'HIGHER_IS_BETTER'],
    ['OVERTIME_MINUTES', 'Overtime minutes', 'Sum of attendance overtime minutes.', 'Workforce', 'SUM', 'MINUTES', 'STAFF', 'LOWER_IS_BETTER'],
    ['ATTENDANCE_DAYS', 'Attendance days', 'Count of attendance records with worked attendance.', 'Workforce', 'COUNT', 'DAYS', 'STAFF', 'HIGHER_IS_BETTER'],
    ['LATE_MINUTES', 'Late minutes', 'Sum of attendance late minutes.', 'Workforce', 'SUM', 'MINUTES', 'STAFF', 'LOWER_IS_BETTER'],
    ['PUNCTUALITY_RATE', 'Punctuality rate', 'On-time eligible attendance records divided by eligible scheduled attendance records.', 'Workforce', 'RATE', 'PERCENT', 'STAFF', 'HIGHER_IS_BETTER'],
    ['LEAVE_DAYS', 'Approved leave days', 'Sum of approved leave request duration days.', 'Workforce Leave', 'SUM', 'DAYS', 'STAFF', 'TARGET_MATCH'],
    ['LEAVE_REQUESTS', 'Approved leave requests', 'Count of approved leave requests.', 'Workforce Leave', 'COUNT', 'COUNT', 'STAFF', 'TARGET_MATCH'],
  ].map(([metricCode, name, description, sourceDomain, aggregationType, unit, supportedScope, direction]) => ({ metric_code: metricCode, name, description, source_domain: sourceDomain, aggregation_type: aggregationType, unit, supported_scope: supportedScope, direction, active: true, created_at: new Date(), updated_at: new Date() })));

  await queryInterface.createTable('workforce_performance_periods', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') }, organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'organizations', key: 'id' } }, workspace_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'workspaces', key: 'id' } }, restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' } }, name: { type: DataTypes.STRING(160), allowNull: false }, period_type: { type: DataTypes.STRING(20), allowNull: false }, start_date: { type: DataTypes.DATEONLY, allowNull: false }, end_date: { type: DataTypes.DATEONLY, allowNull: false }, status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'DRAFT' }, ...lifecycle,
  });
  await queryInterface.addConstraint('workforce_performance_periods', { fields: ['start_date', 'end_date'], type: 'check', where: { start_date: { [Op.lte]: Sequelize.col('end_date') } }, name: 'workforce_performance_periods_dates_check' });
  await queryInterface.addIndex('workforce_performance_periods', ['restaurant_id', 'start_date', 'end_date'], { name: 'workforce_performance_periods_restaurant_dates_idx' });

  await queryInterface.createTable('workforce_performance_targets', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') }, performance_period_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'workforce_performance_periods', key: 'id' }, onDelete: 'CASCADE' }, restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' } }, outlet_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'outlets', key: 'id' } }, staff_profile_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'staff_profiles', key: 'id' } }, metric_code: { type: DataTypes.STRING(80), allowNull: false, references: { model: 'workforce_metric_catalog', key: 'metric_code' } }, target_value: { type: DataTypes.DECIMAL(18, 4), allowNull: false }, unit: { type: DataTypes.STRING(20), allowNull: false }, status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'ACTIVE' }, ...lifecycle,
  });
  await queryInterface.addConstraint('workforce_performance_targets', { fields: ['target_value'], type: 'check', where: { target_value: { [Op.gte]: 0 } }, name: 'workforce_performance_targets_nonnegative_check' });
  await queryInterface.sequelize.query("CREATE UNIQUE INDEX workforce_performance_targets_active_unique ON workforce_performance_targets (performance_period_id, restaurant_id, COALESCE(outlet_id, '00000000-0000-0000-0000-000000000000'), COALESCE(staff_profile_id, '00000000-0000-0000-0000-000000000000'), metric_code) WHERE status = 'ACTIVE'");
  await queryInterface.addIndex('workforce_performance_targets', ['performance_period_id', 'metric_code'], { name: 'workforce_performance_targets_period_metric_idx' });

  await queryInterface.createTable('workforce_performance_snapshots', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') }, performance_period_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'workforce_performance_periods', key: 'id' } }, restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' } }, outlet_id: { type: DataTypes.UUID, allowNull: true, references: { model: 'outlets', key: 'id' } }, staff_profile_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'staff_profiles', key: 'id' } }, metric_code: { type: DataTypes.STRING(80), allowNull: false, references: { model: 'workforce_metric_catalog', key: 'metric_code' } }, actual_value: { type: DataTypes.DECIMAL(18, 4), allowNull: false }, target_value: { type: DataTypes.DECIMAL(18, 4), allowNull: true }, achievement_percent: { type: DataTypes.DECIMAL(18, 4), allowNull: true }, calculated_at: { type: DataTypes.DATE, allowNull: false }, calculation_version: { type: DataTypes.INTEGER, allowNull: false }, status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'CALCULATED' }, ...lifecycle,
  });
  await queryInterface.addConstraint('workforce_performance_snapshots', { fields: ['calculation_version'], type: 'check', where: { calculation_version: { [Op.gt]: 0 } }, name: 'workforce_performance_snapshots_version_check' });
  await queryInterface.addIndex('workforce_performance_snapshots', ['staff_profile_id', 'performance_period_id', 'metric_code'], { name: 'workforce_performance_snapshots_staff_period_metric_idx' });
  await queryInterface.addIndex('workforce_performance_snapshots', ['performance_period_id', 'calculation_version'], { name: 'workforce_performance_snapshots_period_version_idx' });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable('workforce_performance_snapshots');
  await queryInterface.dropTable('workforce_performance_targets');
  await queryInterface.dropTable('workforce_performance_periods');
  await queryInterface.dropTable('workforce_metric_catalog');
  await queryInterface.removeIndex('orders', 'orders_operator_staff_id_idx');
  await queryInterface.removeColumn('orders', 'operator_staff_id');
}
