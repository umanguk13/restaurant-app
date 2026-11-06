import Joi from 'joi';

export const createPortalSchema = Joi.object({
  company_id: Joi.number().integer().min(1).optional(),
  companyId: Joi.number().integer().min(1).optional(),
  portal_name: Joi.string().min(2).max(150).optional(),
  name: Joi.string().min(2).max(150).optional(),
  portal_slug: Joi.string().min(2).max(150).optional(),
  slug: Joi.string().min(2).max(150).optional(),
  status: Joi.string().valid('ACTIVE', 'INACTIVE').optional(),
})
  .or('portal_name', 'name')
  .or('portal_slug', 'slug');

export const updatePortalSchema = Joi.object({
  portal_name: Joi.string().min(2).max(150).optional(),
  name: Joi.string().min(2).max(150).optional(),
  portal_slug: Joi.string().min(2).max(150).optional(),
  slug: Joi.string().min(2).max(150).optional(),
  status: Joi.string().valid('ACTIVE', 'INACTIVE').optional(),
}).min(1);

export const assignPortalUserSchema = Joi.object({
  user_id: Joi.number().integer().min(1).optional(),
  userId: Joi.number().integer().min(1).optional(),
}).or('user_id', 'userId');

export const updatePortalSettingsSchema = Joi.object().min(1).unknown(true).required();
