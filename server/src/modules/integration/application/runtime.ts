import { Logger } from 'pino';
import { InProcessEventPublisher } from './dispatcher';

export function createIntegrationRuntime(logger: Logger) {
  const publisher = new InProcessEventPublisher(logger);
  publisher.subscribe('ORDER_PLACED', 'orders.order-placed-observer', (event) => { logger.info({ eventId: event.eventId, eventType: event.eventType, eventVersion: event.eventVersion, aggregateType: event.aggregateType, aggregateId: event.aggregateId, correlationId: event.context.correlationId, causationId: event.context.causationId, restaurantId: event.context.restaurantId, outletId: event.context.outletId }, 'Integration event observed'); });
  publisher.subscribe('ORDER_STATUS_CHANGED', 'orders.status-observer', (event) => { logger.info({ eventId: event.eventId, eventType: event.eventType, eventVersion: event.eventVersion, aggregateType: event.aggregateType, aggregateId: event.aggregateId, correlationId: event.context.correlationId, causationId: event.context.causationId, restaurantId: event.context.restaurantId, outletId: event.context.outletId }, 'Integration event observed'); });
  return { publisher, dispatcher: publisher };
}
