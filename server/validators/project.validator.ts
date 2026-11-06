import Joi from 'joi';

export const createProjectSchema = Joi.object({
  company_id: Joi.number().integer().allow(null).optional(),
  project_name: Joi.string().min(2).max(100).required(),
  project_type: Joi.string().valid('FLAT', 'PLOT').required(),
  location: Joi.string().min(2).max(200).required(),
  description: Joi.string().max(1000).allow('', null).optional(),
  total_units: Joi.number().integer().min(1).required(),
  start_date: Joi.date().allow('', null).optional(),
  expected_completion: Joi.date().allow('', null).optional(),
  status: Joi.string().valid('PLANNING', 'ACTIVE', 'COMPLETED', 'ON_HOLD', 'CANCELLED').allow('', null).optional(),
});

export const updateProjectSchema = Joi.object({
  company_id: Joi.number().integer().allow(null).optional(),
  project_name: Joi.string().min(2).max(100).optional(),
  project_type: Joi.string().valid('FLAT', 'PLOT').optional(),
  location: Joi.string().min(2).max(200).optional(),
  description: Joi.string().max(1000).allow('', null).optional(),
  total_units: Joi.number().integer().min(1).optional(),
  start_date: Joi.date().allow('', null).optional(),
  expected_completion: Joi.date().allow('', null).optional(),
  status: Joi.string().valid('PLANNING', 'ACTIVE', 'COMPLETED', 'ON_HOLD', 'CANCELLED').allow('', null).optional(),
});
