import { Joi } from '../../../shared/validation/validation';

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });

const status = Joi.string().valid('ACTIVE', 'INACTIVE');

const pagination = {
  page: Joi.number().integer().min(1).optional(),
  pageSize: Joi.number().integer().min(1).max(100).optional(),
  sortBy: Joi.string().valid('createdAt', 'updatedAt', 'name', 'code', 'status').optional(),
  sortOrder: Joi.string().valid('asc', 'desc').optional(),
  status: status.optional(),
};

export const organizationCreateSchema = Joi.object({
  name: Joi.string().trim().min(2).max(200).required(),
  code: Joi.string().trim().min(2).max(80).required(),
  status: status.default('ACTIVE'),
}).unknown(false);

export const organizationUpdateSchema = Joi.object({
  name: Joi.string().trim().min(2).max(200).optional(),
  code: Joi.string().trim().min(2).max(80).optional(),
  status: status.optional(),
}).min(1).unknown(false);

export const organizationListSchema = Joi.object(pagination).unknown(false);

export const organizationParamsSchema = Joi.object({ id: uuid.required() }).unknown(false);

export const workspaceCreateSchema = Joi.object({
  organizationId: uuid.required(),
  name: Joi.string().trim().min(2).max(200).required(),
  code: Joi.string().trim().min(2).max(80).required(),
  status: status.default('ACTIVE'),
}).unknown(false);

export const workspaceUpdateSchema = Joi.object({
  name: Joi.string().trim().min(2).max(200).optional(),
  code: Joi.string().trim().min(2).max(80).optional(),
  status: status.optional(),
}).min(1).unknown(false);

export const workspaceListSchema = Joi.object({ ...pagination, organizationId: uuid.optional() }).unknown(false);
export const workspaceParamsSchema = organizationParamsSchema;

export const restaurantCreateSchema = Joi.object({
  workspaceId: uuid.required(),
  name: Joi.string().trim().min(2).max(200).required(),
  code: Joi.string().trim().min(2).max(80).required(),
  legalName: Joi.string().trim().max(250).allow(null, '').optional(),
  status: status.default('ACTIVE'),
  timezone: Joi.string().trim().min(2).max(80).required(),
  currency: Joi.string().trim().uppercase().length(3).required(),
  locale: Joi.string().trim().min(2).max(20).required(),
}).unknown(false);

export const restaurantUpdateSchema = Joi.object({
  name: Joi.string().trim().min(2).max(200).optional(),
  code: Joi.string().trim().min(2).max(80).optional(),
  legalName: Joi.string().trim().max(250).allow(null, '').optional(),
  status: status.optional(),
  timezone: Joi.string().trim().min(2).max(80).optional(),
  currency: Joi.string().trim().uppercase().length(3).optional(),
  locale: Joi.string().trim().min(2).max(20).optional(),
}).min(1).unknown(false);

export const restaurantListSchema = Joi.object({ ...pagination, organizationId: uuid.optional(), workspaceId: uuid.optional() }).unknown(false);
export const restaurantParamsSchema = organizationParamsSchema;

export const outletCreateSchema = Joi.object({
  restaurantId: uuid.required(),
  name: Joi.string().trim().min(2).max(200).required(),
  code: Joi.string().trim().min(2).max(80).required(),
  addressLine1: Joi.string().trim().min(2).max(250).required(),
  addressLine2: Joi.string().trim().max(250).allow(null, '').optional(),
  city: Joi.string().trim().min(2).max(120).required(),
  state: Joi.string().trim().max(120).allow(null, '').optional(),
  country: Joi.string().trim().min(2).max(120).required(),
  postalCode: Joi.string().trim().max(20).allow(null, '').optional(),
  phone: Joi.string().trim().max(30).allow(null, '').optional(),
  email: Joi.string().email().allow(null, '').optional(),
  status: status.default('ACTIVE'),
  timezone: Joi.string().trim().min(2).max(80).required(),
  currency: Joi.string().trim().uppercase().length(3).required(),
}).unknown(false);

export const outletUpdateSchema = Joi.object({
  name: Joi.string().trim().min(2).max(200).optional(),
  code: Joi.string().trim().min(2).max(80).optional(),
  addressLine1: Joi.string().trim().min(2).max(250).optional(),
  addressLine2: Joi.string().trim().max(250).allow(null, '').optional(),
  city: Joi.string().trim().min(2).max(120).optional(),
  state: Joi.string().trim().max(120).allow(null, '').optional(),
  country: Joi.string().trim().min(2).max(120).optional(),
  postalCode: Joi.string().trim().max(20).allow(null, '').optional(),
  phone: Joi.string().trim().max(30).allow(null, '').optional(),
  email: Joi.string().email().allow(null, '').optional(),
  status: status.optional(),
  timezone: Joi.string().trim().min(2).max(80).optional(),
  currency: Joi.string().trim().uppercase().length(3).optional(),
}).min(1).unknown(false);

export const outletListSchema = Joi.object({ ...pagination, organizationId: uuid.optional(), workspaceId: uuid.optional(), restaurantId: uuid.optional() }).unknown(false);
export const outletParamsSchema = organizationParamsSchema;
