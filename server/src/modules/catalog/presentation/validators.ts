import { Joi } from '../../../shared/validation/validation';

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });
const status = Joi.string().valid('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED');
const itemType = Joi.string().valid('FOOD', 'BEVERAGE', 'COMBO', 'ADDON', 'OTHER');
const selectionType = Joi.string().valid('SINGLE', 'MULTIPLE');
const menuItemIds = Joi.string().max(3700).custom((value, helpers) => {
  const ids = value.split(',');
  if (ids.length > 100 || ids.some((id: string) => uuid.validate(id).error)) {
    return helpers.error('string.pattern.base');
  }
  return value;
});
const pagination = {
  page: Joi.number().integer().min(1).optional(),
  pageSize: Joi.number().integer().min(1).max(100).optional(),
  sortBy: Joi.string().valid('createdAt', 'updatedAt', 'name', 'code', 'status', 'displayOrder', 'price', 'effectiveFrom', 'effectiveTo').optional(),
  sortOrder: Joi.string().valid('asc', 'desc').optional(),
  status: status.optional(),
};

export const menuParamsSchema = Joi.object({ id: uuid.required() }).unknown(false);
export const menuListSchema = Joi.object({ ...pagination, restaurantId: uuid.optional() }).unknown(false);
export const menuCreateSchema = Joi.object({ restaurantId: uuid.required(), name: Joi.string().trim().min(2).max(200).required(), code: Joi.string().trim().min(2).max(80).required(), description: Joi.string().trim().max(500).allow(null, '').optional(), status: status.default('DRAFT'), isDefault: Joi.boolean().default(false), displayOrder: Joi.number().integer().min(0).default(0), validFrom: Joi.date().iso().allow(null).optional(), validTo: Joi.date().iso().allow(null).optional() }).unknown(false);
export const menuUpdateSchema = Joi.object({ name: Joi.string().trim().min(2).max(200).optional(), code: Joi.string().trim().min(2).max(80).optional(), description: Joi.string().trim().max(500).allow(null, '').optional(), status: status.optional(), isDefault: Joi.boolean().optional(), displayOrder: Joi.number().integer().min(0).optional(), validFrom: Joi.date().iso().allow(null).optional(), validTo: Joi.date().iso().allow(null).optional() }).min(1).unknown(false);

export const categoryParamsSchema = menuParamsSchema;
export const categoryListSchema = Joi.object({ ...pagination, menuId: uuid.optional(), restaurantId: uuid.optional(), search: Joi.string().trim().max(120).optional() }).unknown(false);
export const categoryCreateSchema = Joi.object({ menuId: uuid.required(), parentCategoryId: uuid.allow(null).optional(), name: Joi.string().trim().min(2).max(200).required(), code: Joi.string().trim().min(2).max(80).required(), description: Joi.string().trim().max(500).allow(null, '').optional(), imageUrl: Joi.string().uri().max(500).allow(null, '').optional(), displayOrder: Joi.number().integer().min(0).default(0), status: status.default('DRAFT') }).unknown(false);
export const categoryUpdateSchema = Joi.object({ parentCategoryId: uuid.allow(null).optional(), name: Joi.string().trim().min(2).max(200).optional(), code: Joi.string().trim().min(2).max(80).optional(), description: Joi.string().trim().max(500).allow(null, '').optional(), imageUrl: Joi.string().uri().max(500).allow(null, '').optional(), displayOrder: Joi.number().integer().min(0).optional(), status: status.optional() }).min(1).unknown(false);

