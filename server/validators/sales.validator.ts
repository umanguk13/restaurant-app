import Joi from 'joi';

export const createSaleSchema = Joi.object({
  customer_id: Joi.number().integer().required(),
  unit_id: Joi.number().integer().required(),
  sale_price: Joi.number().min(0).required(),
  sale_date: Joi.date().required(),
  agent_id: Joi.number().integer().optional(),
  notes: Joi.string().max(1000).optional(),
});

export const updateSaleStatusSchema = Joi.object({
  status: Joi.string().valid('BOOKED', 'REGISTERED', 'POSSESSION', 'CANCELLED').required(),
});

export const createMilestoneSchema = Joi.object({
  milestone_type: Joi.string().valid('BOOKING', 'REGISTRATION', 'POSSESSION').required(),
  scheduled_date: Joi.date().required(),
  notes: Joi.string().max(500).optional(),
});
