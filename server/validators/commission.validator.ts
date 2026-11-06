import Joi from 'joi';

export const markCommissionPaidSchema = Joi.object({
  paid_date: Joi.date().required(),
  payment_method: Joi.string().max(100).optional(),
  transaction_ref: Joi.string().max(100).optional(),
  notes: Joi.string().max(500).optional(),
});
