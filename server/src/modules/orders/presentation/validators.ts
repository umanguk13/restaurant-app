import { Joi } from '../../../shared/validation/validation';

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });
const orderType = Joi.string().valid('DINE_IN', 'TAKEAWAY', 'DELIVERY', 'PICKUP', 'ONLINE', 'QR_ORDER');
const orderSource = Joi.string().valid('POS', 'ONLINE', 'QR', 'API', 'IMPORT', 'ADMIN');
const orderStatus = Joi.string().valid('DRAFT', 'PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED', 'VOIDED');
const discountType = Joi.string().valid('PERCENTAGE', 'FIXED');
const paymentMethod = Joi.string().valid('CASH', 'CARD', 'UPI', 'ONLINE', 'GIFT_CARD', 'WALLET', 'OTHER');
const paymentStatus = Joi.string().valid('PENDING', 'PAID', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED');

const money = Joi.string().pattern(/^[-+]?\d+(?:\.\d{1,2})?$/);
const rate = Joi.string().pattern(/^\d+(?:\.\d{1,4})?$/);
const notes = Joi.string().trim().max(1000).allow(null, '');
const itemNotes = Joi.string().trim().max(500).allow(null, '');

const modifierSchema = Joi.object({
  modifierId: uuid.required(),
  quantity: Joi.number().integer().min(1).optional(),
}).unknown(false);

const itemSchema = Joi.object({
  menuItemId: uuid.required(),
  variantId: uuid.allow(null).optional(),
  quantity: Joi.number().integer().min(1).required(),
  notes: itemNotes.optional(),
  displayOrder: Joi.number().integer().min(0).optional(),
  modifiers: Joi.array().items(modifierSchema).default([]),
}).unknown(false);

const discountSchema = Joi.object({
  name: Joi.string().trim().min(2).max(200).required(),
  code: Joi.string().trim().max(80).allow(null, '').optional(),
  type: discountType.required(),
  value: money.required(),
  reason: Joi.string().trim().max(500).allow(null, '').optional(),
}).unknown(false);

const paymentSchema = Joi.object({
  paymentMethod: paymentMethod.required(),
  amount: money.required(),
  status: paymentStatus.optional(),
  reference: Joi.string().trim().max(120).allow(null, '').optional(),
  paidAt: Joi.date().iso().allow(null).optional(),
}).unknown(false);

export const orderParamsSchema = Joi.object({ id: uuid.required() }).unknown(false);
export const orderListSchema = Joi.object({
  page: Joi.number().integer().min(1).optional(),
  pageSize: Joi.number().integer().min(1).max(100).optional(),
  sortBy: Joi.string().valid('createdAt', 'updatedAt', 'orderNumber', 'status', 'orderType', 'source').optional(),
  sortOrder: Joi.string().valid('asc', 'desc').optional(),
  restaurantId: uuid.optional(),
  outletId: uuid.optional(),
  status: orderStatus.optional(),
  orderType: orderType.optional(),
  source: orderSource.optional(),
  customerId: uuid.optional(),
  fromDate: Joi.date().iso().optional(),
  toDate: Joi.date().iso().optional(),
  orderNumber: Joi.string().trim().max(80).optional(),
  search: Joi.string().trim().max(80).optional(),
}).unknown(false);

export const orderCreateSchema = Joi.object({
  organizationId: uuid.required(),
  workspaceId: uuid.required(),
  restaurantId: uuid.required(),
  outletId: uuid.allow(null).optional(),
  orderType: orderType.required(),
  source: orderSource.required(),
  currency: Joi.string().trim().uppercase().length(3).optional(),
  customerId: uuid.allow(null).optional(),
  tableId: uuid.allow(null).optional(),
  orderingSessionId: uuid.allow(null).optional(),
  operatorStaffId: uuid.allow(null).optional(),
  notes: notes.optional(),
  items: Joi.array().items(itemSchema).min(1).required(),
  discounts: Joi.array().items(discountSchema).default([]),
  payments: Joi.array().items(paymentSchema).default([]),
}).unknown(false);

export const orderUpdateSchema = Joi.object({
  orderType: orderType.optional(),
  source: orderSource.optional(),
  currency: Joi.string().trim().uppercase().length(3).optional(),
  customerId: uuid.allow(null).optional(),
  tableId: uuid.allow(null).optional(),
  orderingSessionId: uuid.allow(null).optional(),
  notes: notes.optional(),
  items: Joi.array().items(itemSchema).min(1).optional(),
  discounts: Joi.array().items(discountSchema).default([]),
  payments: Joi.array().items(paymentSchema).default([]),
}).min(1).unknown(false);

export const orderTransitionSchema = Joi.object({
  toStatus: orderStatus.invalid('DRAFT').required(),
  reason: Joi.string().trim().max(500).allow(null, '').optional(),
  metadata: Joi.object().unknown(true).allow(null).optional(),
}).unknown(false);
