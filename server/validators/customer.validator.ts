import Joi from 'joi';

export const createCustomerSchema = Joi.object({
  full_name: Joi.string().min(2).max(100).required(),
  email: Joi.string().email().required(),
  phone: Joi.string().min(7).max(20).required(),
  address: Joi.string().max(500).optional(),
  city: Joi.string().max(50).optional(),
  state: Joi.string().max(50).optional(),
  pincode: Joi.string().max(10).optional(),
  aadhar_number: Joi.string().length(12).optional(),
  pan_number: Joi.string().length(10).optional(),
});

export const updateCustomerSchema = Joi.object({
  full_name: Joi.string().min(2).max(100).optional(),
  email: Joi.string().email().optional(),
  phone: Joi.string().min(7).max(20).optional(),
  address: Joi.string().max(500).optional(),
  city: Joi.string().max(50).optional(),
  state: Joi.string().max(50).optional(),
  pincode: Joi.string().max(10).optional(),
  aadhar_number: Joi.string().length(12).optional(),
  pan_number: Joi.string().length(10).optional(),
});
