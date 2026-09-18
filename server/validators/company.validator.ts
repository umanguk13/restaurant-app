import Joi from 'joi';

export const createCompanySchema = Joi.object({
  company_name: Joi.string().min(2).max(100).required().messages({
    'string.empty': 'Company name is required',
    'string.min': 'Company name must be at least 2 characters',
  }),
  email: Joi.string().email().required().messages({
    'string.email': 'Invalid email format',
    'string.empty': 'Email is required',
  }),
  phone: Joi.string().min(7).max(20).required(),
  address: Joi.string().max(500).optional(),
  city: Joi.string().max(50).optional(),
  state: Joi.string().max(50).optional(),
  pincode: Joi.string().max(10).optional(),
});

export const updateCompanySchema = Joi.object({
  company_name: Joi.string().min(2).max(100).optional(),
  email: Joi.string().email().optional(),
  phone: Joi.string().min(7).max(20).optional(),
  address: Joi.string().max(500).optional(),
  city: Joi.string().max(50).optional(),
  state: Joi.string().max(50).optional(),
  pincode: Joi.string().max(10).optional(),
});

export const companyAdminSchema = Joi.object({
  username: Joi.string().min(3).max(50).required(),
  password: Joi.string().min(6).max(100).required(),
  full_name: Joi.string().min(2).max(100).required(),
  email: Joi.string().email().required(),
});

export const changeCompanyStatusSchema = Joi.object({
  status: Joi.string().valid('ACTIVE', 'INACTIVE').required(),
});
