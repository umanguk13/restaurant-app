import { createHash } from 'crypto';
import { AppError } from '../../../shared/errors/app-error';
import {
  AggregatorEventRepository,
  AggregatorOrderIngress,
  AggregatorProviderAdapter,
  AggregatorProviderId,
  validateNormalizedAggregatorOrder,
} from '../domain/aggregators';

const MAX_ATTEMPTS = 5;

export class AggregatorWebhookService {
  private readonly adapters: Map<AggregatorProviderId, AggregatorProviderAdapter>;

  constructor(
    private readonly repository: AggregatorEventRepository,
    adapters: AggregatorProviderAdapter[],
    private readonly orderIngress: AggregatorOrderIngress,
  ) {
    this.adapters = new Map(adapters.map((adapter) => [adapter.provider, adapter]));
    if (this.adapters.size !== adapters.length) throw new Error('Only one adapter per aggregator provider may be registered.');
  }

  async receive(input: {
    provider: AggregatorProviderId;
    accountReference: string;
    headers: Record<string, string | string[] | undefined>;
    rawBody: Buffer;
    body: unknown;
  }): Promise<{ status: string; duplicate: boolean; eventId: string; orderId: string | null }> {
    const adapter = this.adapters.get(input.provider);
    if (!adapter) throw new AppError('NOT_FOUND', 'No verified adapter is registered for this provider.', 404);
    if (!adapter.capabilities.inboundOrders) throw new AppError('DATABASE_ERROR', 'The registered adapter does not declare inbound-order support.', 503);
    const mapping = await this.repository.findMapping(input.provider, input.accountReference);
    if (!mapping || !mapping.enabled) throw new AppError('NOT_FOUND', 'Aggregator account is not configured and enabled.', 404);

    if (!await adapter.verifyWebhook({ mapping, headers: input.headers, rawBody: input.rawBody })) {
      throw new AppError('UNAUTHORIZED', 'Webhook verification failed.', 401);
    }

    const normalized = await adapter.normalizeEvent({ mapping, body: input.body });
    if (
      typeof normalized.externalEventId !== 'string' ||
      !normalized.externalEventId.trim() ||
      normalized.externalEventId.length > 200 ||
      /[\u0000-\u001f\u007f]/.test(normalized.externalEventId) ||
      typeof normalized.eventType !== 'string' ||
      !normalized.eventType.trim() ||
      normalized.eventType.length > 100 ||
      /[\u0000-\u001f\u007f]/.test(normalized.eventType)
    ) {
      throw new AppError('VALIDATION_ERROR', 'Verified event identity or type is invalid.', 400);
    }
    const order = validateNormalizedAggregatorOrder(normalized.order);
    const payloadSha256 = createHash('sha256').update(input.rawBody).digest('hex');
    const accepted = await this.repository.receiveEvent({
      mapping,
      externalEventId: normalized.externalEventId,
      eventType: normalized.eventType,
      payloadSha256,
      normalizedOrder: order,
    });
    if (!accepted.inserted && accepted.event.payloadSha256 !== payloadSha256) {
      throw new AppError('RESOURCE_CONFLICT', 'Provider event identity was reused with different payload content.', 409);
    }
    if (accepted.event.status === 'SUCCEEDED' || accepted.event.status === 'TERMINAL_FAILURE') {
      return { status: accepted.event.status, duplicate: !accepted.inserted, eventId: accepted.event.id, orderId: accepted.event.orderId };
    }

    const claimed = await this.repository.claimEvent(accepted.event.id, mapping.restaurantId, new Date(), true);
    if (!claimed) {
      const current = await this.repository.findEvent(accepted.event.id, mapping.restaurantId);
      if (!current) throw new AppError('NOT_FOUND', 'Aggregator event is not available in this restaurant.', 404);
      return { status: current.status, duplicate: !accepted.inserted, eventId: current.id, orderId: current.orderId };
    }
    await this.process(claimed, mapping, adapter);
    const current = await this.repository.findEvent(claimed.id, mapping.restaurantId);
    if (!current) throw new AppError('DATABASE_ERROR', 'Processed aggregator event could not be reloaded.', 503);
    return { status: current.status, duplicate: !accepted.inserted, eventId: current.id, orderId: current.orderId };
  }

