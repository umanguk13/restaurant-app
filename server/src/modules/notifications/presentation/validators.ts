import Joi from 'joi';

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });
const types = ['LOW_STOCK', 'OUT_OF_STOCK', 'ORDER_DELAYED', 'ORDER_CANCELLED', 'KOT_DELAYED', 'PAYMENT_FAILED', 'PAYMENT_REFUND', 'PURCHASE_ORDER_PENDING', 'PURCHASE_ORDER_APPROVED', 'PURCHASE_ORDER_REJECTED', 'GOODS_RECEIPT_POSTED', 'CUSTOMER_FEEDBACK', 'LOYALTY_EVENT', 'SYSTEM_ALERT', 'SECURITY_ALERT'];
const categories = ['ORDER', 'KITCHEN', 'INVENTORY', 'PROCUREMENT', 'PAYMENT', 'CUSTOMER', 'LOYALTY', 'SYSTEM', 'SECURITY'];
const severity = ['INFO', 'WARNING', 'CRITICAL'];
const status = ['UNREAD', 'READ', 'DISMISSED'];
const metadata = Joi.object().unknown(true).max(64);

export const notificationListSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(50),
  status: Joi.string().valid(...status).optional(),
  severity: Joi.string().valid(...severity).optional(),
  category: Joi.string().valid(...categories).optional(),
  type: Joi.string().valid(...types).optional(),
  unreadOnly: Joi.boolean().truthy('true').falsy('false').optional(),
  outletId: uuid.optional(),
  from: Joi.date().iso().optional(),
  to: Joi.date().iso().optional(),
}).unknown(false);

export const notificationIdSchema = Joi.object({ id: uuid.required() }).unknown(false);
export const createNotificationSchema = Joi.object({
  outletId: uuid.allow(null).optional(),
  recipientUserId: uuid.allow(null).optional(),
  type: Joi.string().valid(...types).required(),
  category: Joi.string().valid(...categories).required(),
  severity: Joi.string().valid(...severity).optional(),
  title: Joi.string().trim().min(1).max(200).required(),
  message: Joi.string().trim().min(1).max(2000).required(),
  expiresAt: Joi.date().iso().allow(null).optional(),
  actionUrl: Joi.string().max(500).allow(null, '').optional(),
  metadata: metadata.allow(null).optional(),
}).unknown(false);
export const createBulkNotificationSchema = Joi.object({
  outletId: uuid.allow(null).optional(),
  userIds: Joi.array().items(uuid).min(1).max(500).unique().required(),
  type: Joi.string().valid(...types).required(),
  category: Joi.string().valid(...categories).required(),
  severity: Joi.string().valid(...severity).optional(),
  title: Joi.string().trim().min(1).max(200).required(),
  message: Joi.string().trim().min(1).max(2000).required(),
  expiresAt: Joi.date().iso().allow(null).optional(),
  actionUrl: Joi.string().max(500).allow(null, '').optional(),
  metadata: metadata.allow(null).optional(),
}).unknown(false);
export const outletFilterSchema = Joi.object({ outletId: uuid.optional() }).unknown(false);