export const itemParamsSchema = menuParamsSchema;
export const itemListSchema = Joi.object({ ...pagination, menuId: uuid.optional(), categoryId: uuid.optional(), restaurantId: uuid.optional(), itemType: itemType.optional(), isAvailable: Joi.boolean().optional(), search: Joi.string().trim().max(120).optional() }).unknown(false);
export const itemCreateSchema = Joi.object({ restaurantId: uuid.required(), menuId: uuid.required(), categoryId: uuid.required(), sku: Joi.string().trim().min(2).max(120).required(), name: Joi.string().trim().min(2).max(200).required(), shortName: Joi.string().trim().max(120).allow(null, '').optional(), description: Joi.string().trim().max(500).allow(null, '').optional(), imageUrl: Joi.string().uri().max(500).allow(null, '').optional(), status: status.default('DRAFT'), itemType: itemType.required(), isVegetarian: Joi.boolean().default(false), isVegan: Joi.boolean().default(false), isAvailable: Joi.boolean().default(true), displayOrder: Joi.number().integer().min(0).default(0), preparationTimeMinutes: Joi.number().integer().min(0).allow(null).optional(), calorieInfo: Joi.string().trim().max(80).allow(null, '').optional(), taxCategoryId: uuid.allow(null).optional() }).unknown(false);
export const itemUpdateSchema = Joi.object({ menuId: uuid.optional(), categoryId: uuid.optional(), sku: Joi.string().trim().min(2).max(120).optional(), name: Joi.string().trim().min(2).max(200).optional(), shortName: Joi.string().trim().max(120).allow(null, '').optional(), description: Joi.string().trim().max(500).allow(null, '').optional(), imageUrl: Joi.string().uri().max(500).allow(null, '').optional(), status: status.optional(), itemType: itemType.optional(), isVegetarian: Joi.boolean().optional(), isVegan: Joi.boolean().optional(), isAvailable: Joi.boolean().optional(), displayOrder: Joi.number().integer().min(0).optional(), preparationTimeMinutes: Joi.number().integer().min(0).allow(null).optional(), calorieInfo: Joi.string().trim().max(80).allow(null, '').optional(), taxCategoryId: uuid.allow(null).optional() }).min(1).unknown(false);

export const priceParamsSchema = menuParamsSchema;
export const variantParamsSchema = Joi.object({ id: uuid.optional(), variantId: uuid.optional() }).or('id', 'variantId').unknown(false);
export const variantCreateSchema = Joi.object({ name: Joi.string().trim().min(1).max(160).required(), sku: Joi.string().trim().min(2).max(120).required(), status: status.default('ACTIVE'), displayOrder: Joi.number().integer().min(0).default(0) }).unknown(false);
export const variantUpdateSchema = Joi.object({ name: Joi.string().trim().min(1).max(160).optional(), sku: Joi.string().trim().min(2).max(120).optional(), status: status.optional(), displayOrder: Joi.number().integer().min(0).optional() }).min(1).unknown(false);
export const pricingModeSchema = Joi.object({ pricingMode: Joi.string().valid('COMMON_WITH_OVERRIDES', 'INDEPENDENT_OUTLET').required() }).unknown(false);
export const pricingModeQuerySchema = Joi.object({ restaurantId: uuid.optional() }).unknown(false);
export const priceListSchema = Joi.object({ ...pagination, menuItemId: uuid.optional(), menuItemIds: menuItemIds.optional(), variantId: uuid.optional(), outletId: uuid.optional() }).unknown(false);
export const priceCreateSchema = Joi.object({ menuItemId: uuid.required(), variantId: uuid.allow(null).optional(), outletId: uuid.allow(null).optional(), price: Joi.string().pattern(/^\d+(\.\d{1,2})?$/).required(), compareAtPrice: Joi.string().pattern(/^\d+(\.\d{1,2})?$/).allow(null).optional(), currency: Joi.string().trim().uppercase().length(3).required(), effectiveFrom: Joi.date().iso().allow(null).optional(), effectiveTo: Joi.date().iso().allow(null).optional(), isDefault: Joi.boolean().default(true), status: status.default('DRAFT') }).unknown(false);
export const priceUpdateSchema = Joi.object({ variantId: uuid.allow(null).optional(), outletId: uuid.allow(null).optional(), price: Joi.string().pattern(/^\d+(\.\d{1,2})?$/).optional(), compareAtPrice: Joi.string().pattern(/^\d+(\.\d{1,2})?$/).allow(null).optional(), currency: Joi.string().trim().uppercase().length(3).optional(), effectiveFrom: Joi.date().iso().allow(null).optional(), effectiveTo: Joi.date().iso().allow(null).optional(), isDefault: Joi.boolean().optional(), status: status.optional() }).min(1).unknown(false);

