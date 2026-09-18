import Joi from 'joi';

export const createPaymentSchema = Joi.object({
  sale_id: Joi.number().integer().required(),
  amount: Joi.number().min(0).required(),
  payment_date: Joi.date().required(),
  payment_method: Joi.string().valid('CASH', 'CHEQUE', 'WIRE_TRANSFER', 'UPI', 'CREDIT_CARD').required(),
  transaction_ref: Joi.string().max(100).optional(),
  notes: Joi.string().max(500).optional(),
});

export const verifyPaymentSchema = Joi.object({
  verified_amount: Joi.number().min(0).required(),
  verified_date: Joi.date().required(),
  notes: Joi.string().max(500).optional(),
});
