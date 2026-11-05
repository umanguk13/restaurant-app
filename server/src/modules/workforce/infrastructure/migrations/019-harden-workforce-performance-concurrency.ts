import { QueryInterface } from 'sequelize';

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.addIndex('workforce_performance_snapshots', ['performance_period_id', 'staff_profile_id', 'metric_code', 'calculation_version'], { name: 'workforce_performance_snapshots_version_unique', unique: true });
  await queryInterface.sequelize.query("CREATE UNIQUE INDEX workforce_performance_snapshots_calculated_unique ON workforce_performance_snapshots (performance_period_id, staff_profile_id, metric_code) WHERE status = 'CALCULATED'");
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.removeIndex('workforce_performance_snapshots', 'workforce_performance_snapshots_calculated_unique');
  await queryInterface.removeIndex('workforce_performance_snapshots', 'workforce_performance_snapshots_version_unique');
}
