import Joi from 'joi';

export const loginSchema = Joi.object({
  username: Joi.string().min(3).max(50).required().messages({
    'string.empty': 'Username is required',
    'string.min': 'Username must be at least 3 characters',
    'string.max': 'Username must not exceed 50 characters',
  }),
  password: Joi.string().min(6).max(100).required().messages({
    'string.empty': 'Password is required',
    'string.min': 'Password must be at least 6 characters',
    'string.max': 'Password must not exceed 100 characters',
  }),
});

export const refreshSchema = Joi.object({
  refresh_token: Joi.string().optional(),
}).optional();

export const forgotPasswordSchema = Joi.object({
  username: Joi.string().min(3).max(50).optional(),
  email: Joi.string().email().optional(),
  identifier: Joi.string().min(3).max(100).optional(),
})
  .or('username', 'email', 'identifier')
  .messages({
    'object.missing': 'username, email or identifier is required',
  });

export const resetPasswordSchema = Joi.object({
  username: Joi.string().min(3).max(50).required(),
  new_password: Joi.string().min(6).max(100).required(),
});

export const changePasswordSchema = Joi.object({
  current_password: Joi.string().min(6).max(100).required(),
  new_password: Joi.string().min(6).max(100).required(),
});

export const updateProfileSchema = Joi.object({
  username: Joi.string().min(3).max(50).required(),
  full_name: Joi.string().min(2).max(100).required(),
  email: Joi.string().email().allow('').optional(),
});
