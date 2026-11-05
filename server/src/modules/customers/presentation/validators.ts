import { Joi } from '../../../shared/validation/validation';

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });
const status = Joi.string().valid('ACTIVE', 'INACTIVE');
const email = Joi.string().trim().lowercase().email().max(255).allow(null, '');
const phone = Joi.string().trim().max(30).allow(null, '');

export const customerParamsSchema = Joi.object({ customerId: uuid.required() }).unknown(false);
export const addressParamsSchema = Joi.object({ customerId: uuid.required(), addressId: uuid.required() }).unknown(false);
export const customerListSchema = Joi.object({
  page: Joi.number().integer().min(1).optional(), pageSize: Joi.number().integer().min(1).max(100).optional(), search: Joi.string().trim().max(120).optional(), phone, email,
  status: status.optional(), createdFrom: Joi.date().iso().optional(), createdTo: Joi.date().iso().optional(),
  sortBy: Joi.string().valid('createdAt', 'updatedAt', 'firstName', 'lastName', 'customerNumber').optional(), sortOrder: Joi.string().valid('asc', 'desc').optional(),
}).unknown(false);
export const customerCreateSchema = Joi.object({ firstName: Joi.string().trim().min(1).max(120).required(), lastName: Joi.string().trim().min(1).max(120).required(), displayName: Joi.string().trim().max(250).allow(null, '').optional(), phone: phone.optional(), email: email.optional(), dateOfBirth: Joi.date().iso().allow(null).optional(), gender: Joi.string().trim().max(40).allow(null, '').optional(), notes: Joi.string().trim().max(1000).allow(null, '').optional(), status: status.optional() }).unknown(false);
export const customerUpdateSchema = customerCreateSchema.min(1);
const addressFields = { label: Joi.string().trim().max(80).allow(null, '').optional(), recipientName: Joi.string().trim().max(200).allow(null, '').optional(), phone: phone.optional(), addressLine1: Joi.string().trim().min(1).max(250), addressLine2: Joi.string().trim().max(250).allow(null, '').optional(), landmark: Joi.string().trim().max(200).allow(null, '').optional(), city: Joi.string().trim().min(1).max(120), state: Joi.string().trim().max(120).allow(null, '').optional(), postalCode: Joi.string().trim().max(20).allow(null, '').optional(), country: Joi.string().trim().min(2).max(120), latitude: Joi.string().trim().max(30).allow(null, '').optional(), longitude: Joi.string().trim().max(30).allow(null, '').optional(), isDefault: Joi.boolean().optional() };
export const addressCreateSchema = Joi.object({ ...addressFields, addressLine1: addressFields.addressLine1.required(), city: addressFields.city.required(), country: addressFields.country.required() }).unknown(false);
export const addressUpdateSchema = Joi.object(addressFields).min(1).unknown(false);
export const customerOrderListSchema = Joi.object({ page: Joi.number().integer().min(1).optional(), pageSize: Joi.number().integer().min(1).max(100).optional(), sortBy: Joi.string().valid('createdAt', 'updatedAt', 'orderNumber').optional(), sortOrder: Joi.string().valid('asc', 'desc').optional() }).unknown(false);
