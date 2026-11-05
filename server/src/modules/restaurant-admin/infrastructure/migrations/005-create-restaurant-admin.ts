import { DataTypes, QueryInterface, Sequelize } from 'sequelize';

const statusField = { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' };
const lifecycleFields = {
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
  deletedAt: { type: DataTypes.DATE, allowNull: true },
};

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('restaurant_settings', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    status: statusField,
    display_name: { type: DataTypes.STRING(200), allowNull: true },
    legal_name: { type: DataTypes.STRING(250), allowNull: true },
    description: { type: DataTypes.STRING(500), allowNull: true },
    logo_url: { type: DataTypes.STRING(500), allowNull: true },
    website: { type: DataTypes.STRING(250), allowNull: true },
    email: { type: DataTypes.STRING(200), allowNull: true },
    phone: { type: DataTypes.STRING(30), allowNull: true },
    support_email: { type: DataTypes.STRING(200), allowNull: true },
    currency: { type: DataTypes.STRING(10), allowNull: false },
    timezone: { type: DataTypes.STRING(80), allowNull: false },
    locale: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'en-IN' },
    date_format: { type: DataTypes.STRING(40), allowNull: true },
    time_format: { type: DataTypes.STRING(10), allowNull: true },
    tax_registration_number: { type: DataTypes.STRING(80), allowNull: true },
    business_registration_number: { type: DataTypes.STRING(80), allowNull: true },
    address: { type: DataTypes.JSONB, allowNull: true },
    business_hours: { type: DataTypes.JSONB, allowNull: true },
    service_configuration: { type: DataTypes.JSONB, allowNull: true },
    receipt_configuration: { type: DataTypes.JSONB, allowNull: true },
    order_number_configuration: { type: DataTypes.JSONB, allowNull: true },
    kitchen_configuration: { type: DataTypes.JSONB, allowNull: true },
    online_ordering_configuration: { type: DataTypes.JSONB, allowNull: true },
    qr_configuration: { type: DataTypes.JSONB, allowNull: true },
    tax_configuration: { type: DataTypes.JSONB, allowNull: true },
    ...lifecycleFields,
  });

  await queryInterface.addConstraint('restaurant_settings', {
    fields: ['restaurant_id'],
    type: 'unique',
    name: 'restaurant_settings_restaurant_id_unique',
  });
  await queryInterface.addIndex('restaurant_settings', ['restaurant_id'], { name: 'restaurant_settings_restaurant_id_idx' });
  await queryInterface.addIndex('restaurant_settings', ['status'], { name: 'restaurant_settings_status_idx' });

  await queryInterface.createTable('outlet_settings', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    outlet_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'outlets', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    status: statusField,
    display_name: { type: DataTypes.STRING(200), allowNull: true },
    code: { type: DataTypes.STRING(80), allowNull: true },
    phone: { type: DataTypes.STRING(30), allowNull: true },
    email: { type: DataTypes.STRING(200), allowNull: true },
    description: { type: DataTypes.STRING(500), allowNull: true },
    currency: { type: DataTypes.STRING(10), allowNull: false },
    timezone: { type: DataTypes.STRING(80), allowNull: false },
    opening_time: { type: DataTypes.STRING(10), allowNull: true },
    closing_time: { type: DataTypes.STRING(10), allowNull: true },
    capacity: { type: DataTypes.INTEGER, allowNull: true },
    default_preparation_time: { type: DataTypes.INTEGER, allowNull: true },
    receipt_header: { type: DataTypes.STRING(250), allowNull: true },
    receipt_footer: { type: DataTypes.STRING(250), allowNull: true },
    address: { type: DataTypes.JSONB, allowNull: true },
    business_hours: { type: DataTypes.JSONB, allowNull: true },
    service_configuration: { type: DataTypes.JSONB, allowNull: true },
    receipt_configuration: { type: DataTypes.JSONB, allowNull: true },
    order_number_configuration: { type: DataTypes.JSONB, allowNull: true },
    kitchen_configuration: { type: DataTypes.JSONB, allowNull: true },
    qr_configuration: { type: DataTypes.JSONB, allowNull: true },
    ...lifecycleFields,
  });

  await queryInterface.addConstraint('outlet_settings', {
    fields: ['outlet_id'],
    type: 'unique',
    name: 'outlet_settings_outlet_id_unique',
  });
  await queryInterface.addIndex('outlet_settings', ['outlet_id'], { name: 'outlet_settings_outlet_id_idx' });
  await queryInterface.addIndex('outlet_settings', ['status'], { name: 'outlet_settings_status_idx' });

  await queryInterface.createTable('notification_settings', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: Sequelize.literal('gen_random_uuid()') },
    restaurant_id: { type: DataTypes.UUID, allowNull: false, references: { model: 'restaurants', key: 'id' }, onUpdate: 'RESTRICT', onDelete: 'RESTRICT' },
    status: statusField,
    email_enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    sms_enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    whatsapp_enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    push_enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    ...lifecycleFields,
  });

  await queryInterface.addConstraint('notification_settings', {
    fields: ['restaurant_id'],
    type: 'unique',
    name: 'notification_settings_restaurant_id_unique',
  });
  await queryInterface.addIndex('notification_settings', ['restaurant_id'], { name: 'notification_settings_restaurant_id_idx' });
  await queryInterface.addIndex('notification_settings', ['status'], { name: 'notification_settings_status_idx' });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable('notification_settings');
  await queryInterface.dropTable('outlet_settings');
  await queryInterface.dropTable('restaurant_settings');
}