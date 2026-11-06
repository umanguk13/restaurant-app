import Joi from 'joi';

export const replaceCompanyAccessSchema = Joi.object({
  permission_ids: Joi.array().items(Joi.number().integer().min(1)).unique().required(),
});