  async retry(eventId: string, restaurantId: string): Promise<{ status: string; orderId: string | null }> {
    const event = await this.repository.findEvent(eventId, restaurantId);
    if (!event) throw new AppError('NOT_FOUND', 'Aggregator event not found in the selected restaurant.', 404);
    const adapter = this.adapters.get(event.provider);
    if (!adapter) throw new AppError('DATABASE_ERROR', 'No verified adapter is registered for this provider.', 503);
    const mapping = await this.repository.findMappingById(event.integrationId, restaurantId);
    if (!mapping) throw new AppError('NOT_FOUND', 'Aggregator mapping for this event no longer exists.', 404);
    if (!mapping.enabled) throw new AppError('CONFLICT', 'Disabled aggregator mappings cannot process retries.', 409);
    const claimed = await this.repository.claimEvent(event.id, restaurantId, new Date(), false);
    if (!claimed) throw new AppError('RESOURCE_CONFLICT', 'Aggregator event is not eligible for retry.', 409);
    await this.process(claimed, mapping, adapter);
    const current = await this.repository.findEvent(claimed.id, restaurantId);
    if (!current) throw new AppError('DATABASE_ERROR', 'Retried aggregator event could not be reloaded.', 503);
    return { status: current.status, orderId: current.orderId };
  }

  async processDueEvent(eventId: string, restaurantId: string, now = new Date()): Promise<boolean> {
    const claimed = await this.repository.claimEvent(eventId, restaurantId, now, true);
    if (!claimed) return false;
    const mapping = await this.repository.findMappingById(claimed.integrationId, restaurantId);
    const adapter = this.adapters.get(claimed.provider);
    if (!mapping || !mapping.enabled || !adapter || !adapter.capabilities.inboundOrders) {
      await this.repository.markFailed({
        eventId: claimed.id,
        restaurantId: claimed.restaurantId,
        claimId: this.claimId(claimed),
        status: 'TERMINAL_FAILURE',
        errorClass: 'CONFIGURATION',
        errorCode: !mapping ? 'MAPPING_MISSING' : !mapping.enabled ? 'MAPPING_DISABLED' : 'ADAPTER_UNAVAILABLE',
        nextAttemptAt: null,
      });
      return true;
    }
    await this.process(claimed, mapping, adapter);
    return true;
  }

  private async process(
    event: NonNullable<Awaited<ReturnType<AggregatorEventRepository['claimEvent']>>>,
    mapping: NonNullable<Awaited<ReturnType<AggregatorEventRepository['findMapping']>>>,
    adapter: AggregatorProviderAdapter,
  ): Promise<void> {
    if (!event.normalizedOrder) throw new AppError('DATABASE_ERROR', 'Verified event is missing its normalized order.', 503);
    try {
      const order = await this.orderIngress.createOrder({
        organizationId: mapping.organizationId,
        workspaceId: mapping.workspaceId,
        restaurantId: mapping.restaurantId,
        outletId: mapping.outletId,
        orderType: event.normalizedOrder.orderType,
        source: 'IMPORT',
        items: event.normalizedOrder.items,
        idempotencyKey: `aggregator:${createHash('sha256').update(`${mapping.id}:${event.externalEventId}`).digest('hex')}`,
        externalEventId: event.externalEventId,
      }, mapping);
      await this.repository.markSucceeded(event.id, event.restaurantId, this.claimId(event), order.id);
    } catch (error) {
      const classified = error instanceof AppError
        ? {
            errorClass: error.status === 401 || error.status === 403
              ? 'AUTHENTICATION' as const
              : error.status === 409
                ? 'CONFLICT' as const
                : error.status < 500
                  ? 'VALIDATION' as const
                  : 'TRANSIENT' as const,
            errorCode: error.code,
            retryable: error.status >= 500,
          }
        : adapter.classifyError(error);
      const retryable = classified.retryable && event.attemptCount < Math.min(event.maxAttempts, MAX_ATTEMPTS);
      const backoffSeconds = Math.min(30 * (2 ** Math.max(0, event.attemptCount - 1)), 1800);
      await this.repository.markFailed({
        eventId: event.id,
        restaurantId: event.restaurantId,
        claimId: this.claimId(event),
        status: retryable ? 'RETRYABLE_FAILURE' : 'TERMINAL_FAILURE',
        errorClass: classified.errorClass,
        errorCode: classified.errorCode.replace(/[^A-Z0-9_.-]/gi, '').slice(0, 80) || 'UNCLASSIFIED',
        nextAttemptAt: retryable ? new Date(Date.now() + backoffSeconds * 1000) : null,
      });
    }
  }

  private claimId(event: { claimId: string | null }): string {
    if (!event.claimId) throw new AppError('DATABASE_ERROR', 'Claimed aggregator event has no active claim identity.', 503);
    return event.claimId;
  }
}
