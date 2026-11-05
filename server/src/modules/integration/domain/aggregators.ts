import Joi from 'joi';
import { CreateOrderInput, OrderItemInput, OrderType } from '../../orders/domain/entities';
import { AppError } from '../../../shared/errors/app-error';

export type AggregatorProviderId = 'ZOMATO' | 'SWIGGY';
export type AggregatorConnectionMode = 'SANDBOX' | 'PRODUCTION';
export type AggregatorEventStatus = 'RECEIVED' | 'PROCESSING' | 'SUCCEEDED' | 'RETRYABLE_FAILURE' | 'TERMINAL_FAILURE';
export type AggregatorErrorClass = 'AUTHENTICATION' | 'VALIDATION' | 'CONFIGURATION' | 'CONFLICT' | 'TRANSIENT' | 'UNKNOWN';

export interface AggregatorCapabilities {
  inboundOrders: boolean;
  orderStatusUpdates: boolean;
  menuSynchronization: boolean;
  availabilitySynchronization: boolean;
}

export interface AggregatorProviderAdapter {
  readonly provider: AggregatorProviderId;
  readonly capabilities: AggregatorCapabilities;
  verifyWebhook(input: { mapping: AggregatorMapping; headers: Record<string, string | string[] | undefined>; rawBody: Buffer }): Promise<boolean>;
  normalizeEvent(input: { mapping: AggregatorMapping; body: unknown }): Promise<{ externalEventId: string; eventType: string; order: NormalizedAggregatorOrder }>;
  classifyError(error: unknown): { errorClass: AggregatorErrorClass; errorCode: string; retryable: boolean };
}

export interface AggregatorMapping {
  id: string;
  organizationId: string;
  workspaceId: string;
  restaurantId: string;
  outletId: string | null;
  provider: AggregatorProviderId;
  externalAccountReference: string;
  credentialReference: string | null;
  connectionMode: AggregatorConnectionMode;
  enabled: boolean;
  createdByUserId: string;
  updatedByUserId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface NormalizedAggregatorOrder {
  orderType: OrderType;
  items: OrderItemInput[];
}

export interface AggregatorExternalEvent {
  id: string;
  integrationId: string;
  organizationId: string;
  restaurantId: string;
  provider: AggregatorProviderId;
  externalEventId: string;
  eventType: string;
  status: AggregatorEventStatus;
  claimId: string | null;
  payloadSha256: string;
  normalizedOrder: NormalizedAggregatorOrder | null;
  orderId: string | null;
  attemptCount: number;
  maxAttempts: number;
  lastErrorClass: AggregatorErrorClass | null;
  lastErrorCode: string | null;
  receivedAt: Date;
  lastAttemptAt: Date | null;
  nextAttemptAt: Date | null;
  completedAt: Date | null;
  outletId?: string | null;
  externalAccountReference?: string;
  updatedAt?: Date;
}

export interface AggregatorCreateOrderInput extends Omit<CreateOrderInput, 'idempotencyKey'> {
  source: 'IMPORT';
  idempotencyKey: string;
  externalEventId: string;
}

export interface AggregatorOrderIngress {
  createOrder(input: AggregatorCreateOrderInput, mapping: AggregatorMapping): Promise<{ id: string }>;
}

export interface AggregatorEventRepository {
  findMapping(provider: AggregatorProviderId, externalAccountReference: string): Promise<AggregatorMapping | null>;
  findMappingById(integrationId: string, restaurantId: string): Promise<AggregatorMapping | null>;
  listMappings(restaurantId: string, page: number, pageSize: number): Promise<{ items: AggregatorMapping[]; total: number }>;
  createMapping(input: Omit<AggregatorMapping, 'id' | 'createdAt' | 'updatedAt'>): Promise<AggregatorMapping>;
  updateMapping(input: { id: string; restaurantId: string; actorUserId: string; enabled?: boolean; connectionMode?: AggregatorConnectionMode; credentialReference?: string | null }): Promise<AggregatorMapping | null>;
  listEvents(restaurantId: string, page: number, pageSize: number): Promise<{ items: AggregatorExternalEvent[]; total: number }>;
  receiveEvent(input: {
    mapping: AggregatorMapping;
    externalEventId: string;
    eventType: string;
    payloadSha256: string;
    normalizedOrder: NormalizedAggregatorOrder;
  }): Promise<{ event: AggregatorExternalEvent; inserted: boolean }>;
  listDueEventIds(now: Date, limit: number): Promise<Array<{ id: string; restaurantId: string }>>;
  claimEvent(eventId: string, restaurantId: string, now: Date, includeReceived: boolean): Promise<AggregatorExternalEvent | null>;
  markSucceeded(eventId: string, restaurantId: string, claimId: string, orderId: string): Promise<void>;
  markFailed(input: {
    eventId: string;
    restaurantId: string;
    claimId: string;
    status: 'RETRYABLE_FAILURE' | 'TERMINAL_FAILURE';
    errorClass: AggregatorErrorClass;
    errorCode: string;
    nextAttemptAt: Date | null;
  }): Promise<void>;
  findEvent(eventId: string, restaurantId: string): Promise<AggregatorExternalEvent | null>;
}

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });
const itemSchema = Joi.object({
  menuItemId: uuid.required(),
  quantity: Joi.number().integer().min(1).max(100).required(),
  displayOrder: Joi.number().integer().min(0).max(1000).optional(),
  modifiers: Joi.array().items(Joi.object({
    modifierId: uuid.required(),
    quantity: Joi.number().integer().min(1).max(100).optional(),
  }).unknown(false)).max(30).optional(),
}).unknown(false);

export const normalizedAggregatorOrderSchema = Joi.object({
  orderType: Joi.string().valid('DELIVERY', 'PICKUP', 'TAKEAWAY').required(),
  items: Joi.array().items(itemSchema).min(1).max(100).required(),
}).unknown(false);

export function validateNormalizedAggregatorOrder(value: unknown): NormalizedAggregatorOrder {
  const result = normalizedAggregatorOrderSchema.validate(value, { abortEarly: false, convert: false });
  if (result.error) {
    const fields = result.error.details.reduce<Record<string, string[]>>((details, item) => {
      const field = item.path.join('.') || 'order';
      details[field] = [...(details[field] ?? []), item.message];
      return details;
    }, {});
    throw new AppError('VALIDATION_ERROR', 'Normalized provider order does not match the supported Orders input.', 400, { fields });
  }
  return result.value as NormalizedAggregatorOrder;
}

export const aggregatorProviders: ReadonlyArray<{ provider: AggregatorProviderId; status: 'CONTRACT_PENDING'; capabilities: AggregatorCapabilities }> = [
  { provider: 'ZOMATO', status: 'CONTRACT_PENDING', capabilities: { inboundOrders: false, orderStatusUpdates: false, menuSynchronization: false, availabilitySynchronization: false } },
  { provider: 'SWIGGY', status: 'CONTRACT_PENDING', capabilities: { inboundOrders: false, orderStatusUpdates: false, menuSynchronization: false, availabilitySynchronization: false } },
];

export function isAggregatorProvider(value: string): value is AggregatorProviderId {
  return value === 'ZOMATO' || value === 'SWIGGY';
}
