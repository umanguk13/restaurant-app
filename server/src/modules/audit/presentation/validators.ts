import { Joi } from '../../../shared/validation/validation';

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });
const status = Joi.string().valid('SUCCESS', 'FAILURE', 'DENIED');
const scopeType = Joi.string().valid('ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET');
const domain = Joi.string().valid('AUTH', 'ACCESS', 'TENANCY', 'AUTHORIZATION', 'SYSTEM', 'MENU', 'ORDER', 'KITCHEN', 'INVENTORY', 'PROCUREMENT', 'PAYMENT', 'REFUND', 'CUSTOMER', 'REPORT', 'ONLINE_ORDERING', 'SETTINGS');
const action = Joi.string().valid('CREATE', 'UPDATE', 'DELETE', 'READ', 'LOGIN', 'LOGOUT', 'LOGIN_FAILED', 'PASSWORD_CHANGED', 'TOKEN_REFRESHED', 'ROLE_ASSIGNED', 'ROLE_REMOVED', 'PERMISSION_GRANTED', 'PERMISSION_REVOKED', 'AUTHORIZATION_DENIED', 'EXPORT', 'IMPORT', 'CONFIG_CHANGED', 'ORDER_STATUS_CHANGED', 'ORDER_VOIDED', 'INVENTORY_CATEGORY_CREATED', 'INVENTORY_CATEGORY_UPDATED', 'INVENTORY_UNIT_CREATED', 'INVENTORY_UNIT_UPDATED', 'INVENTORY_ITEM_CREATED', 'INVENTORY_ITEM_UPDATED', 'STOCK_OPENING_CREATED', 'STOCK_ADJUSTED', 'STOCK_TRANSFERRED', 'STOCK_RESERVED', 'STOCK_RELEASED', 'STOCK_CONSUMED', 'SUPPLIER_CREATED', 'SUPPLIER_UPDATED', 'PURCHASE_ORDER_CREATED', 'PURCHASE_ORDER_UPDATED', 'PURCHASE_ORDER_SUBMITTED', 'PURCHASE_ORDER_APPROVED', 'PURCHASE_ORDER_REJECTED', 'PURCHASE_ORDER_CANCELLED', 'GOODS_RECEIPT_CREATED', 'GOODS_RECEIPT_POSTED', 'GOODS_RECEIPT_CANCELLED', 'PAYMENT_CREATED', 'PAYMENT_UPDATED', 'PAYMENT_AUTHORIZED', 'PAYMENT_CAPTURED', 'PAYMENT_FAILED', 'PAYMENT_CANCELLED', 'REFUND_CREATED', 'REFUND_PROCESSED', 'REFUND_CANCELLED');

const pagination = {
  page: Joi.number().integer().min(1).optional(),
  pageSize: Joi.number().integer().min(1).max(100).optional(),
  sortBy: Joi.string().valid('createdAt').optional(),
  sortOrder: Joi.string().valid('asc', 'desc').optional(),
};

export const auditListSchema = Joi.object({
  ...pagination,
  organizationId: uuid.optional(),
  workspaceId: uuid.optional(),
  restaurantId: uuid.optional(),
  outletId: uuid.optional(),
  actorUserId: uuid.optional(),
  domain: domain.optional(),
  action: action.optional(),
  status: status.optional(),
  resourceType: Joi.string().trim().max(120).optional(),
  resourceId: uuid.optional(),
  requestId: Joi.string().trim().max(120).optional(),
  fromDate: Joi.date().iso().optional(),
  toDate: Joi.date().iso().optional(),
}).unknown(false);

export const auditParamsSchema = Joi.object({
  id: uuid.required(),
}).unknown(false);
