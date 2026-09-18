import Joi from 'joi';

export const createAgentSchema = Joi.object({
  agent_name: Joi.string().min(2).max(100).required(),
  email: Joi.string().email().required(),
  phone: Joi.string().min(7).max(20).required(),
  address: Joi.string().max(500).optional(),
  commission_rate: Joi.number().min(0).max(100).optional(),
  status: Joi.string().valid('ACTIVE', 'INACTIVE').optional(),
});

export const updateAgentSchema = Joi.object({
  agent_name: Joi.string().min(2).max(100).optional(),
  email: Joi.string().email().optional(),
  phone: Joi.string().min(7).max(20).optional(),
  address: Joi.string().max(500).optional(),
  commission_rate: Joi.number().min(0).max(100).optional(),
  status: Joi.string().valid('ACTIVE', 'INACTIVE').optional(),
});
