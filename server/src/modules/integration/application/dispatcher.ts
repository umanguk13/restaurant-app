import { Logger } from 'pino';
import { DomainEvent, eventCatalog, validateDomainEvent } from '../domain/events';

export type IntegrationHandler = (event: DomainEvent) => Promise<void> | void;
export interface HandlerFailure { handler: string; errorCode: string; message: string; }
export interface DispatchResult { eventId: string; eventType: string; handled: number; duplicate: number; failures: HandlerFailure[]; }
export interface IntegrationEventPublisher { publish(event: DomainEvent): Promise<DispatchResult>; }
export interface IntegrationEventSubscriber { subscribe(eventType: string, name: string, handler: IntegrationHandler): () => void; }
interface RegisteredHandler { name: string; handle: IntegrationHandler; }

export class InProcessEventPublisher implements IntegrationEventPublisher, IntegrationEventSubscriber {
  private readonly handlers = new Map<string, RegisteredHandler[]>();
  private readonly processed = new Set<string>();
  private publishedCount = 0;
  private handledCount = 0;
  private failureCount = 0;

  constructor(private readonly logger: Logger) {}

  subscribe(eventType: string, name: string, handler: IntegrationHandler): () => void {
    if (!eventCatalog.some((definition) => definition.eventType === eventType)) throw new Error(`Cannot subscribe to unregistered event type ${eventType}.`);
    const registered = this.handlers.get(eventType) ?? [];
    if (registered.some((entry) => entry.name === name)) throw new Error(`Handler ${name} is already registered for ${eventType}.`);
    registered.push({ name, handle: handler });
    this.handlers.set(eventType, registered);
    return () => this.handlers.set(eventType, (this.handlers.get(eventType) ?? []).filter((entry) => entry.name !== name));
  }

  async publish(event: DomainEvent): Promise<DispatchResult> {
    validateDomainEvent(event);
    const result: DispatchResult = { eventId: event.eventId, eventType: event.eventType, handled: 0, duplicate: 0, failures: [] };
    this.publishedCount += 1;
    this.logger.info({ eventId: event.eventId, eventType: event.eventType, eventVersion: event.eventVersion, aggregateType: event.aggregateType, aggregateId: event.aggregateId, correlationId: event.context.correlationId, causationId: event.context.causationId, restaurantId: event.context.restaurantId, outletId: event.context.outletId, status: 'EVENT_PUBLISHED' }, 'Integration event published');
    for (const registered of this.handlers.get(event.eventType) ?? []) {
      const dedupeKey = `${registered.name}:${event.eventId}`;
      if (this.processed.has(dedupeKey)) { result.duplicate += 1; continue; }
      const startedAt = Date.now();
      try {
        await registered.handle(event);
        this.processed.add(dedupeKey);
        result.handled += 1;
        this.handledCount += 1;
        this.logger.info({ eventId: event.eventId, eventType: event.eventType, aggregateId: event.aggregateId, correlationId: event.context.correlationId, handler: registered.name, status: 'EVENT_HANDLED', durationMs: Date.now() - startedAt }, 'Integration handler completed');
      } catch (error) {
        const failure = { handler: registered.name, errorCode: typeof error === 'object' && error !== null && 'code' in error ? String((error as { code: unknown }).code) : 'HANDLER_FAILED', message: error instanceof Error ? error.message : 'Unknown integration handler failure.' };
        result.failures.push(failure);
        this.failureCount += 1;
        this.logger.error({ eventId: event.eventId, eventType: event.eventType, aggregateType: event.aggregateType, aggregateId: event.aggregateId, correlationId: event.context.correlationId, restaurantId: event.context.restaurantId, outletId: event.context.outletId, handler: registered.name, status: 'EVENT_HANDLER_FAILED', errorCode: failure.errorCode, durationMs: Date.now() - startedAt }, 'Integration handler failed');
      }
    }
    return result;
  }

  diagnostics(): { status: 'HEALTHY'; registeredEventCount: number; registeredHandlerCount: number; catalogVersion: number; publisherMode: 'IN_PROCESS_SEQUENTIAL'; publishedCount: number; handledCount: number; failureCount: number; handlers: Array<{ eventType: string; name: string }> } {
    const handlers = [...this.handlers.entries()].flatMap(([eventType, entries]) => entries.map(({ name }) => ({ eventType, name })));
    return { status: 'HEALTHY', registeredEventCount: eventCatalog.length, registeredHandlerCount: handlers.length, catalogVersion: 1, publisherMode: 'IN_PROCESS_SEQUENTIAL', publishedCount: this.publishedCount, handledCount: this.handledCount, failureCount: this.failureCount, handlers };
  }
}
