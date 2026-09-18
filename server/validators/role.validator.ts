import Joi from 'joi';

export const createRoleSchema = Joi.object({
  role_name: Joi.string().min(2).max(50).required(),
  description: Joi.string().max(255).optional(),
  permission_ids: Joi.array().items(Joi.number().integer().min(1)).unique().optional(),
});

export const updateRoleSchema = Joi.object({
  role_name: Joi.string().min(2).max(50).optional(),
  description: Joi.string().max(255).optional(),
  permission_ids: Joi.array().items(Joi.number().integer().min(1)).unique().optional(),
}).min(1);

export const replaceUserRolesSchema = Joi.object({
  role_ids: Joi.array().items(Joi.number().integer().min(1)).min(1).required(),
});
