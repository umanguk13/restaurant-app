import { Joi } from '../../../shared/validation/validation';

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });

const channelType = Joi.string().valid('ONLINE', 'QR');
const channelStatus = Joi.string().valid('ACTIVE', 'INACTIVE');
const tableStatus = Joi.string().valid('ACTIVE', 'INACTIVE');
const sessionStatus = Joi.string().valid('ACTIVE', 'CLOSED', 'EXPIRED');

const jsonObject = Joi.object().unknown(true);

export const channelParamsSchema = Joi.object({ id: uuid.required() }).unknown(false);
export const tableParamsSchema = Joi.object({ id: uuid.required() }).unknown(false);
export const sessionParamsSchema = Joi.object({ id: uuid.required() }).unknown(false);
export const sessionTokenParamsSchema = Joi.object({ sessionToken: Joi.string().trim().min(6).max(120).required() }).unknown(false);

export const channelListSchema = Joi.object({
  page: Joi.number().integer().min(1).optional(),
  pageSize: Joi.number().integer().min(1).max(100).optional(),
  sortBy: Joi.string().valid('createdAt', 'updatedAt', 'code', 'name', 'channelType', 'status').optional(),
  sortOrder: Joi.string().valid('asc', 'desc').optional(),
  restaurantId: uuid.optional(),
  outletId: uuid.optional(),
  channelType: channelType.optional(),
  status: channelStatus.optional(),
}).unknown(false);

export const channelCreateSchema = Joi.object({
  restaurantId: uuid.required(),
  outletId: uuid.allow(null).optional(),
  channelType: channelType.required(),
  code: Joi.string().trim().max(80).required(),
  name: Joi.string().trim().max(200).required(),
  description: Joi.string().trim().max(500).allow(null, '').optional(),
  status: channelStatus.optional(),
  publicSlug: Joi.string().trim().max(120).optional(),
  configuration: jsonObject.allow(null).optional(),
}).unknown(false);

export const channelUpdateSchema = Joi.object({
  outletId: uuid.allow(null).optional(),
  channelType: channelType.optional(),
  code: Joi.string().trim().max(80).optional(),
  name: Joi.string().trim().max(200).optional(),
  description: Joi.string().trim().max(500).allow(null, '').optional(),
  status: channelStatus.optional(),
  publicSlug: Joi.string().trim().max(120).optional(),
  configuration: jsonObject.allow(null).optional(),
}).min(1).unknown(false);

export const tableListSchema = Joi.object({
  page: Joi.number().integer().min(1).optional(),
  pageSize: Joi.number().integer().min(1).max(100).optional(),
  sortBy: Joi.string().valid('createdAt', 'updatedAt', 'tableCode', 'displayName', 'status').optional(),
  sortOrder: Joi.string().valid('asc', 'desc').optional(),
  restaurantId: uuid.optional(),
  outletId: uuid.optional(),
  status: tableStatus.optional(),
}).unknown(false);

export const tableCreateSchema = Joi.object({
  restaurantId: uuid.required(),
  outletId: uuid.allow(null).optional(),
  tableCode: Joi.string().trim().max(80).required(),
  displayName: Joi.string().trim().max(200).required(),
  seatCapacity: Joi.number().integer().min(1).optional(),
  status: tableStatus.optional(),
  qrToken: Joi.string().trim().max(120).optional(),
  notes: Joi.string().trim().max(500).allow(null, '').optional(),
}).unknown(false);

export const tableUpdateSchema = Joi.object({
  outletId: uuid.allow(null).optional(),
  tableCode: Joi.string().trim().max(80).optional(),
  displayName: Joi.string().trim().max(200).optional(),
  seatCapacity: Joi.number().integer().min(1).optional(),
  status: tableStatus.optional(),
  qrToken: Joi.string().trim().max(120).optional(),
  notes: Joi.string().trim().max(500).allow(null, '').optional(),
}).min(1).unknown(false);

