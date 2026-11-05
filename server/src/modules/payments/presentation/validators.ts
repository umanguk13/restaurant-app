import { Joi } from '../../../shared/validation/validation';

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });
const paymentMethod = Joi.string().valid('CASH', 'CARD', 'UPI', 'WALLET', 'BANK_TRANSFER', 'OTHER');
const paymentStatus = Joi.string().valid('PENDING', 'AUTHORIZED', 'CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'FAILED', 'CANCELLED');
const refundStatus = Joi.string().valid('PENDING', 'PROCESSED', 'FAILED', 'CANCELLED');
const money = Joi.string().pattern(/^[-+]?\d+(?:\.\d{1,6})?$/);

const notes = Joi.string().trim().max(1000).allow(null, '');
const reference = Joi.string().trim().max(120).allow(null, '');

export const paymentParamsSchema = Joi.object({ id: uuid.required() }).unknown(false);
export const paymentListSchema = Joi.object({ page: Joi.number().integer().min(1).optional(), pageSize: Joi.number().integer().min(1).max(100).optional(), sortBy: Joi.string().valid('createdAt', 'updatedAt', 'paymentNumber', 'status', 'paymentMethod').optional(), sortOrder: Joi.string().valid('asc', 'desc').optional(), restaurantId: uuid.optional(), outletId: uuid.optional(), orderId: uuid.optional(), status: paymentStatus.optional(), paymentMethod: paymentMethod.optional(), fromDate: Joi.date().iso().optional(), toDate: Joi.date().iso().optional(), search: Joi.string().trim().max(120).optional() }).unknown(false);
export const paymentCreateSchema = Joi.object({ organizationId: uuid.required(), workspaceId: uuid.required(), restaurantId: uuid.required(), outletId: uuid.required(), orderId: uuid.required(), paymentMethod: paymentMethod.required(), currency: Joi.string().trim().uppercase().length(3).required(), amount: money.required(), tipAmount: money.optional(), receivedAmount: money.optional(), reference: reference.optional(), notes: notes.optional(), idempotencyKey: Joi.string().trim().max(120).optional() }).unknown(false);
export const paymentUpdateSchema = Joi.object({ paymentMethod: paymentMethod.optional(), currency: Joi.string().trim().uppercase().length(3).optional(), amount: money.optional(), tipAmount: money.optional(), receivedAmount: money.optional(), reference: reference.optional(), notes: notes.optional() }).min(1).unknown(false);
export const paymentTransitionSchema = Joi.object({ toStatus: Joi.string().valid('AUTHORIZED', 'FAILED').required(), reason: Joi.string().trim().max(500).allow(null, '').optional(), idempotencyKey: Joi.string().trim().max(120).optional() }).unknown(false);
export const paymentCaptureSchema = Joi.object({ reference: reference.optional(), idempotencyKey: Joi.string().trim().max(120).optional() }).unknown(false);
export const paymentCancelSchema = Joi.object({ reason: Joi.string().trim().max(500).required(), idempotencyKey: Joi.string().trim().max(120).optional() }).unknown(false);

export const refundParamsSchema = Joi.object({ id: uuid.required() }).unknown(false);
export const refundListSchema = Joi.object({ page: Joi.number().integer().min(1).optional(), pageSize: Joi.number().integer().min(1).max(100).optional(), sortBy: Joi.string().valid('createdAt', 'updatedAt', 'refundNumber', 'status').optional(), sortOrder: Joi.string().valid('asc', 'desc').optional(), restaurantId: uuid.optional(), outletId: uuid.optional(), orderId: uuid.optional(), paymentId: uuid.optional(), status: refundStatus.optional(), fromDate: Joi.date().iso().optional(), toDate: Joi.date().iso().optional(), search: Joi.string().trim().max(120).optional() }).unknown(false);
export const refundCreateSchema = Joi.object({ organizationId: uuid.required(), workspaceId: uuid.required(), restaurantId: uuid.required(), outletId: uuid.required(), paymentId: uuid.required(), orderId: uuid.required(), amount: money.required(), reason: Joi.string().trim().max(500).required(), reference: reference.optional(), idempotencyKey: Joi.string().trim().max(120).optional() }).unknown(false);
export const refundProcessSchema = Joi.object({ idempotencyKey: Joi.string().trim().max(120).optional() }).unknown(false);
export const refundCancelSchema = Joi.object({ reason: Joi.string().trim().max(500).optional(), idempotencyKey: Joi.string().trim().max(120).optional() }).unknown(false);