export const taxCategoryParamsSchema = menuParamsSchema;
export const taxCategoryListSchema = Joi.object({ ...pagination, restaurantId: uuid.optional() }).unknown(false);
export const taxCategoryCreateSchema = Joi.object({ restaurantId: uuid.required(), name: Joi.string().trim().min(2).max(200).required(), code: Joi.string().trim().min(2).max(80).required(), description: Joi.string().trim().max(500).allow(null, '').optional(), rate: Joi.string().pattern(/^\d+(\.\d{1,4})?$/).required(), isInclusive: Joi.boolean().default(false), status: status.default('ACTIVE') }).unknown(false);
export const taxCategoryUpdateSchema = Joi.object({ name: Joi.string().trim().min(2).max(200).optional(), code: Joi.string().trim().min(2).max(80).optional(), description: Joi.string().trim().max(500).allow(null, '').optional(), rate: Joi.string().pattern(/^\d+(\.\d{1,4})?$/).optional(), isInclusive: Joi.boolean().optional(), status: status.optional() }).min(1).unknown(false);

export const modifierGroupParamsSchema = menuParamsSchema;
export const modifierGroupListSchema = Joi.object({ ...pagination, restaurantId: uuid.optional() }).unknown(false);
export const modifierGroupCreateSchema = Joi.object({ restaurantId: uuid.required(), name: Joi.string().trim().min(2).max(200).required(), code: Joi.string().trim().min(2).max(80).required(), description: Joi.string().trim().max(500).allow(null, '').optional(), selectionType: selectionType.required(), minSelections: Joi.number().integer().min(0).default(0), maxSelections: Joi.number().integer().min(1).default(1), isRequired: Joi.boolean().default(false), displayOrder: Joi.number().integer().min(0).default(0), status: status.default('ACTIVE') }).unknown(false);
export const modifierGroupUpdateSchema = Joi.object({ name: Joi.string().trim().min(2).max(200).optional(), code: Joi.string().trim().min(2).max(80).optional(), description: Joi.string().trim().max(500).allow(null, '').optional(), selectionType: selectionType.optional(), minSelections: Joi.number().integer().min(0).optional(), maxSelections: Joi.number().integer().min(1).optional(), isRequired: Joi.boolean().optional(), displayOrder: Joi.number().integer().min(0).optional(), status: status.optional() }).min(1).unknown(false);

export const modifierParamsSchema = menuParamsSchema;
export const modifierListSchema = Joi.object({ ...pagination, modifierGroupId: uuid.optional() }).unknown(false);
export const modifierCreateSchema = Joi.object({ modifierGroupId: uuid.required(), name: Joi.string().trim().min(2).max(200).required(), code: Joi.string().trim().min(2).max(80).required(), description: Joi.string().trim().max(500).allow(null, '').optional(), priceAdjustment: Joi.string().pattern(/^[-+]?\d+(\.\d{1,2})?$/).required(), displayOrder: Joi.number().integer().min(0).default(0), status: status.default('ACTIVE') }).unknown(false);
export const modifierUpdateSchema = Joi.object({ name: Joi.string().trim().min(2).max(200).optional(), code: Joi.string().trim().min(2).max(80).optional(), description: Joi.string().trim().max(500).allow(null, '').optional(), priceAdjustment: Joi.string().pattern(/^[-+]?\d+(\.\d{1,2})?$/).optional(), displayOrder: Joi.number().integer().min(0).optional(), status: status.optional() }).min(1).unknown(false);

export const itemModifierGroupAttachSchema = Joi.object({ menuItemId: uuid.optional(), modifierGroupId: uuid.required(), displayOrder: Joi.number().integer().min(0).default(0) }).unknown(false);
export const itemModifierGroupParamsSchema = Joi.object({ id: uuid.required(), modifierGroupId: uuid.required() }).unknown(false);
export const availabilityUpdateSchema = Joi.object({ menuItemId: uuid.optional(), outletId: uuid.allow(null).optional(), isAvailable: Joi.boolean().required(), reason: Joi.string().trim().max(500).allow(null, '').optional(), availableFrom: Joi.date().iso().allow(null).optional(), availableTo: Joi.date().iso().allow(null).optional() }).unknown(false);
export const availabilityBulkSchema = Joi.object({ outletIds: Joi.array().items(uuid).min(1).max(100).unique().required(), isAvailable: Joi.boolean().default(true), reason: Joi.string().trim().max(500).allow(null, '').optional(), availableFrom: Joi.date().iso().allow(null).optional(), availableTo: Joi.date().iso().allow(null).optional() }).unknown(false);
export const availabilityParamsSchema = Joi.object({ id: uuid.required(), outletId: uuid.required() }).unknown(false);
