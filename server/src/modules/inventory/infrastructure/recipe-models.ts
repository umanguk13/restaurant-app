import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model, Sequelize } from 'sequelize';

export class InventoryRecipeModel extends Model<InferAttributes<InventoryRecipeModel>, InferCreationAttributes<InventoryRecipeModel>> {
  declare id: CreationOptional<string>;
  declare restaurantId: string;
  declare outletId: string;
  declare menuItemId: string;
  declare name: string;
  declare description: string | null;
  declare version: number;
  declare status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  declare yieldQuantity: string;
  declare yieldUnitId: string;
  declare yieldUnitCode: string;
  declare yieldUnitSymbol: string | null;
  declare effectiveFrom: string | null;
  declare effectiveTo: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class InventoryRecipeComponentModel extends Model<InferAttributes<InventoryRecipeComponentModel>, InferCreationAttributes<InventoryRecipeComponentModel>> {
  declare id: CreationOptional<string>;
  declare recipeId: string;
  declare inventoryItemId: string;
  declare quantity: string;
  declare unitId: string;
  declare unitCode: string;
  declare unitSymbol: string | null;
  declare unitType: string;
  declare unitBaseUnitCode: string | null;
  declare unitConversionFactor: string;
  declare convertedBaseQuantity: string;
  declare baseUnitCode: string;
  declare wastePercent: string;
  declare notes: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class InventoryConsumptionModel extends Model<InferAttributes<InventoryConsumptionModel>, InferCreationAttributes<InventoryConsumptionModel>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare workspaceId: string;
  declare restaurantId: string;
  declare outletId: string;
  declare orderId: string;
  declare status: 'COMPLETED';
  declare idempotencyKey: string;
  declare requestHash: string;
  declare createdBy: string | null;
  declare createdAt: CreationOptional<Date>;
}

export class InventoryConsumptionLineModel extends Model<InferAttributes<InventoryConsumptionLineModel>, InferCreationAttributes<InventoryConsumptionLineModel>> {
  declare id: CreationOptional<string>;
  declare consumptionId: string;
  declare orderItemId: string;
  declare menuItemId: string;
  declare menuItemName: string;
  declare recipeId: string;
  declare recipeVersion: number;
  declare recipeName: string;
  declare recipeComponentId: string;
  declare inventoryItemId: string;
  declare inventoryItemName: string;
  declare sku: string;
  declare soldQuantity: string;
  declare sourceQuantity: string;
  declare sourceUnitCode: string;
  declare sourceUnitSymbol: string | null;
  declare conversionFactor: string;
  declare wastePercent: string;
  declare convertedQuantity: string;
  declare convertedUnitCode: string;
  declare consumedQuantity: string;
  declare consumedUnitCode: string;
  declare createdAt: CreationOptional<Date>;
}

export class InventoryConsumptionReversalModel extends Model<InferAttributes<InventoryConsumptionReversalModel>, InferCreationAttributes<InventoryConsumptionReversalModel>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare workspaceId: string;
  declare restaurantId: string;
  declare outletId: string;
  declare orderId: string;
  declare consumptionId: string;
  declare status: 'REVERSED';
  declare idempotencyKey: string;
  declare requestHash: string;
  declare createdBy: string | null;
  declare createdAt: CreationOptional<Date>;
}

export class InventoryConsumptionReversalLineModel extends Model<InferAttributes<InventoryConsumptionReversalLineModel>, InferCreationAttributes<InventoryConsumptionReversalLineModel>> {
  declare id: CreationOptional<string>;
  declare reversalId: string;
  declare consumptionLineId: string;
  declare inventoryItemId: string;
  declare reversedQuantity: string;
  declare unitCode: string;
  declare createdAt: CreationOptional<Date>;
}

