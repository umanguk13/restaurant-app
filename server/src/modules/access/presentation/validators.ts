import { Joi } from '../../../shared/validation/validation';

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });
const status = Joi.string().valid('ACTIVE', 'INVITED', 'SUSPENDED', 'INACTIVE');
const roleStatus = Joi.string().valid('ACTIVE', 'INACTIVE');
const permissionStatus = Joi.string().valid('ACTIVE', 'INACTIVE');
const scopeType = Joi.string().valid('ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET');
const permissionDomain = Joi.string().valid('audit', 'organizations', 'workspaces', 'restaurants', 'outlets', 'settings', 'menu', 'menu-categories', 'menu-items', 'modifier-groups', 'modifiers', 'tax-categories', 'menu-item-prices', 'menu-item-availability', 'orders', 'kitchen', 'kitchen-stations', 'kot', 'kot-items', 'inventory', 'inventory-stock', 'inventory-movements', 'inventory-reorder', 'procurement-suppliers', 'procurement-purchase-orders', 'procurement-goods-receipts', 'payments', 'refunds', 'users', 'roles', 'permissions', 'stored-value-gift-cards', 'stored-value-wallets', 'stored-value-analytics');
const permissionAction = Joi.string().valid('READ', 'CREATE', 'UPDATE', 'DELETE', 'ASSIGN', 'REMOVE', 'MANAGE', 'EXECUTE', 'PLACE', 'CONFIRM', 'CANCEL', 'STATUS', 'TRANSITION', 'REPRINT', 'VOID', 'OPENING', 'ADJUST', 'TRANSFER', 'RESERVE', 'RELEASE', 'CONSUME', 'SUBMIT', 'APPROVE', 'REJECT', 'POST', 'CAPTURE', 'PROCESS', 'ACTIVATE', 'REDEEM', 'REFUND', 'CREDIT', 'DEBIT', 'EXPORT');
const scopeQuery = Joi.string().valid('ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET');

const pagination = {
  page: Joi.number().integer().min(1).optional(),
  pageSize: Joi.number().integer().min(1).max(100).optional(),
  sortBy: Joi.string().optional(),
  sortOrder: Joi.string().valid('asc', 'desc').optional(),
  status: Joi.string().optional(),
};

export const userCreateSchema = Joi.object({
  organizationId: uuid.required(),
  email: Joi.string().email().required(),
  firstName: Joi.string().trim().min(1).max(120).required(),
  lastName: Joi.string().trim().min(1).max(120).required(),
  displayName: Joi.string().trim().max(250).allow(null, '').optional(),
  phone: Joi.string().trim().max(30).allow(null, '').optional(),
  password: Joi.string().min(12).max(200).optional(),
  status: status.optional(),
}).unknown(false);

export const userUpdateSchema = Joi.object({
  email: Joi.string().email().optional(),
  firstName: Joi.string().trim().min(1).max(120).optional(),
  lastName: Joi.string().trim().min(1).max(120).optional(),
  displayName: Joi.string().trim().max(250).allow(null, '').optional(),
  phone: Joi.string().trim().max(30).allow(null, '').optional(),
  status: status.optional(),
}).min(1).unknown(false);

export const userListSchema = Joi.object({
  ...pagination,
  organizationId: uuid.optional(),
  restaurantId: uuid.optional(),
  email: Joi.string().email().optional(),
  search: Joi.string().trim().max(120).optional(),
  status: status.optional(),
  sortBy: Joi.string().valid('createdAt', 'updatedAt', 'email', 'firstName', 'lastName', 'status').optional(),
}).unknown(false);

export const userParamsSchema = Joi.object({ id: uuid.required() }).unknown(false);

export const roleCreateSchema = Joi.object({
  organizationId: uuid.required(),
  name: Joi.string().trim().min(2).max(200).required(),
  code: Joi.string().trim().min(2).max(80).required(),
  description: Joi.string().trim().max(500).allow(null, '').optional(),
  status: roleStatus.default('ACTIVE'),
}).unknown(false);

export const roleUpdateSchema = Joi.object({
  name: Joi.string().trim().min(2).max(200).optional(),
  code: Joi.string().trim().min(2).max(80).optional(),
  description: Joi.string().trim().max(500).allow(null, '').optional(),
  status: roleStatus.optional(),
}).min(1).unknown(false);

export const roleListSchema = Joi.object({
  ...pagination,
  organizationId: uuid.optional(),
  search: Joi.string().trim().max(120).optional(),
  status: roleStatus.optional(),
  sortBy: Joi.string().valid('createdAt', 'updatedAt', 'name', 'code', 'status').optional(),
}).unknown(false);

export const roleParamsSchema = userParamsSchema;

export const permissionListSchema = Joi.object({
  ...pagination,
  domain: permissionDomain.optional(),
  action: permissionAction.optional(),
  scope: scopeQuery.optional(),
  status: permissionStatus.optional(),
  sortBy: Joi.string().valid('createdAt', 'updatedAt', 'code', 'domain', 'action', 'scope', 'status').optional(),
}).unknown(false);

export const permissionParamsSchema = userParamsSchema;

export const rolePermissionCreateSchema = Joi.object({
  permissionId: uuid.required(),
}).unknown(false);

export const rolePermissionParamsSchema = Joi.object({
  id: uuid.required(),
  permissionId: uuid.required(),
}).unknown(false);

export const userRoleCreateSchema = Joi.object({
  roleId: uuid.required(),
  scopeType: scopeType.optional(),
  scopeId: uuid.optional(),
}).with('scopeType', 'scopeId').with('scopeId', 'scopeType').unknown(false);

export const userRoleParamsSchema = Joi.object({
  id: uuid.required(),
  roleId: uuid.required(),
}).unknown(false);

export const userRoleScopeQuerySchema = Joi.object({
  scopeType: scopeType.optional(),
  scopeId: uuid.optional(),
}).with('scopeType', 'scopeId').unknown(false);
