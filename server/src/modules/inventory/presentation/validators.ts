import { Joi } from '../../../shared/validation/validation';

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });
const status = Joi.string().valid('ACTIVE', 'INACTIVE');
const unitType = Joi.string().valid('WEIGHT', 'VOLUME', 'COUNT', 'LENGTH', 'OTHER');
const itemType = Joi.string().valid('RAW_MATERIAL', 'PACKAGING', 'CONSUMABLE', 'OTHER');
const decimal = Joi.alternatives().try(Joi.string().pattern(/^[-+]?\d+(\.\d+)?$/), Joi.number());
const reorderDecimal = Joi.string().pattern(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,6})?$/);
const pagination = { page: Joi.number().integer().min(1).optional(), pageSize: Joi.number().integer().min(1).max(100).optional(), sortBy: Joi.string().optional(), sortOrder: Joi.string().valid('asc', 'desc').optional(), search: Joi.string().optional() };

export const inventoryCategoryParamsSchema = Joi.object({ id: uuid.required() }).unknown(false);
export const inventoryCategoryListSchema = Joi.object({ ...pagination, restaurantId: uuid.optional(), status: status.optional() }).unknown(false);
export const inventoryCategoryCreateSchema = Joi.object({ restaurantId: uuid.required(), code: Joi.string().trim().min(1).max(80).required(), name: Joi.string().trim().min(1).max(200).required(), description: Joi.string().trim().max(500).allow(null, '').optional(), status: status.optional() }).unknown(false);
export const inventoryCategoryUpdateSchema = Joi.object({ code: Joi.string().trim().min(1).max(80).optional(), name: Joi.string().trim().min(1).max(200).optional(), description: Joi.string().trim().max(500).allow(null, '').optional(), status: status.optional() }).min(1).unknown(false);

export const inventoryUnitParamsSchema = Joi.object({ id: uuid.required() }).unknown(false);
export const inventoryUnitListSchema = Joi.object({ ...pagination, restaurantId: uuid.optional(), status: status.optional() }).unknown(false);
export const inventoryUnitCreateSchema = Joi.object({ restaurantId: uuid.required(), code: Joi.string().trim().min(1).max(80).required(), name: Joi.string().trim().min(1).max(200).required(), symbol: Joi.string().trim().max(20).allow(null, '').optional(), unitType: unitType.required(), baseUnitCode: Joi.string().trim().max(80).allow(null, '').optional(), conversionFactor: decimal.required(), precision: Joi.number().integer().min(0).required(), status: status.optional() }).unknown(false);
export const inventoryUnitUpdateSchema = Joi.object({ code: Joi.string().trim().min(1).max(80).optional(), name: Joi.string().trim().min(1).max(200).optional(), symbol: Joi.string().trim().max(20).allow(null, '').optional(), unitType: unitType.optional(), baseUnitCode: Joi.string().trim().max(80).allow(null, '').optional(), conversionFactor: decimal.optional(), precision: Joi.number().integer().min(0).optional(), status: status.optional() }).min(1).unknown(false);

export const inventoryItemParamsSchema = Joi.object({ id: uuid.required() }).unknown(false);
export const inventoryItemListSchema = Joi.object({ ...pagination, restaurantId: uuid.optional(), outletId: uuid.optional(), categoryId: uuid.optional(), status: status.optional(), itemType: itemType.optional(), lowStock: Joi.boolean().optional(), belowReorderLevel: Joi.boolean().optional(), zeroStock: Joi.boolean().optional() }).unknown(false);
export const inventoryItemCreateSchema = Joi.object({ restaurantId: uuid.required(), outletId: uuid.allow(null).optional(), categoryId: uuid.required(), unitId: uuid.required(), sku: Joi.string().trim().min(1).max(120).required(), name: Joi.string().trim().min(1).max(200).required(), description: Joi.string().trim().max(500).allow(null, '').optional(), itemType: itemType.required(), status: status.optional(), minimumStockLevel: decimal.required(), reorderLevel: decimal.required(), reorderQuantity: decimal.required(), maximumStockLevel: decimal.allow(null).optional(), trackBatch: Joi.boolean().optional(), trackExpiry: Joi.boolean().optional(), isPerishable: Joi.boolean().optional(), defaultCost: decimal.required(), barcode: Joi.string().trim().max(120).allow(null, '').optional() }).unknown(false);
export const inventoryItemUpdateSchema = Joi.object({ outletId: uuid.allow(null).optional(), categoryId: uuid.optional(), unitId: uuid.optional(), sku: Joi.string().trim().min(1).max(120).optional(), name: Joi.string().trim().min(1).max(200).optional(), description: Joi.string().trim().max(500).allow(null, '').optional(), itemType: itemType.optional(), status: status.optional(), minimumStockLevel: decimal.optional(), reorderLevel: decimal.optional(), reorderQuantity: decimal.optional(), maximumStockLevel: decimal.allow(null).optional(), trackBatch: Joi.boolean().optional(), trackExpiry: Joi.boolean().optional(), isPerishable: Joi.boolean().optional(), defaultCost: decimal.optional(), barcode: Joi.string().trim().max(120).allow(null, '').optional() }).min(1).unknown(false);

