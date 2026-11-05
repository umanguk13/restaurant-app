import { AuthService } from '../services/auth.service';
import { RealtimeService } from './realtime.service';
import { Subject } from 'rxjs';

class MockWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static instances: MockWebSocket[] = [];
  readyState = MockWebSocket.CONNECTING;
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  sent: string[] = [];
  closeCode: number | undefined;
  constructor(readonly url: string, readonly protocols: string[]) { MockWebSocket.instances.push(this); }
  send(message: string): void { this.sent.push(message); }
  close(code?: number): void { this.closeCode = code; this.readyState = MockWebSocket.CLOSED; this.onclose?.(); }
}

describe('RealtimeService', () => {
  let originalWebSocket: typeof WebSocket;
  let originalOnlineDescriptor: PropertyDescriptor | undefined;
  let authToken: string;
  let sessionChanges: Subject<'authenticated' | 'loggedOut'>;
  let service: RealtimeService;

  beforeEach(() => {
    jasmine.clock().install();
    originalWebSocket = globalThis.WebSocket;
    originalOnlineDescriptor = Object.getOwnPropertyDescriptor(navigator, 'onLine');
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    authToken = 'short-lived-access-token';
    sessionChanges = new Subject<'authenticated' | 'loggedOut'>();
    MockWebSocket.instances = [];
    (globalThis as unknown as { WebSocket: typeof MockWebSocket }).WebSocket = MockWebSocket;
    service = new RealtimeService('https://api.example.test/api/v1', { getToken: () => authToken, sessionChanges$: sessionChanges } as unknown as AuthService, 'browser' as unknown as object);
  });

  afterEach(() => {
    service.disconnect();
    (globalThis as unknown as { WebSocket: typeof WebSocket }).WebSocket = originalWebSocket;
    if (originalOnlineDescriptor) Object.defineProperty(navigator, 'onLine', originalOnlineDescriptor);
    else Reflect.deleteProperty(navigator, 'onLine');
    jasmine.clock().uninstall();
  });

  it('connects with the existing access token and subscribes only once per channel', () => {
    const handler = jasmine.createSpy('handler');
    service.connect({ restaurantId: 'restaurant-a', outletId: 'outlet-a' });
    const socket = MockWebSocket.instances[0];
    expect(socket.url).toContain('wss://api.example.test/api/v1/realtime');
    expect(socket.protocols[1]).toBe('bearer.short-lived-access-token');
    const removeOne = service.subscribe('operations.orders', handler);
    const removeTwo = service.subscribe('operations.orders', jasmine.createSpy('secondHandler'));
    socket.readyState = MockWebSocket.OPEN;
    socket.onopen?.();
    expect(JSON.parse(socket.sent[0])).toEqual(jasmine.objectContaining({ type: 'subscribe', channel: 'operations.orders' }));
    socket.onmessage?.({ data: JSON.stringify({ type: 'event', version: 1, eventId: 'event-1', eventType: 'ORDER_PLACED', occurredAt: new Date().toISOString(), correlationId: 'corr-1', restaurantId: 'restaurant-a', outletId: 'outlet-a', payload: { orderId: 'order-1', status: 'PLACED' } }) });
    expect(handler).toHaveBeenCalledWith(jasmine.objectContaining({ eventId: 'event-1', eventType: 'ORDER_PLACED' }));
    removeOne();
    expect(socket.sent.length).toBe(1);
    removeTwo();
    expect(JSON.parse(socket.sent[1])).toEqual(jasmine.objectContaining({ type: 'unsubscribe', channel: 'operations.orders' }));
  });

  it('resubscribes after a bounded reconnect and pauses retries while offline', () => {
    service.connect({ restaurantId: 'restaurant-a' });
    let socket = MockWebSocket.instances[0];
    socket.readyState = MockWebSocket.OPEN;
    socket.onopen?.();
    service.subscribe('operations.orders', jasmine.createSpy('handler'));
    socket.onclose?.();
    expect(service.state()).toBe('RECONNECTING');
    jasmine.clock().tick(500);
    socket = MockWebSocket.instances[1];
    socket.readyState = MockWebSocket.OPEN;
    socket.onopen?.();
    expect(JSON.parse(socket.sent[0])).toEqual(jasmine.objectContaining({ type: 'subscribe', channel: 'operations.orders' }));
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    window.dispatchEvent(new Event('offline'));
    expect(socket.closeCode).toBe(1000);
    expect(service.state()).toBe('DISCONNECTED');
    jasmine.clock().tick(30000);
    expect(MockWebSocket.instances.length).toBe(2);
  });

  it('resolves a same-origin API base URL without breaking context selection', () => {
    service.ngOnDestroy();
    service = new RealtimeService('/api/v1', { getToken: () => authToken, sessionChanges$: sessionChanges } as unknown as AuthService, 'browser' as unknown as object);

    expect(() => service.connect({ restaurantId: 'restaurant-a' })).not.toThrow();

    const url = new URL(MockWebSocket.instances[0].url);
    expect(url.host).toBe(window.location.host);
    expect(url.protocol).toBe(window.location.protocol === 'https:' ? 'wss:' : 'ws:');
    expect(url.pathname).toBe('/api/v1/realtime');
    expect(url.searchParams.get('restaurantId')).toBe('restaurant-a');
    expect(MockWebSocket.instances[0].protocols[1]).toBe('bearer.short-lived-access-token');
  });

  it('replaces an active socket when the selected restaurant changes', () => {
    service.connect({ restaurantId: 'restaurant-a' });
    const first = MockWebSocket.instances[0];
    first.readyState = MockWebSocket.OPEN;
    first.onopen?.();
    service.connect({ restaurantId: 'restaurant-b' });
    expect(first.readyState).toBe(MockWebSocket.CLOSED);
    expect(MockWebSocket.instances).toHaveSize(2);
    expect(MockWebSocket.instances[1].url).toContain('restaurantId=restaurant-b');
    expect(service.state()).toBe('CONNECTING');
  });

  it('re-authenticates with a rotated access token on the same tenant scope', () => {
    service.connect({ restaurantId: 'restaurant-a' });
    const first = MockWebSocket.instances[0];
    first.readyState = MockWebSocket.OPEN;
    first.onopen?.();
    authToken = 'rotated-short-lived-token';
    service.connect({ restaurantId: 'restaurant-a' });
    expect(MockWebSocket.instances).toHaveSize(2);
    expect(MockWebSocket.instances[1].protocols[1]).toBe('bearer.rotated-short-lived-token');
  });

  it('closes the socket and clears subscriptions when the auth session changes', () => {
    service.connect({ restaurantId: 'restaurant-a' });
    const socket = MockWebSocket.instances[0];
    socket.readyState = MockWebSocket.OPEN;
    socket.onopen?.();
    service.subscribe('operations.orders', jasmine.createSpy('handler'));
    sessionChanges.next('loggedOut');
    expect(socket.readyState).toBe(MockWebSocket.CLOSED);
    expect(service.state()).toBe('DISCONNECTED');
  });
});
