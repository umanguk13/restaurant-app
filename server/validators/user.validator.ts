import Joi from 'joi';

export const createUserSchema = Joi.object({
  company_id: Joi.number().integer().optional(),
  username: Joi.string().min(3).max(50).required(),
  password: Joi.string().min(6).max(100).required(),
  full_name: Joi.string().min(2).max(100).required(),
  email: Joi.string().email().required(),
  role_name: Joi.string().valid('SUPER_ADMIN', 'ADMIN', 'ACCOUNTS', 'MANAGER', 'AGENT').optional(),
  role_id: Joi.number().integer().optional(),
});

export const updateUserSchema = Joi.object({
  company_id: Joi.number().integer().optional(),
  username: Joi.string().min(3).max(50).optional(),
  full_name: Joi.string().min(2).max(100).optional(),
  email: Joi.string().email().optional(),
  role_name: Joi.string().valid('SUPER_ADMIN', 'ADMIN', 'ACCOUNTS', 'MANAGER', 'AGENT').optional(),
  role_id: Joi.number().integer().optional(),
});