export const stockListSchema = Joi.object({ ...pagination, restaurantId: uuid.optional(), outletId: uuid.optional(), inventoryItemId: uuid.optional(), categoryId: uuid.optional(), lowStock: Joi.boolean().optional(), belowReorderLevel: Joi.boolean().optional(), zeroStock: Joi.boolean().optional() }).unknown(false);
export const movementListSchema = Joi.object({ ...pagination, restaurantId: uuid.optional(), outletId: uuid.optional(), inventoryItemId: uuid.optional(), movementType: Joi.string().valid('OPENING_BALANCE', 'PURCHASE_RECEIPT', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'TRANSFER_OUT', 'TRANSFER_IN', 'SALE_CONSUMPTION', 'SALE_CONSUMPTION_REVERSAL', 'WASTE', 'DAMAGE', 'RETURN_IN', 'RETURN_OUT', 'RESERVATION', 'RELEASE', 'CORRECTION').optional(), referenceType: Joi.string().optional(), referenceId: Joi.string().optional(), fromDate: Joi.string().isoDate().optional(), toDate: Joi.string().isoDate().optional(), batchNumber: Joi.string().optional(), lotNumber: Joi.string().optional(), actorUserId: uuid.optional() }).unknown(false);

export const openingStockSchema = Joi.object({ inventoryItemId: uuid.required(), outletId: uuid.required(), quantity: decimal.required(), unitCost: decimal.allow(null).optional(), batchNumber: Joi.string().max(120).allow(null, '').optional(), lotNumber: Joi.string().max(120).allow(null, '').optional(), expiryDate: Joi.string().isoDate().allow(null, '').optional(), reason: Joi.string().max(500).allow(null, '').optional(), notes: Joi.string().max(1000).allow(null, '').optional() }).unknown(false);
export const stockAdjustmentSchema = Joi.object({ inventoryItemId: uuid.required(), outletId: uuid.required(), quantity: decimal.required(), direction: Joi.string().valid('IN', 'OUT').required(), reason: Joi.string().min(1).max(500).required(), notes: Joi.string().max(1000).allow(null, '').optional(), batchNumber: Joi.string().max(120).allow(null, '').optional(), lotNumber: Joi.string().max(120).allow(null, '').optional(), expiryDate: Joi.string().isoDate().allow(null, '').optional(), unitCost: decimal.allow(null).optional() }).unknown(false);
export const stockTransferSchema = Joi.object({ inventoryItemId: uuid.required(), fromOutletId: uuid.required(), toOutletId: uuid.required(), quantity: decimal.required(), reason: Joi.string().max(500).allow(null, '').optional(), notes: Joi.string().max(1000).allow(null, '').optional(), batchNumber: Joi.string().max(120).allow(null, '').optional(), lotNumber: Joi.string().max(120).allow(null, '').optional(), expiryDate: Joi.string().isoDate().allow(null, '').optional() }).unknown(false);
export const stockReserveSchema = Joi.object({ inventoryItemId: uuid.required(), outletId: uuid.required(), quantity: decimal.required(), referenceType: Joi.string().trim().min(1).max(80).required(), referenceId: Joi.string().trim().min(1).max(120).required() }).unknown(false);
export const stockReleaseSchema = stockReserveSchema;
export const stockConsumeSchema = Joi.object({ inventoryItemId: uuid.required(), outletId: uuid.required(), quantity: decimal.required(), referenceType: Joi.string().valid('MANUAL').optional(), referenceId: Joi.string().trim().min(1).max(120).optional(), reason: Joi.string().max(500).allow(null, '').optional() }).unknown(false);
export const reorderConfigurationListSchema = Joi.object({
  page: Joi.number().integer().min(1).optional(),
  pageSize: Joi.number().integer().min(1).max(100).optional(),
  inventoryItemId: uuid.optional(),
  categoryId: uuid.optional(),
  search: Joi.string().trim().max(120).optional(),
}).unknown(false);
export const stockAlertListSchema = Joi.object({
  page: Joi.number().integer().min(1).optional(),
  pageSize: Joi.number().integer().min(1).max(100).optional(),
  inventoryItemId: uuid.optional(),
  categoryId: uuid.optional(),
  search: Joi.string().trim().max(120).optional(),
  status: Joi.string().valid('LOW', 'NORMAL', 'ALL').optional(),
}).unknown(false);
export const reorderConfigurationUpsertSchema = Joi.object({
  inventoryItemId: uuid.required(),
  reorderPoint: reorderDecimal.required(),
  reorderQuantity: reorderDecimal.required(),
  maximumStockLevel: reorderDecimal.allow(null).optional(),
  enabled: Joi.boolean().required(),
}).unknown(false);