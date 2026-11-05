import { CreationOptional, DataTypes, InferAttributes, InferCreationAttributes, Model, Sequelize } from 'sequelize';

export class MenuModel extends Model<InferAttributes<MenuModel>, InferCreationAttributes<MenuModel>> {
  declare id: CreationOptional<string>;
  declare restaurantId: string;
  declare name: string;
  declare code: string;
  declare description: string | null;
  declare status: 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  declare isDefault: boolean;
  declare displayOrder: number;
  declare validFrom: Date | null;
  declare validTo: Date | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class MenuCategoryModel extends Model<InferAttributes<MenuCategoryModel>, InferCreationAttributes<MenuCategoryModel>> {
  declare id: CreationOptional<string>;
  declare restaurantId: string;
  declare menuId: string;
  declare parentCategoryId: string | null;
  declare name: string;
  declare code: string;
  declare description: string | null;
  declare imageUrl: string | null;
  declare displayOrder: number;
  declare status: 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class MenuItemModel extends Model<InferAttributes<MenuItemModel>, InferCreationAttributes<MenuItemModel>> {
  declare id: CreationOptional<string>;
  declare restaurantId: string;
  declare menuId: string;
  declare categoryId: string;
  declare sku: string;
  declare name: string;
  declare shortName: string | null;
  declare description: string | null;
  declare imageUrl: string | null;
  declare status: 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  declare itemType: 'FOOD' | 'BEVERAGE' | 'COMBO' | 'ADDON' | 'OTHER';
  declare isVegetarian: boolean;
  declare isVegan: boolean;
  declare isAvailable: boolean;
  declare displayOrder: number;
  declare preparationTimeMinutes: number | null;
  declare calorieInfo: string | null;
  declare taxCategoryId: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class MenuItemVariantModel extends Model<InferAttributes<MenuItemVariantModel>, InferCreationAttributes<MenuItemVariantModel>> {
  declare id: CreationOptional<string>;
  declare menuItemId: string;
  declare name: string;
  declare sku: string;
  declare status: 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  declare displayOrder: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class MenuItemPriceModel extends Model<InferAttributes<MenuItemPriceModel>, InferCreationAttributes<MenuItemPriceModel>> {
  declare id: CreationOptional<string>;
  declare menuItemId: string;
  declare variantId: string | null;
  declare outletId: string | null;
  declare price: string;
  declare compareAtPrice: string | null;
  declare currency: string;
  declare effectiveFrom: Date | null;
  declare effectiveTo: Date | null;
  declare isDefault: boolean;
  declare status: 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class TaxCategoryModel extends Model<InferAttributes<TaxCategoryModel>, InferCreationAttributes<TaxCategoryModel>> {
  declare id: CreationOptional<string>;
  declare restaurantId: string;
  declare name: string;
  declare code: string;
  declare description: string | null;
  declare rate: string;
  declare isInclusive: boolean;
  declare status: 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class ModifierGroupModel extends Model<InferAttributes<ModifierGroupModel>, InferCreationAttributes<ModifierGroupModel>> {
  declare id: CreationOptional<string>;
  declare restaurantId: string;
  declare name: string;
  declare code: string;
  declare description: string | null;
  declare selectionType: 'SINGLE' | 'MULTIPLE';
  declare minSelections: number;
  declare maxSelections: number;
  declare isRequired: boolean;
  declare displayOrder: number;
  declare status: 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class ModifierModel extends Model<InferAttributes<ModifierModel>, InferCreationAttributes<ModifierModel>> {
  declare id: CreationOptional<string>;
  declare modifierGroupId: string;
  declare name: string;
  declare code: string;
  declare description: string | null;
  declare priceAdjustment: string;
  declare displayOrder: number;
  declare status: 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class MenuItemModifierGroupModel extends Model<InferAttributes<MenuItemModifierGroupModel>, InferCreationAttributes<MenuItemModifierGroupModel>> {
  declare menuItemId: string;
  declare modifierGroupId: string;
  declare displayOrder: number;
}

export class MenuItemAvailabilityModel extends Model<InferAttributes<MenuItemAvailabilityModel>, InferCreationAttributes<MenuItemAvailabilityModel>> {
  declare id: CreationOptional<string>;
  declare menuItemId: string;
  declare outletId: string | null;
  declare isAvailable: boolean;
  declare reason: string | null;
  declare availableFrom: Date | null;
  declare availableTo: Date | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class RestaurantCatalogPricingModel extends Model<InferAttributes<RestaurantCatalogPricingModel>, InferCreationAttributes<RestaurantCatalogPricingModel>> {
  declare restaurantId: string;
  declare pricingMode: 'COMMON_WITH_OVERRIDES' | 'INDEPENDENT_OUTLET';
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initCatalogModels(sequelize: Sequelize): void {
  MenuModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    code: { type: DataTypes.STRING(80), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    status: { type: DataTypes.ENUM('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED'), allowNull: false, defaultValue: 'DRAFT' },
    isDefault: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'is_default' },
    displayOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'display_order' },
    validFrom: { type: DataTypes.DATE, allowNull: true, field: 'valid_from' },
    validTo: { type: DataTypes.DATE, allowNull: true, field: 'valid_to' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    deletedAt: { type: DataTypes.DATE, allowNull: true },
  }, {
    sequelize,
    tableName: 'menus',
    modelName: 'Menu',
    timestamps: true,
    paranoid: true,
    indexes: [
      { name: 'menus_restaurant_id_idx', fields: ['restaurant_id'] },
      { name: 'menus_restaurant_code_unique', unique: true, fields: ['restaurant_id', 'code'] },
      { name: 'menus_restaurant_default_idx', fields: ['restaurant_id', 'is_default'] },
    ],
  });

  MenuCategoryModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
    menuId: { type: DataTypes.UUID, allowNull: false, field: 'menu_id' },
    parentCategoryId: { type: DataTypes.UUID, allowNull: true, field: 'parent_category_id' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    code: { type: DataTypes.STRING(80), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    imageUrl: { type: DataTypes.STRING(500), allowNull: true, field: 'image_url' },
    displayOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'display_order' },
    status: { type: DataTypes.ENUM('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED'), allowNull: false, defaultValue: 'DRAFT' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    deletedAt: { type: DataTypes.DATE, allowNull: true },
  }, {
    sequelize,
    tableName: 'menu_categories',
    modelName: 'MenuCategory',
    timestamps: true,
    paranoid: true,
    indexes: [
      { name: 'menu_categories_menu_id_idx', fields: ['menu_id'] },
      { name: 'menu_categories_menu_code_unique', unique: true, fields: ['menu_id', 'code'] },
      { name: 'menu_categories_parent_idx', fields: ['parent_category_id'] },
    ],
  });

  MenuItemModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
    menuId: { type: DataTypes.UUID, allowNull: false, field: 'menu_id' },
    categoryId: { type: DataTypes.UUID, allowNull: false, field: 'category_id' },
    sku: { type: DataTypes.STRING(120), allowNull: false },
    name: { type: DataTypes.STRING(200), allowNull: false },
    shortName: { type: DataTypes.STRING(120), allowNull: true, field: 'short_name' },
    description: { type: DataTypes.STRING(500), allowNull: true },
    imageUrl: { type: DataTypes.STRING(500), allowNull: true, field: 'image_url' },
    status: { type: DataTypes.ENUM('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED'), allowNull: false, defaultValue: 'DRAFT' },
    itemType: { type: DataTypes.ENUM('FOOD', 'BEVERAGE', 'COMBO', 'ADDON', 'OTHER'), allowNull: false, field: 'item_type' },
    isVegetarian: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'is_vegetarian' },
    isVegan: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'is_vegan' },
    isAvailable: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'is_available' },
    displayOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'display_order' },
    preparationTimeMinutes: { type: DataTypes.INTEGER, allowNull: true, field: 'preparation_time_minutes' },
    calorieInfo: { type: DataTypes.STRING(80), allowNull: true, field: 'calorie_info' },
    taxCategoryId: { type: DataTypes.UUID, allowNull: true, field: 'tax_category_id' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    deletedAt: { type: DataTypes.DATE, allowNull: true },
  }, {
    sequelize,
    tableName: 'menu_items',
    modelName: 'MenuItem',
    timestamps: true,
    paranoid: true,
    indexes: [
      { name: 'menu_items_restaurant_id_idx', fields: ['restaurant_id'] },
      { name: 'menu_items_menu_id_idx', fields: ['menu_id'] },
      { name: 'menu_items_category_id_idx', fields: ['category_id'] },
      { name: 'menu_items_restaurant_sku_unique', unique: true, fields: ['restaurant_id', 'sku'] },
    ],
  });

  MenuItemVariantModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    menuItemId: { type: DataTypes.UUID, allowNull: false, field: 'menu_item_id' },
    name: { type: DataTypes.STRING(160), allowNull: false },
    sku: { type: DataTypes.STRING(120), allowNull: false },
    status: { type: DataTypes.ENUM('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED'), allowNull: false, defaultValue: 'DRAFT' },
    displayOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'display_order' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    deletedAt: { type: DataTypes.DATE, allowNull: true },
  }, {
    sequelize,
    tableName: 'menu_item_variants',
    modelName: 'MenuItemVariant',
    timestamps: true,
    paranoid: true,
    indexes: [{ name: 'menu_item_variants_item_idx', fields: ['menu_item_id'] }],
  });

  MenuItemPriceModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    menuItemId: { type: DataTypes.UUID, allowNull: false, field: 'menu_item_id' },
    variantId: { type: DataTypes.UUID, allowNull: true, field: 'variant_id' },
    outletId: { type: DataTypes.UUID, allowNull: true, field: 'outlet_id' },
    price: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
    compareAtPrice: { type: DataTypes.DECIMAL(12, 2), allowNull: true, field: 'compare_at_price' },
    currency: { type: DataTypes.STRING(10), allowNull: false },
    effectiveFrom: { type: DataTypes.DATE, allowNull: true, field: 'effective_from' },
    effectiveTo: { type: DataTypes.DATE, allowNull: true, field: 'effective_to' },
    isDefault: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'is_default' },
    status: { type: DataTypes.ENUM('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED'), allowNull: false, defaultValue: 'DRAFT' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    deletedAt: { type: DataTypes.DATE, allowNull: true },
  }, {
    sequelize,
    tableName: 'menu_item_prices',
    modelName: 'MenuItemPrice',
    timestamps: true,
    paranoid: true,
    indexes: [
      { name: 'menu_item_prices_menu_item_id_idx', fields: ['menu_item_id'] },
      { name: 'menu_item_prices_outlet_id_idx', fields: ['outlet_id'] },
      { name: 'menu_item_prices_default_idx', fields: ['menu_item_id', 'outlet_id', 'is_default'] },
    ],
  });

  TaxCategoryModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    code: { type: DataTypes.STRING(80), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    rate: { type: DataTypes.DECIMAL(8, 4), allowNull: false },
    isInclusive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'is_inclusive' },
    status: { type: DataTypes.ENUM('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED'), allowNull: false, defaultValue: 'ACTIVE' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    deletedAt: { type: DataTypes.DATE, allowNull: true },
  }, {
    sequelize,
    tableName: 'tax_categories',
    modelName: 'TaxCategory',
    timestamps: true,
    paranoid: true,
    indexes: [
      { name: 'tax_categories_restaurant_id_idx', fields: ['restaurant_id'] },
      { name: 'tax_categories_restaurant_code_unique', unique: true, fields: ['restaurant_id', 'code'] },
    ],
  });

  ModifierGroupModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    restaurantId: { type: DataTypes.UUID, allowNull: false, field: 'restaurant_id' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    code: { type: DataTypes.STRING(80), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    selectionType: { type: DataTypes.ENUM('SINGLE', 'MULTIPLE'), allowNull: false, field: 'selection_type' },
    minSelections: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'min_selections' },
    maxSelections: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, field: 'max_selections' },
    isRequired: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'is_required' },
    displayOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'display_order' },
    status: { type: DataTypes.ENUM('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED'), allowNull: false, defaultValue: 'ACTIVE' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    deletedAt: { type: DataTypes.DATE, allowNull: true },
  }, {
    sequelize,
    tableName: 'modifier_groups',
    modelName: 'ModifierGroup',
    timestamps: true,
    paranoid: true,
    indexes: [
      { name: 'modifier_groups_restaurant_id_idx', fields: ['restaurant_id'] },
      { name: 'modifier_groups_restaurant_code_unique', unique: true, fields: ['restaurant_id', 'code'] },
    ],
  });

  ModifierModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    modifierGroupId: { type: DataTypes.UUID, allowNull: false, field: 'modifier_group_id' },
    name: { type: DataTypes.STRING(200), allowNull: false },
    code: { type: DataTypes.STRING(80), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    priceAdjustment: { type: DataTypes.DECIMAL(12, 2), allowNull: false, field: 'price_adjustment' },
    displayOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'display_order' },
    status: { type: DataTypes.ENUM('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED'), allowNull: false, defaultValue: 'ACTIVE' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    deletedAt: { type: DataTypes.DATE, allowNull: true },
  }, {
    sequelize,
    tableName: 'modifiers',
    modelName: 'Modifier',
    timestamps: true,
    paranoid: true,
    indexes: [
      { name: 'modifiers_group_id_idx', fields: ['modifier_group_id'] },
      { name: 'modifiers_group_code_unique', unique: true, fields: ['modifier_group_id', 'code'] },
    ],
  });

  MenuItemModifierGroupModel.init({
    menuItemId: { type: DataTypes.UUID, allowNull: false, primaryKey: true, field: 'menu_item_id' },
    modifierGroupId: { type: DataTypes.UUID, allowNull: false, primaryKey: true, field: 'modifier_group_id' },
    displayOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'display_order' },
  }, {
    sequelize,
    tableName: 'menu_item_modifier_groups',
    modelName: 'MenuItemModifierGroup',
    timestamps: false,
    indexes: [{ name: 'menu_item_modifier_groups_item_idx', fields: ['menu_item_id'] }],
  });

  MenuItemAvailabilityModel.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    menuItemId: { type: DataTypes.UUID, allowNull: false, field: 'menu_item_id' },
    outletId: { type: DataTypes.UUID, allowNull: true, field: 'outlet_id' },
    isAvailable: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'is_available' },
    reason: { type: DataTypes.STRING(500), allowNull: true },
    availableFrom: { type: DataTypes.DATE, allowNull: true, field: 'available_from' },
    availableTo: { type: DataTypes.DATE, allowNull: true, field: 'available_to' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    deletedAt: { type: DataTypes.DATE, allowNull: true },
  }, {
    sequelize,
    tableName: 'menu_item_availability',
    modelName: 'MenuItemAvailability',
    timestamps: true,
    paranoid: true,
    indexes: [
      { name: 'menu_item_availability_item_idx', fields: ['menu_item_id'] },
      { name: 'menu_item_availability_outlet_idx', fields: ['outlet_id'] },
    ],
  });

  RestaurantCatalogPricingModel.init({
    restaurantId: { type: DataTypes.UUID, primaryKey: true, allowNull: false, field: 'restaurant_id' },
    pricingMode: { type: DataTypes.ENUM('COMMON_WITH_OVERRIDES', 'INDEPENDENT_OUTLET'), allowNull: false, field: 'pricing_mode' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    sequelize,
    tableName: 'restaurant_catalog_pricing',
    modelName: 'RestaurantCatalogPricing',
    timestamps: true,
    paranoid: false,
  });

  MenuModel.belongsTo(sequelize.models.Restaurant, { foreignKey: 'restaurantId', as: 'restaurant', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  MenuCategoryModel.belongsTo(MenuModel, { foreignKey: 'menuId', as: 'menu', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  MenuCategoryModel.belongsTo(MenuCategoryModel, { foreignKey: 'parentCategoryId', as: 'parentCategory', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  MenuItemModel.belongsTo(MenuModel, { foreignKey: 'menuId', as: 'menu', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  MenuItemModel.belongsTo(MenuCategoryModel, { foreignKey: 'categoryId', as: 'category', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  MenuItemModel.belongsTo(TaxCategoryModel, { foreignKey: 'taxCategoryId', as: 'taxCategory', onDelete: 'SET NULL', onUpdate: 'RESTRICT' });
  MenuItemModel.hasMany(MenuItemVariantModel, { foreignKey: 'menuItemId', as: 'variants', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  MenuItemVariantModel.belongsTo(MenuItemModel, { foreignKey: 'menuItemId', as: 'menuItem', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  MenuItemPriceModel.belongsTo(MenuItemModel, { foreignKey: 'menuItemId', as: 'menuItem', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  MenuItemPriceModel.belongsTo(MenuItemVariantModel, { foreignKey: 'variantId', as: 'variant', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  MenuItemPriceModel.belongsTo(sequelize.models.Outlet, { foreignKey: 'outletId', as: 'outlet', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  TaxCategoryModel.belongsTo(sequelize.models.Restaurant, { foreignKey: 'restaurantId', as: 'restaurant', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  ModifierGroupModel.belongsTo(sequelize.models.Restaurant, { foreignKey: 'restaurantId', as: 'restaurant', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  ModifierModel.belongsTo(ModifierGroupModel, { foreignKey: 'modifierGroupId', as: 'modifierGroup', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  MenuItemModifierGroupModel.belongsTo(MenuItemModel, { foreignKey: 'menuItemId', as: 'menuItem', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  MenuItemModifierGroupModel.belongsTo(ModifierGroupModel, { foreignKey: 'modifierGroupId', as: 'modifierGroup', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  MenuItemAvailabilityModel.belongsTo(MenuItemModel, { foreignKey: 'menuItemId', as: 'menuItem', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
  MenuItemAvailabilityModel.belongsTo(sequelize.models.Outlet, { foreignKey: 'outletId', as: 'outlet', onDelete: 'RESTRICT', onUpdate: 'RESTRICT' });
}