import { Joi } from '../../../shared/validation/validation';

const scopeTypeSchema = Joi.string().valid('ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET').required();
const uuidSchema = Joi.string().uuid().required();

export const settingsScopeQuerySchema = Joi.object({
  scopeType: scopeTypeSchema,
  scopeId: uuidSchema,
});

export const settingsKeyParamsSchema = Joi.object({
  key: Joi.string().valid('features.onlineOrderingEnabled', 'features.qrOrderingEnabled').required(),
});

export const settingsUpdateSchema = Joi.object({
  scopeType: scopeTypeSchema,
  scopeId: uuidSchema,
  value: Joi.boolean().strict().required(),
});

export const settingsResetSchema = Joi.object({
  scopeType: scopeTypeSchema,
  scopeId: uuidSchema,
});