export function initRecipeModels(sequelize: Sequelize): void {
  InventoryRecipeModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
    outletId: { type: DataTypes.UUID, allowNull: false, field: 'outlet_id' },
    menuItemId: { type: DataTypes.UUID, allowNull: false, field: 'menu_item_id' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    description: { type: DataTypes.STRING(1000), allowNull: true },
    version: { type: DataTypes.INTEGER, allowNull: false },
    status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'REVERSED' },
    yieldQuantity: { type: DataTypes.DECIMAL(18, 6), allowNull: false, field: 'yield_quantity' },
    yieldUnitId: { type: DataTypes.UUID, allowNull: false, field: 'yield_unit_id' },
    yieldUnitCode: { type: DataTypes.STRING(80), allowNull: false, field: 'yield_unit_code' },
    yieldUnitSymbol: { type: DataTypes.STRING(20), allowNull: true, field: 'yield_unit_symbol' },
    effectiveFrom: { type: DataTypes.DATEONLY, allowNull: true, field: 'effective_from' },
    effectiveTo: { type: DataTypes.DATEONLY, allowNull: true, field: 'effective_to' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
  }, {
    sequelize,
    tableName: 'inventory_recipes',
    modelName: 'InventoryRecipe',
    timestamps: true,
    indexes: [
      { name: 'inventory_recipes_restaurant_idx', fields: ['restaurant_id'] },
      { name: 'inventory_recipes_outlet_idx', fields: ['outlet_id'] },
      { name: 'inventory_recipes_menu_item_idx', fields: ['menu_item_id'] },
      { name: 'inventory_recipes_status_idx', fields: ['status'] },
      { name: 'inventory_recipes_version_unique', unique: true, fields: ['menu_item_id', 'outlet_id', 'version'] },
    ],
  });
  InventoryRecipeComponentModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    recipeId: { type: DataTypes.UUID, allowNull: false, field: 'recipe_id' },
    inventoryItemId: { type: DataTypes.UUID, allowNull: false, field: 'inventory_item_id' },
    quantity: { type: DataTypes.DECIMAL(18, 6), allowNull: false },
    unitId: { type: DataTypes.UUID, allowNull: false, field: 'unit_id' },
    unitCode: { type: DataTypes.STRING(80), allowNull: false, field: 'unit_code' },
    unitSymbol: { type: DataTypes.STRING(20), allowNull: true, field: 'unit_symbol' },
    unitType: { type: DataTypes.STRING(20), allowNull: false, field: 'unit_type' },
    unitBaseUnitCode: { type: DataTypes.STRING(80), allowNull: true, field: 'unit_base_unit_code' },
    unitConversionFactor: { type: DataTypes.DECIMAL(18, 6), allowNull: false, field: 'unit_conversion_factor' },
    convertedBaseQuantity: { type: DataTypes.DECIMAL(18, 6), allowNull: false, field: 'converted_base_quantity' },
    baseUnitCode: { type: DataTypes.STRING(80), allowNull: false, field: 'base_unit_code' },
    wastePercent: { type: DataTypes.DECIMAL(7, 4), allowNull: false, field: 'waste_percent' },
    notes: { type: DataTypes.STRING(500), allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' },
  }, {
    sequelize,
    tableName: 'inventory_recipe_components',
    modelName: 'InventoryRecipeComponent',
    timestamps: true,
    indexes: [
      { name: 'inventory_recipe_components_recipe_idx', fields: ['recipe_id'] },
      { name: 'inventory_recipe_components_item_idx', fields: ['inventory_item_id'] },
    ],
  });
  InventoryConsumptionModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    organizationId: { type: DataTypes.UUID, allowNull: false, field: 'organization_id' },
    workspaceId: { type: DataTypes.UUID, allowNull: false, field: 'workspace_id' },
    restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
    outletId: { type: DataTypes.UUID, allowNull: false, field: 'outlet_id' },
    orderId: { type: DataTypes.UUID, allowNull: false, field: 'order_id' },
    status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'COMPLETED' },
    idempotencyKey: { type: DataTypes.STRING(120), allowNull: false, field: 'idempotency_key' },
    requestHash: { type: DataTypes.STRING(64), allowNull: false, field: 'request_hash' },
    createdBy: { type: DataTypes.UUID, allowNull: true, field: 'created_by' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
  }, {
    sequelize,
    tableName: 'inventory_consumptions',
    modelName: 'InventoryConsumption',
    timestamps: false,
    indexes: [
      { name: 'inventory_consumptions_organization_id_idx', fields: ['organization_id'] },
      { name: 'inventory_consumptions_workspace_id_idx', fields: ['workspace_id'] },
      { name: 'inventory_consumptions_order_unique', unique: true, fields: ['order_id'] },
      { name: 'inventory_consumptions_idempotency_unique', unique: true, fields: ['restaurant_id', 'idempotency_key'] },
      { name: 'inventory_consumptions_restaurant_id_idx', fields: ['restaurant_id'] },
      { name: 'inventory_consumptions_outlet_id_idx', fields: ['outlet_id'] },
      { name: 'inventory_consumptions_created_at_idx', fields: ['created_at'] },
    ],
  });
  InventoryConsumptionLineModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    consumptionId: { type: DataTypes.UUID, allowNull: false, field: 'consumption_id' },
    orderItemId: { type: DataTypes.UUID, allowNull: false, field: 'order_item_id' },
    menuItemId: { type: DataTypes.UUID, allowNull: false, field: 'menu_item_id' },
    menuItemName: { type: DataTypes.STRING(200), allowNull: false, field: 'menu_item_name' },
    recipeId: { type: DataTypes.UUID, allowNull: false, field: 'recipe_id' },
    recipeVersion: { type: DataTypes.INTEGER, allowNull: false, field: 'recipe_version' },
    recipeName: { type: DataTypes.STRING(200), allowNull: false, field: 'recipe_name' },
    recipeComponentId: { type: DataTypes.UUID, allowNull: false, field: 'recipe_component_id' },
    inventoryItemId: { type: DataTypes.UUID, allowNull: false, field: 'inventory_item_id' },
    inventoryItemName: { type: DataTypes.STRING(200), allowNull: false, field: 'inventory_item_name' },
    sku: { type: DataTypes.STRING(120), allowNull: false },
    soldQuantity: { type: DataTypes.DECIMAL(18, 6), allowNull: false, field: 'sold_quantity' },
    sourceQuantity: { type: DataTypes.DECIMAL(18, 6), allowNull: false, field: 'source_quantity' },
    sourceUnitCode: { type: DataTypes.STRING(80), allowNull: false, field: 'source_unit_code' },
    sourceUnitSymbol: { type: DataTypes.STRING(20), allowNull: true, field: 'source_unit_symbol' },
    conversionFactor: { type: DataTypes.DECIMAL(18, 6), allowNull: false, field: 'conversion_factor' },
    wastePercent: { type: DataTypes.DECIMAL(7, 4), allowNull: false, field: 'waste_percent' },
    convertedQuantity: { type: DataTypes.DECIMAL(18, 6), allowNull: false, field: 'converted_quantity' },
    convertedUnitCode: { type: DataTypes.STRING(80), allowNull: false, field: 'converted_unit_code' },
    consumedQuantity: { type: DataTypes.DECIMAL(18, 6), allowNull: false, field: 'consumed_quantity' },
    consumedUnitCode: { type: DataTypes.STRING(80), allowNull: false, field: 'consumed_unit_code' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
  }, {
    sequelize,
    tableName: 'inventory_consumption_lines',
    modelName: 'InventoryConsumptionLine',
    timestamps: false,
    indexes: [
      { name: 'inventory_consumption_lines_consumption_id_idx', fields: ['consumption_id'] },
      { name: 'inventory_consumption_lines_order_item_id_idx', fields: ['order_item_id'] },
      { name: 'inventory_consumption_lines_recipe_id_idx', fields: ['recipe_id'] },
      { name: 'inventory_consumption_lines_inventory_item_id_idx', fields: ['inventory_item_id'] },
      { name: 'inventory_consumption_lines_created_at_idx', fields: ['created_at'] },
    ],
  });
  InventoryConsumptionReversalModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    organizationId: { type: DataTypes.UUID, allowNull: false, field: 'organization_id' },
    workspaceId: { type: DataTypes.UUID, allowNull: false, field: 'workspace_id' },
    restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
    outletId: { type: DataTypes.UUID, allowNull: false, field: 'outlet_id' },
    orderId: { type: DataTypes.UUID, allowNull: false, field: 'order_id' },
    consumptionId: { type: DataTypes.UUID, allowNull: false, field: 'consumption_id' },
    status: { type: DataTypes.STRING(16), allowNull: false },
    idempotencyKey: { type: DataTypes.STRING(120), allowNull: false, field: 'idempotency_key' },
    requestHash: { type: DataTypes.STRING(64), allowNull: false, field: 'request_hash' },
    createdBy: { type: DataTypes.UUID, allowNull: true, field: 'created_by' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
  }, {
    sequelize,
    tableName: 'inventory_consumption_reversals',
    modelName: 'InventoryConsumptionReversal',
    timestamps: false,
    indexes: [
      { name: 'inventory_consumption_reversals_consumption_unique', unique: true, fields: ['consumption_id'] },
      { name: 'inventory_consumption_reversals_idempotency_unique', unique: true, fields: ['restaurant_id', 'idempotency_key'] },
      { name: 'inventory_consumption_reversals_organization_id_idx', fields: ['organization_id'] },
      { name: 'inventory_consumption_reversals_workspace_id_idx', fields: ['workspace_id'] },
      { name: 'inventory_consumption_reversals_restaurant_id_idx', fields: ['restaurant_id'] },
      { name: 'inventory_consumption_reversals_outlet_id_idx', fields: ['outlet_id'] },
      { name: 'inventory_consumption_reversals_order_id_idx', fields: ['order_id'] },
      { name: 'inventory_consumption_reversals_consumption_id_idx', fields: ['consumption_id'] },
      { name: 'inventory_consumption_reversals_created_at_idx', fields: ['created_at'] },
    ],
  });
  InventoryConsumptionReversalLineModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    reversalId: { type: DataTypes.UUID, allowNull: false, field: 'reversal_id' },
    consumptionLineId: { type: DataTypes.UUID, allowNull: false, field: 'consumption_line_id' },
    inventoryItemId: { type: DataTypes.UUID, allowNull: false, field: 'inventory_item_id' },
    reversedQuantity: { type: DataTypes.DECIMAL(18, 6), allowNull: false, field: 'reversed_quantity' },
    unitCode: { type: DataTypes.STRING(80), allowNull: false, field: 'unit_code' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
  }, {
    sequelize,
    tableName: 'inventory_consumption_reversal_lines',
    modelName: 'InventoryConsumptionReversalLine',
    timestamps: false,
    indexes: [
      { name: 'inventory_consumption_reversal_lines_source_unique', unique: true, fields: ['reversal_id', 'consumption_line_id'] },
      { name: 'inventory_consumption_reversal_lines_reversal_id_idx', fields: ['reversal_id'] },
      { name: 'inventory_consumption_reversal_lines_consumption_line_id_idx', fields: ['consumption_line_id'] },
      { name: 'inventory_consumption_reversal_lines_inventory_item_id_idx', fields: ['inventory_item_id'] },
      { name: 'inventory_consumption_reversal_lines_created_at_idx', fields: ['created_at'] },
    ],
  });
}
