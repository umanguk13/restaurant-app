import { QueryInterface } from 'sequelize';

export async function up(queryInterface: QueryInterface): Promise<void> {
  for (const scope of ['ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET']) await queryInterface.sequelize.query('INSERT INTO permissions (id, code, name, description, domain, action, scope, status, "createdAt", "updatedAt") VALUES (gen_random_uuid(), :code, :name, :description, \'expenses\', \'MARK_PAID\', :scope, \'ACTIVE\', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT (code) DO NOTHING', { replacements: { code: `expenses.mark_paid.${scope.toLowerCase()}`, name: 'Mark paid expenses', description: `Mark expenses paid at ${scope.toLowerCase()} scope.`, scope } });
}

export async function down(queryInterface: QueryInterface): Promise<void> { await queryInterface.sequelize.query("DELETE FROM permissions WHERE domain='expenses' AND action='MARK_PAID'"); }
