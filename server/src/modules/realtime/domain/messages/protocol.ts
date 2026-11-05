import Joi from 'joi';

const requestId = Joi.string().pattern(/^[A-Za-z0-9._:-]{1,128}$/).required();
const version = Joi.number().valid(1).required();
const channel = Joi.string().min(1).max(160).required();

export type RealtimeCommand =
  | { type: 'subscribe'; version: 1; requestId: string; channel: string }
  | { type: 'unsubscribe'; version: 1; requestId: string; channel: string }
  | { type: 'ping'; version: 1; requestId: string };

export const clientMessageSchema = Joi.alternatives().try(
  Joi.object({ type: Joi.string().valid('subscribe').required(), version, requestId, channel }).unknown(false),
  Joi.object({ type: Joi.string().valid('unsubscribe').required(), version, requestId, channel }).unknown(false),
  Joi.object({ type: Joi.string().valid('ping').required(), version, requestId }).unknown(false),
);

export interface ServerErrorMessage { type: 'error'; version: 1; requestId: string | null; code: string; message: string; }
export interface RealtimeEventMessage { type: 'event'; version: 1; eventId: string; eventType: string; occurredAt: string; correlationId: string; restaurantId: string; outletId: string | null; payload: Record<string, unknown>; }

export function errorMessage(requestIdValue: string | null, code: string, message: string): ServerErrorMessage {
  return { type: 'error', version: 1, requestId: requestIdValue, code, message };
}
