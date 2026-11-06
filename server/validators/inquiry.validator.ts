import Joi from 'joi';

export const createInquirySchema = Joi.object({
  customer_id: Joi.number().integer().required(),
  unit_id: Joi.number().integer().required(),
  agent_id: Joi.number().integer().required(),
  project_id: Joi.number().integer().required(),
  unit_type: Joi.string().valid('PLOT', 'FLAT', 'BUNGALOW').required(),
  discussion_notes: Joi.string().max(1000).optional(),
  next_followup_date: Joi.date().optional(),
  inquiry_date: Joi.date().optional(),
  inquiry_status: Joi.string().valid('NEW', 'PENDING', 'CONVERTED', 'REJECTED').optional(),
  notes: Joi.string().max(1000).optional(),
});

export const createFollowupSchema = Joi.object({
  followup_date: Joi.date().required(),
  followup_type: Joi.string().valid('CALL', 'VISIT', 'EMAIL', 'SMS').required(),
  notes: Joi.string().max(500).optional(),
  next_followup_date: Joi.date().optional(),
});

export const convertInquirySchema = Joi.object({
  sale_price: Joi.number().min(0).required(),
  sale_date: Joi.date().required(),
  notes: Joi.string().max(1000).optional(),
});
