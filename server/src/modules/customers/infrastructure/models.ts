import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model, Sequelize } from 'sequelize';

export class CustomerModel extends Model<InferAttributes<CustomerModel>, InferCreationAttributes<CustomerModel>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare workspaceId: string;
  declare restaurantId: string;
  declare customerNumber: string;
  declare firstName: string;
  declare lastName: string;
  declare displayName: string | null;
  declare phone: string | null;
  declare email: string | null;
  declare dateOfBirth: Date | null;
  declare gender: string | null;
  declare notes: string | null;
  declare status: 'ACTIVE' | 'INACTIVE';
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class CustomerAddressModel extends Model<InferAttributes<CustomerAddressModel>, InferCreationAttributes<CustomerAddressModel>> {
  declare id: CreationOptional<string>;
  declare customerId: string;
  declare label: string | null;
  declare recipientName: string | null;
  declare phone: string | null;
  declare addressLine1: string;
  declare addressLine2: string | null;
  declare landmark: string | null;
  declare city: string;
  declare state: string | null;
  declare postalCode: string | null;
  declare country: string;
  declare latitude: string | null;
  declare longitude: string | null;
  declare isDefault: boolean;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initCustomerModels(sequelize: Sequelize): void {
  CustomerModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    organizationId: { type: DataTypes.UUID, allowNull: false, field: 'organization_id' },
    workspaceId: { type: DataTypes.UUID, allowNull: false, field: 'workspace_id' },
    restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
    customerNumber: { type: DataTypes.STRING(80), allowNull: false, field: 'customer_number' },
    firstName: { type: DataTypes.STRING(120), allowNull: false, field: 'first_name' },
    lastName: { type: DataTypes.STRING(120), allowNull: false, field: 'last_name' },
    displayName: { type: DataTypes.STRING(250), allowNull: true, field: 'display_name' },
    phone: { type: DataTypes.STRING(30), allowNull: true },
    email: { type: DataTypes.STRING(255), allowNull: true },
    dateOfBirth: { type: DataTypes.DATEONLY, allowNull: true, field: 'date_of_birth' },
    gender: { type: DataTypes.STRING(40), allowNull: true },
    notes: { type: DataTypes.STRING(1000), allowNull: true },
    status: { type: DataTypes.ENUM('ACTIVE', 'INACTIVE'), allowNull: false, defaultValue: 'ACTIVE' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
  }, { sequelize, tableName: 'customers', modelName: 'Customer', timestamps: true, indexes: [{ name: 'customers_restaurant_created_at_idx', fields: ['restaurant_id', 'created_at'] }, { name: 'customers_restaurant_phone_idx', fields: ['restaurant_id', 'phone'] }, { name: 'customers_restaurant_email_idx', fields: ['restaurant_id', 'email'] }, { name: 'customers_status_idx', fields: ['status'] }] });

  CustomerAddressModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    customerId: { type: DataTypes.UUID, allowNull: false, field: 'customer_id' },
    label: { type: DataTypes.STRING(80), allowNull: true },
    recipientName: { type: DataTypes.STRING(200), allowNull: true, field: 'recipient_name' },
    phone: { type: DataTypes.STRING(30), allowNull: true },
    addressLine1: { type: DataTypes.STRING(250), allowNull: false, field: 'address_line1' },
    addressLine2: { type: DataTypes.STRING(250), allowNull: true, field: 'address_line2' },
    landmark: { type: DataTypes.STRING(200), allowNull: true },
    city: { type: DataTypes.STRING(120), allowNull: false },
    state: { type: DataTypes.STRING(120), allowNull: true },
    postalCode: { type: DataTypes.STRING(20), allowNull: true, field: 'postal_code' },
    country: { type: DataTypes.STRING(120), allowNull: false },
    latitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
    longitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
    isDefault: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'is_default' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
  }, { sequelize, tableName: 'customer_addresses', modelName: 'CustomerAddress', timestamps: true, indexes: [{ name: 'customer_addresses_customer_idx', fields: ['customer_id'] }, { name: 'customer_addresses_default_idx', fields: ['customer_id', 'is_default'] }] });

  CustomerAddressModel.belongsTo(CustomerModel, { foreignKey: 'customerId', as: 'customer', onDelete: 'CASCADE', onUpdate: 'RESTRICT' });
  CustomerModel.hasMany(CustomerAddressModel, { foreignKey: 'customerId', as: 'addresses' });
}
