import Joi from 'joi';

export const createUnitSchema = Joi.object({
  unit_number: Joi.string().min(1).max(50).required(),
  unit_type: Joi.string().valid('FLAT', 'PLOT').required(),
  project_id: Joi.number().integer().required(),
  size_sqft: Joi.number().min(1).required(),
  base_price: Joi.number().min(0).required(),
  sale_price: Joi.number().min(0).optional(),
  status: Joi.string().valid('AVAILABLE', 'BOOKED', 'SOLD').optional(),
});

export const createUnitDetailsSchema = Joi.object({
  bhk: Joi.number().integer().min(0).optional(),
  bathrooms: Joi.number().integer().min(0).optional(),
  parking_spaces: Joi.number().integer().min(0).optional(),
  floor_number: Joi.number().integer().min(1).optional(),
  amenities: Joi.string().max(500).optional(),
});

export const updateUnitSchema = Joi.object({
  unit_number: Joi.string().min(1).max(50).optional(),
  size_sqft: Joi.number().min(1).optional(),
  base_price: Joi.number().min(0).optional(),
  status: Joi.string().valid('AVAILABLE', 'BOOKED', 'SOLD').optional(),
});

export const updateUnitDetailsSchema = Joi.object({
  unit_number: Joi.string().min(1).max(50).required(),
  area_sqft: Joi.number().min(1).optional(),
  size_sqft: Joi.number().min(1).required(),
  base_price: Joi.number().min(0).required(),
  sale_price: Joi.number().min(0).required(),
});
