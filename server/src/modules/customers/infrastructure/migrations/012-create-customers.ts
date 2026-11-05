import { DataTypes, QueryInterface, Sequelize } from 'sequelize';
import { foundationalPermissions } from '../../../access/domain/capabilities';

export async function up(queryInterface: QueryInterface): Promise<void> {
  for (const permission of foundationalPermissions.filter((item) => item.domain === 'customers' || item.domain === 'customer-addresses' || item.domain === 'customer-orders')) {
    await queryInterface.sequelize.query('INSERT INTO permissions (id, code, name, description, domain, action, scope, status, "createdAt", "updatedAt", "deletedAt") VALUES (gen_random_uuid(), :code, :name, :description, :domain, :action, :scope, :status, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, NULL) ON CONFLICT (code) DO NOTHING', { replacements: { code: permission.code, name: permission.name, description: permission.description ?? null, domain: permission.domain, action: permission.action, scope: permission.scope, status: permission.status } });
  }
  await queryInterface.createTable('customer_number_counters', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'RESTRICT' },
    prefix: { type: DataTypes.STRING(40), allowNull: false },
    starting_number: { type: DataTypes.INTEGER, allowNull: false },
    current_number: { type: DataTypes.INTEGER, allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });
  await queryInterface.addConstraint('customer_number_counters', { fields: ['restaurant_id'], type: 'unique', name: 'customer_number_counters_restaurant_unique' });

  await queryInterface.createTable('customers', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'organizations', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'RESTRICT' },
    workspace_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'workspaces', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'RESTRICT' },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'RESTRICT' },
    customer_number: { type: DataTypes.STRING(80), allowNull: false },
    first_name: { type: DataTypes.STRING(120), allowNull: false },
    last_name: { type: DataTypes.STRING(120), allowNull: false },
    display_name: { type: DataTypes.STRING(250), allowNull: true },
    phone: { type: DataTypes.STRING(30), allowNull: true },
    email: { type: DataTypes.STRING(255), allowNull: true },
    date_of_birth: { type: DataTypes.DATEONLY, allowNull: true },
    gender: { type: DataTypes.STRING(40), allowNull: true },
    notes: { type: DataTypes.STRING(1000), allowNull: true },
    status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });
  await queryInterface.addConstraint('customers', { fields: ['restaurant_id', 'customer_number'], type: 'unique', name: 'customers_restaurant_number_unique' });
  await queryInterface.addIndex('customers', ['organization_id'], { name: 'customers_organization_id_idx' });
  await queryInterface.addIndex('customers', ['workspace_id'], { name: 'customers_workspace_id_idx' });
  await queryInterface.addIndex('customers', ['restaurant_id'], { name: 'customers_restaurant_id_idx' });
  await queryInterface.addIndex('customers', ['restaurant_id', 'phone'], { name: 'customers_restaurant_phone_idx' });
  await queryInterface.addIndex('customers', ['restaurant_id', 'email'], { name: 'customers_restaurant_email_idx' });
  await queryInterface.addIndex('customers', ['status'], { name: 'customers_status_idx' });
  await queryInterface.addIndex('customers', ['restaurant_id', 'created_at'], { name: 'customers_restaurant_created_at_idx' });

  await queryInterface.createTable('customer_addresses', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    customer_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'customers', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'RESTRICT' },
    label: { type: DataTypes.STRING(80), allowNull: true },
    recipient_name: { type: DataTypes.STRING(200), allowNull: true },
    phone: { type: DataTypes.STRING(30), allowNull: true },
    address_line1: { type: DataTypes.STRING(250), allowNull: false },
    address_line2: { type: DataTypes.STRING(250), allowNull: true },
    landmark: { type: DataTypes.STRING(200), allowNull: true },
    city: { type: DataTypes.STRING(120), allowNull: false },
    state: { type: DataTypes.STRING(120), allowNull: true },
    postal_code: { type: DataTypes.STRING(20), allowNull: true },
    country: { type: DataTypes.STRING(120), allowNull: false },
    latitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
    longitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
    is_default: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  });
  await queryInterface.addIndex('customer_addresses', ['customer_id'], { name: 'customer_addresses_customer_idx' });
  await queryInterface.addIndex('customer_addresses', ['customer_id', 'is_default'], { name: 'customer_addresses_default_idx' });
  await queryInterface.sequelize.query('CREATE UNIQUE INDEX customer_addresses_one_default_unique ON customer_addresses (customer_id) WHERE is_default = true;');
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query("DELETE FROM role_permissions WHERE permission_id IN (SELECT id FROM permissions WHERE domain IN ('customers', 'customer-addresses', 'customer-orders'));");
  await queryInterface.bulkDelete('permissions', { domain: ['customers', 'customer-addresses', 'customer-orders'] });
  await queryInterface.dropTable('customer_addresses');
  await queryInterface.dropTable('customers');
  await queryInterface.dropTable('customer_number_counters');
}
