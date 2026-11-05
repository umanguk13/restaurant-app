import { Joi } from '../../../shared/validation/validation';

export const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().min(8).max(200).required(),
}).unknown(false);

export const refreshSchema = Joi.object({
  refreshToken: Joi.string().min(24).required(),
}).unknown(false);

export const passwordChangeSchema = Joi.object({
  currentPassword: Joi.string().min(8).max(200).required(),
  newPassword: Joi.string().min(12).max(200).required(),
}).unknown(false);

export const capabilitiesQuerySchema = Joi.object({
  scopeType: Joi.string().valid('ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET').required(),
  scopeId: Joi.string().guid().required(),
}).unknown(false);
