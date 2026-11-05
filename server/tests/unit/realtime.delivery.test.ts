import WebSocket from 'ws';
import { createDatabaseManager } from '../../src/infrastructure/database/sequelize';
import { createLogger } from '../../src/shared/logger/logger';
import { createIntegrationRuntime } from '../../src/modules/integration/application/runtime';
import { createDomainEvent, DomainEvent, IntegrationContext } from '../../src/modules/integration/domain/events';
import { createRealtimeGateway } from '../../src/modules/realtime/infrastructure/websocket/gateway';
import { AppConfig } from '../../src/config/app.config';

type FakeSocket = { readyState: number; send: jest.Mock; terminate: jest.Mock; close: jest.Mock; ping: jest.Mock };
type TestContext = { connectionId: string; userId: string; sessionId: string; organizationId: string; workspaceId: string; restaurantId: string; outletId: string | null; authenticatedAt: string; lastHeartbeatAt: number; tokenExpiresAt: number; subscribedChannels: Set<string>; roles: string[]; capabilities: Set<string>; clientVersion: string | null; correlationId: string };
type GatewayInternals = { connections: Map<WebSocket, { socket: WebSocket; context: TestContext; alive: boolean; subscribeTimes: number[] }>; deliver(event: DomainEvent): void };

const ids = { organization: '11111111-1111-4111-8111-111111111111', workspace: '22222222-2222-4222-8222-222222222222', restaurant: '33333333-3333-4333-8333-333333333333', outlet: '44444444-4444-4444-8444-444444444444', userA: '55555555-5555-4555-8555-555555555555', userB: '66666666-6666-4666-8666-666666666666', order: '77777777-7777-4777-8777-777777777777', notification: '88888888-8888-4888-8888-888888888888' };
const eventContext: IntegrationContext = { requestId: 'req-1', correlationId: 'corr-1', causationId: null, organizationId: ids.organization, workspaceId: ids.workspace, restaurantId: ids.restaurant, outletId: ids.outlet, userId: ids.userA, sessionId: ids.userA, source: 'test', timestamp: new Date().toISOString(), idempotencyKey: null };

function config(): AppConfig {
  return { serviceName: 'test', serviceVersion: '1', environment: 'test', host: 'localhost', port: 0, apiPrefix: '/api', apiVersion: 'v1', corsOrigin: [], corsCredentials: false, jsonBodyLimit: '1mb', swaggerEnabled: false, logLevel: 'silent', auth: { passwordSaltRounds: 10, accessSecret: 'realtime-unit-test-access-secret-12345', refreshSecret: 'realtime-unit-test-refresh-secret-12345', issuer: 'test', audience: 'test', accessTokenExpiresIn: '15m', refreshTokenExpiresIn: '30d' }, database: { enabled: false, poolMax: 1, idleTimeoutMillis: 1000, connectionTimeoutMillis: 1000 } };
}

function fakeSocket(fail = false): FakeSocket {
  return { readyState: WebSocket.OPEN, send: jest.fn((_data: string, callback?: (error?: Error) => void) => callback?.(fail ? new Error('socket closed') : undefined)), terminate: jest.fn(), close: jest.fn(), ping: jest.fn() };
}

function connectionContext(userId: string): TestContext {
  return { connectionId: userId, userId, sessionId: userId, organizationId: ids.organization, workspaceId: ids.workspace, restaurantId: ids.restaurant, outletId: ids.outlet, authenticatedAt: new Date().toISOString(), lastHeartbeatAt: Date.now(), tokenExpiresAt: Date.now() + 60000, subscribedChannels: new Set(['operations.orders', 'operations.notifications']), roles: [], capabilities: new Set(), clientVersion: null, correlationId: 'corr-1' };
}

function installConnection(gateway: GatewayInternals, socket: FakeSocket, userId: string): void {
  gateway.connections.set(socket as unknown as WebSocket, { socket: socket as unknown as WebSocket, context: connectionContext(userId), alive: true, subscribeTimes: [] });
}

function futureNotificationEvent(userId: string): DomainEvent {
  const now = new Date().toISOString();
  return { eventId: '99999999-9999-4999-8999-999999999999', eventType: 'NOTIFICATION_CREATED', eventVersion: 1, occurredAt: now, aggregateType: 'Notification', aggregateId: ids.notification, context: { ...eventContext, userId, timestamp: now }, payload: { notificationId: ids.notification, userId, title: 'Order ready', type: 'KITCHEN', createdAt: now, outletId: ids.outlet, email: 'private@example.test', secret: 'never-forward' }, metadata: { source: 'notifications', schemaVersion: 1, producer: 'notifications', tags: [] } };
}

describe('realtime event adapter', () => {
  it('isolates failed socket sends and continues delivery without failing the domain publisher', async () => {
    const logger = createLogger('test', 'test', 'silent');
    const runtime = createIntegrationRuntime(logger);
    const gateway = createRealtimeGateway({ config: config(), databaseManager: createDatabaseManager(config().database), publisher: runtime.publisher, logger });
    const internals = gateway as unknown as GatewayInternals;
    const failed = fakeSocket(true);
    const healthy = fakeSocket();
    installConnection(internals, failed, ids.userA);
    installConnection(internals, healthy, ids.userB);
    const event = createDomainEvent({ eventType: 'ORDER_PLACED', aggregateType: 'Order', aggregateId: ids.order, context: eventContext, payload: { orderId: ids.order, orderNumber: 'ORD-1', status: 'PLACED', outletId: ids.outlet, customerId: null } });

    const result = await runtime.publisher.publish(event);

    expect(result.failures).toEqual([]);
    expect(failed.terminate).toHaveBeenCalledTimes(1);
    expect(healthy.send).toHaveBeenCalledTimes(1);
    const forwarded = JSON.parse(healthy.send.mock.calls[0][0] as string) as Record<string, unknown>;
    expect(forwarded).toMatchObject({ type: 'event', eventId: event.eventId, eventType: 'ORDER_PLACED', outletId: ids.outlet });
    expect(gateway.diagnostics()).toMatchObject({ failedDeliveries: 1, deliveredEvents: 1 });
    await gateway.close();
  });

  it('filters private notification mapping by recipient and strips non-allowlisted data', async () => {
    const logger = createLogger('test', 'test', 'silent');
    const runtime = createIntegrationRuntime(logger);
    const gateway = createRealtimeGateway({ config: config(), databaseManager: createDatabaseManager(config().database), publisher: runtime.publisher, logger });
    const internals = gateway as unknown as GatewayInternals;
    const recipient = fakeSocket();
    const otherUser = fakeSocket();
    installConnection(internals, recipient, ids.userA);
    installConnection(internals, otherUser, ids.userB);

    internals.deliver(futureNotificationEvent(ids.userA));

    expect(recipient.send).toHaveBeenCalledTimes(1);
    expect(otherUser.send).not.toHaveBeenCalled();
    const forwarded = JSON.parse(recipient.send.mock.calls[0][0] as string) as { payload: Record<string, unknown> };
    expect(forwarded.payload).toEqual(expect.objectContaining({ notificationId: ids.notification, type: 'KITCHEN' }));
    expect(forwarded.payload).not.toHaveProperty('title');
    expect(forwarded.payload).not.toHaveProperty('userId');
    expect(forwarded.payload).not.toHaveProperty('email');
    expect(forwarded.payload).not.toHaveProperty('secret');
    await gateway.close();
  });
});
