import { QueryInterface } from 'sequelize';
import { foundationalPermissions } from '../../../access/domain/capabilities';

export async function up(queryInterface: QueryInterface): Promise<void> {
  for (const permission of foundationalPermissions.filter((item) => item.domain === 'integration-diagnostics')) {
    await queryInterface.sequelize.query('INSERT INTO permissions (id, code, name, description, domain, action, scope, status, "createdAt", "updatedAt") VALUES (gen_random_uuid(), :code, :name, :description, :domain, :action, :scope, :status, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT (code) DO NOTHING', { replacements: { code: permission.code, name: permission.name, description: permission.description ?? null, domain: permission.domain, action: permission.action, scope: permission.scope, status: permission.status } });
  }
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query("DELETE FROM role_permissions WHERE permission_id IN (SELECT id FROM permissions WHERE domain='integration-diagnostics')");
  await queryInterface.bulkDelete('permissions', { domain: 'integration-diagnostics' });
}
