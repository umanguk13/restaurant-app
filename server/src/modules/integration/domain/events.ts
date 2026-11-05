import { randomUUID } from 'crypto';
import Joi from 'joi';

export interface IntegrationContext {
  requestId: string;
  correlationId: string;
  causationId: string | null;
  organizationId: string | null;
  workspaceId: string | null;
  restaurantId: string | null;
  outletId: string | null;
  userId: string | null;
  sessionId: string | null;
  source: string;
  timestamp: string;
  idempotencyKey: string | null;
}

export interface DomainEvent<TPayload = Record<string, unknown>> {
  eventId: string;
  eventType: string;
  eventVersion: number;
  occurredAt: string;
  aggregateType: string;
  aggregateId: string;
  context: IntegrationContext;
  payload: TPayload;
  metadata: { source: string; schemaVersion: number; producer: string; tags: string[] };
}

export interface EventDefinition {
  eventType: string;
  version: number;
  aggregateType: string;
  producer: string;
  description: string;
  payloadSchema: Joi.ObjectSchema;
}

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });
const nullableUuid = uuid.allow(null);
const orderPlacedSchema = Joi.object({ orderId: uuid.required(), orderNumber: Joi.string().required(), status: Joi.string().valid('PLACED').required(), outletId: uuid.allow(null), customerId: uuid.allow(null) }).unknown(false);
const orderStatusSchema = Joi.object({ orderId: uuid.required(), orderNumber: Joi.string().required(), previousStatus: Joi.string().required(), status: Joi.string().required(), outletId: uuid.allow(null) }).unknown(false);
const eventContextSchema = Joi.object({ requestId: Joi.string().required(), correlationId: Joi.string().pattern(/^[A-Za-z0-9._:-]{1,128}$/).required(), causationId: Joi.string().allow(null).required(), organizationId: nullableUuid.required(), workspaceId: nullableUuid.required(), restaurantId: nullableUuid.required(), outletId: nullableUuid.required(), userId: nullableUuid.required(), sessionId: nullableUuid.required(), source: Joi.string().required(), timestamp: Joi.string().isoDate().required(), idempotencyKey: Joi.string().allow(null).required() }).unknown(false);
const eventEnvelopeSchema = Joi.object({ eventId: uuid.required(), eventType: Joi.string().required(), eventVersion: Joi.number().integer().min(1).required(), occurredAt: Joi.string().isoDate().required(), aggregateType: Joi.string().required(), aggregateId: uuid.required(), context: eventContextSchema.required(), payload: Joi.object().required(), metadata: Joi.object({ source: Joi.string().required(), schemaVersion: Joi.number().integer().min(1).required(), producer: Joi.string().required(), tags: Joi.array().items(Joi.string()).required() }).required() }).unknown(false);

export const eventCatalog: EventDefinition[] = [
  { eventType: 'ORDER_PLACED', version: 1, aggregateType: 'Order', producer: 'orders', description: 'An order was committed in the placed state.', payloadSchema: orderPlacedSchema },
  { eventType: 'ORDER_STATUS_CHANGED', version: 1, aggregateType: 'Order', producer: 'orders', description: 'An order status transition was committed.', payloadSchema: orderStatusSchema },
];

export function createDomainEvent<T>(input: {
  eventType: string; aggregateType: string; aggregateId: string; context: IntegrationContext; payload: T; tags?: string[];
}): DomainEvent<T> {
  const definition = eventCatalog.find((entry) => entry.eventType === input.eventType);
  if (!definition) throw new Error(`Unregistered integration event type: ${input.eventType}`);
  const { error, value } = definition.payloadSchema.validate(input.payload, { abortEarly: false, convert: false });
  if (error) throw error;
  const now = new Date().toISOString();
  const event = {
    eventId: randomUUID(), eventType: definition.eventType, eventVersion: definition.version,
    occurredAt: now, aggregateType: definition.aggregateType, aggregateId: input.aggregateId,
    context: { ...input.context, timestamp: now }, payload: value as T,
    metadata: { source: definition.producer, schemaVersion: definition.version, producer: definition.producer, tags: input.tags ?? [] },
  };
  validateDomainEvent(event as DomainEvent);
  return event;
}

export function validateDomainEvent(event: DomainEvent): void {
  const definition = eventCatalog.find((entry) => entry.eventType === event.eventType);
  if (!definition || definition.version !== event.eventVersion || definition.aggregateType !== event.aggregateType) throw new Error('Integration event does not match the registered catalog.');
  const envelopeResult = eventEnvelopeSchema.validate(event, { abortEarly: false, convert: false });
  if (envelopeResult.error) throw envelopeResult.error;
  const payloadResult = definition.payloadSchema.validate(event.payload, { abortEarly: false, convert: false });
  if (payloadResult.error) throw payloadResult.error;
}