export const sessionListSchema = Joi.object({
  page: Joi.number().integer().min(1).optional(),
  pageSize: Joi.number().integer().min(1).max(100).optional(),
  sortBy: Joi.string().valid('createdAt', 'updatedAt', 'sessionToken', 'status', 'expiresAt').optional(),
  sortOrder: Joi.string().valid('asc', 'desc').optional(),
  restaurantId: uuid.optional(),
  outletId: uuid.optional(),
  status: sessionStatus.optional(),
}).unknown(false);

export const sessionCreateSchema = Joi.object({
  restaurantId: uuid.required(),
  outletId: uuid.allow(null).optional(),
  channelId: uuid.required(),
  tableId: uuid.allow(null).optional(),
  sessionToken: Joi.string().trim().max(120).optional(),
  status: sessionStatus.optional(),
  guestName: Joi.string().trim().max(200).allow(null, '').optional(),
  guestPhone: Joi.string().trim().max(30).allow(null, '').optional(),
  partySize: Joi.number().integer().min(1).optional(),
  expiresAt: Joi.date().iso().allow(null).optional(),
  metadata: jsonObject.allow(null).optional(),
}).unknown(false);

export const sessionUpdateSchema = Joi.object({
  outletId: uuid.allow(null).optional(),
  channelId: uuid.optional(),
  tableId: uuid.allow(null).optional(),
  status: sessionStatus.optional(),
  guestName: Joi.string().trim().max(200).allow(null, '').optional(),
  guestPhone: Joi.string().trim().max(30).allow(null, '').optional(),
  partySize: Joi.number().integer().min(1).optional(),
  expiresAt: Joi.date().iso().allow(null).optional(),
  closedAt: Joi.date().iso().allow(null).optional(),
  metadata: jsonObject.allow(null).optional(),
}).min(1).unknown(false);

export const publicOrderingContextParamsSchema = Joi.object({
  sessionToken: Joi.string().trim().min(6).max(120).required(),
}).unknown(false);

export const publicSessionCreateSchema = Joi.object({
  channelSlug: Joi.string().trim().min(2).max(120).required(),
  tableQrToken: Joi.string().trim().max(120).optional(),
  guestName: Joi.string().trim().max(200).allow(null, '').optional(),
  guestPhone: Joi.string().trim().max(30).allow(null, '').optional(),
  partySize: Joi.number().integer().min(1).optional(),
  metadata: jsonObject.allow(null).optional(),
}).unknown(false);

export const publicOrderCreateSchema = Joi.object({
  currency: Joi.string().trim().uppercase().length(3).optional(),
  customerId: uuid.allow(null).optional(),
  notes: Joi.string().trim().max(1000).allow(null, '').optional(),
  items: Joi.array().items(Joi.object({
    menuItemId: uuid.required(),
    quantity: Joi.number().integer().min(1).required(),
    notes: Joi.string().trim().max(500).allow(null, '').optional(),
    displayOrder: Joi.number().integer().min(0).optional(),
    modifiers: Joi.array().items(Joi.object({ modifierId: uuid.required(), quantity: Joi.number().integer().min(1).optional() }).unknown(false)).default([]),
  }).unknown(false)).min(1).required(),
  discounts: Joi.array().items(Joi.object({
    name: Joi.string().trim().min(2).max(200).required(),
    code: Joi.string().trim().max(80).allow(null, '').optional(),
    type: Joi.string().valid('PERCENTAGE', 'FIXED').required(),
    value: Joi.string().pattern(/^[-+]?\d+(?:\.\d{1,2})?$/).required(),
    reason: Joi.string().trim().max(500).allow(null, '').optional(),
  }).unknown(false)).default([]),
  payments: Joi.array().items(Joi.object({
    paymentMethod: Joi.string().valid('CASH', 'CARD', 'UPI', 'ONLINE', 'OTHER').required(),
    amount: Joi.string().pattern(/^[-+]?\d+(?:\.\d{1,2})?$/).required(),
    status: Joi.string().valid('PENDING', 'PAID', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED').optional(),
    reference: Joi.string().trim().max(120).allow(null, '').optional(),
    paidAt: Joi.date().iso().allow(null).optional(),
  }).unknown(false)).default([]),
}).unknown(false);
