import { Joi } from '../../../shared/validation/validation';

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });
const kitchenStatus = Joi.string().valid('ACTIVE', 'INACTIVE');
const stationStatus = Joi.string().valid('ACTIVE', 'INACTIVE');
const stationType = Joi.string().valid('HOT', 'COLD', 'GRILL', 'FRY', 'BAR', 'BAKERY', 'DESSERT', 'PACKING', 'GENERAL');
const kotStatus = Joi.string().valid('DRAFT', 'QUEUED', 'IN_PROGRESS', 'READY', 'COMPLETED', 'CANCELLED', 'VOIDED');
const kotItemStatus = Joi.string().valid('QUEUED', 'IN_PROGRESS', 'READY', 'COMPLETED', 'CANCELLED', 'VOIDED');
const kotPriority = Joi.string().valid('NORMAL', 'HIGH', 'URGENT');
const orderType = Joi.string().valid('DINE_IN', 'TAKEAWAY', 'DELIVERY', 'PICKUP', 'ONLINE', 'QR_ORDER');
const orderSource = Joi.string().valid('POS', 'ONLINE', 'QR', 'API', 'IMPORT', 'ADMIN');

const pagination = {
  page: Joi.number().integer().min(1).optional(),
  pageSize: Joi.number().integer().min(1).max(100).optional(),
  sortBy: Joi.string().optional(),
  sortOrder: Joi.string().valid('asc', 'desc').optional(),
};

const kotItemSchema = Joi.object({
  orderItemId: uuid.required(),
  stationId: uuid.required(),
  specialInstructions: Joi.string().trim().max(500).allow(null, '').optional(),
  priority: kotPriority.optional(),
}).unknown(false);

export const kitchenParamsSchema = Joi.object({ id: uuid.required() }).unknown(false);
export const kitchenListSchema = Joi.object({ ...pagination, restaurantId: uuid.optional(), outletId: uuid.optional(), status: kitchenStatus.optional(), search: Joi.string().trim().max(80).optional() }).unknown(false);
export const kitchenCreateSchema = Joi.object({ outletId: uuid.required(), code: Joi.string().trim().min(1).max(80).required(), name: Joi.string().trim().min(1).max(200).required(), description: Joi.string().trim().max(500).allow(null, '').optional(), status: kitchenStatus.optional(), isDefault: Joi.boolean().optional() }).unknown(false);
export const kitchenUpdateSchema = Joi.object({ code: Joi.string().trim().min(1).max(80).optional(), name: Joi.string().trim().min(1).max(200).optional(), description: Joi.string().trim().max(500).allow(null, '').optional(), status: kitchenStatus.optional(), isDefault: Joi.boolean().optional() }).min(1).unknown(false);

export const kitchenStationParamsSchema = Joi.object({ id: uuid.required(), kitchenId: uuid.optional() }).unknown(false);
export const kitchenStationListSchema = Joi.object({ ...pagination, restaurantId: uuid.optional(), outletId: uuid.optional(), kitchenId: uuid.optional(), status: stationStatus.optional(), stationType: stationType.optional(), search: Joi.string().trim().max(80).optional() }).unknown(false);
export const kitchenStationCreateSchema = Joi.object({ code: Joi.string().trim().min(1).max(80).required(), name: Joi.string().trim().min(1).max(200).required(), description: Joi.string().trim().max(500).allow(null, '').optional(), stationType: stationType.required(), status: stationStatus.optional(), displayOrder: Joi.number().integer().min(0).optional() }).unknown(false);
export const kitchenStationUpdateSchema = Joi.object({ code: Joi.string().trim().min(1).max(80).optional(), name: Joi.string().trim().min(1).max(200).optional(), description: Joi.string().trim().max(500).allow(null, '').optional(), stationType: stationType.optional(), status: stationStatus.optional(), displayOrder: Joi.number().integer().min(0).optional() }).min(1).unknown(false);

export const kotParamsSchema = Joi.object({ id: uuid.required() }).unknown(false);
export const kotListSchema = Joi.object({ ...pagination, restaurantId: uuid.optional(), outletId: uuid.optional(), kitchenId: uuid.optional(), stationId: uuid.optional(), orderId: uuid.optional(), status: kotStatus.optional(), priority: kotPriority.optional(), orderType: orderType.optional(), source: orderSource.optional(), fromDate: Joi.date().iso().optional(), toDate: Joi.date().iso().optional(), kotNumber: Joi.string().trim().max(80).optional() }).unknown(false);
export const kotCreateSchema = Joi.object({ orderId: uuid.required(), kitchenId: uuid.required(), items: Joi.array().items(kotItemSchema).min(1).required(), priority: kotPriority.optional(), tableReference: Joi.string().trim().max(120).allow(null, '').optional(), customerName: Joi.string().trim().max(200).allow(null, '').optional(), notes: Joi.string().trim().max(1000).allow(null, '').optional() }).unknown(false);
export const kotUpdateSchema = Joi.object({ priority: kotPriority.optional(), tableReference: Joi.string().trim().max(120).allow(null, '').optional(), customerName: Joi.string().trim().max(200).allow(null, '').optional(), notes: Joi.string().trim().max(1000).allow(null, '').optional() }).min(1).unknown(false);
export const kotTransitionSchema = Joi.object({ toStatus: kotStatus.invalid('DRAFT').required(), reason: Joi.string().trim().max(500).allow(null, '').optional() }).unknown(false);
export const kotVoidSchema = Joi.object({ reason: Joi.string().trim().min(1).max(500).required() }).unknown(false);
export const kotItemParamsSchema = Joi.object({ id: uuid.required(), kotId: uuid.optional() }).unknown(false);
export const kotItemTransitionSchema = Joi.object({ toStatus: kotItemStatus.required(), reason: Joi.string().trim().max(500).allow(null, '').optional() }).unknown(false);
