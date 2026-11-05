import { Inject, Injectable, OnDestroy, PLATFORM_ID, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { API_BASE_URL } from '../tokens/api-base-url.token';
import { AuthService } from '../services/auth.service';
import { REALTIME_CLIENT_VERSION, REALTIME_MAX_RECONNECT_ATTEMPTS, REALTIME_PROTOCOL, REALTIME_RECONNECT_BASE_DELAY_MS, REALTIME_RECONNECT_MAX_DELAY_MS } from './realtime.constants';
import { RealtimeConnectOptions, RealtimeConnectionState, RealtimeEvent, RealtimeServerError } from './realtime.types';
import { Observable, Subject, Subscription } from 'rxjs';

type EventHandler = (event: RealtimeEvent) => void;
type RealtimeServerMessage = RealtimeEvent | RealtimeServerError | { type: string; version: number; requestId?: string; channel?: string };

@Injectable({ providedIn: 'root' })
export class RealtimeService implements OnDestroy {
  readonly state = signal<RealtimeConnectionState>('DISCONNECTED');
  readonly events$: Observable<RealtimeEvent>;
  readonly errors$: Observable<RealtimeServerError>;
  private readonly eventsSubject = new Subject<RealtimeEvent>();
  private readonly errorsSubject = new Subject<RealtimeServerError>();
  private readonly handlers = new Map<string, Set<EventHandler>>();
  private readonly activeChannels = new Set<string>();
  private socket: WebSocket | null = null;
  private activeToken: string | null = null;
  private readonly replacedSockets = new WeakSet<WebSocket>();
  private connectionOptions: RealtimeConnectOptions | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private reconnectAttempts = 0;
  private manuallyDisconnected = false;
  private onlineListener: (() => void) | undefined;
  private offlineListener: (() => void) | undefined;
  private authSubscription: Subscription | undefined;
  private readonly browser: boolean;

  constructor(@Inject(API_BASE_URL) private readonly apiBaseUrl: string, private readonly auth: AuthService, @Inject(PLATFORM_ID) platformId: object) {
    this.browser = isPlatformBrowser(platformId);
    this.events$ = this.eventsSubject.asObservable();
    this.errors$ = this.errorsSubject.asObservable();
    this.authSubscription = this.auth.sessionChanges$?.subscribe(() => this.disconnect());
  }

  connect(options: RealtimeConnectOptions): void {
    if (!this.browser) return;
    const token = this.auth.getToken();
    const sameScope = this.connectionOptions?.restaurantId === options.restaurantId && (this.connectionOptions?.outletId ?? null) === (options.outletId ?? null);
    if (sameScope && this.socket?.readyState === WebSocket.OPEN && token === this.activeToken) return;
    this.clearReconnectTimer();
    if (this.socket) {
      const replaced = this.socket;
      this.socket = null;
      this.replacedSockets.add(replaced);
      replaced.close(1000, 'Realtime scope changed');
    }
    this.connectionOptions = { ...options, clientVersion: options.clientVersion ?? REALTIME_CLIENT_VERSION };
    this.manuallyDisconnected = false;
    this.reconnectAttempts = 0;
    this.listenForNetworkChanges();
    this.openSocket(false);
  }

  disconnect(): void {
    this.manuallyDisconnected = true;
    this.connectionOptions = null;
    this.activeToken = null;
    this.clearReconnectTimer();
    this.removeNetworkListeners();
    this.activeChannels.clear();
    this.handlers.clear();
    const socket = this.socket;
    this.socket = null;
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close(1000, 'Client disconnected');
    this.state.set('DISCONNECTED');
  }

  subscribe<TPayload = Record<string, unknown>>(channel: string, handler: (event: RealtimeEvent<TPayload>) => void): () => void {
    let channelHandlers = this.handlers.get(channel);
    if (!channelHandlers) {
      channelHandlers = new Set<EventHandler>();
      this.handlers.set(channel, channelHandlers);
    }
    const shouldSend = channelHandlers.size === 0;
    channelHandlers.add(handler as EventHandler);
    if (shouldSend && this.socket?.readyState === WebSocket.OPEN) this.sendCommand({ type: 'subscribe', version: 1, requestId: this.requestId(), channel });

    return () => {
      const handlers = this.handlers.get(channel);
      if (!handlers) return;
      handlers.delete(handler as EventHandler);
      if (handlers.size === 0) {
        this.handlers.delete(channel);
        if (this.socket?.readyState === WebSocket.OPEN && this.activeChannels.delete(channel)) this.sendCommand({ type: 'unsubscribe', version: 1, requestId: this.requestId(), channel });
      }
    };
  }

  ngOnDestroy(): void {
    this.authSubscription?.unsubscribe();
    this.disconnect();
    this.eventsSubject.complete();
    this.errorsSubject.complete();
  }

  private openSocket(reconnecting: boolean): void {
    if (!this.browser || !this.connectionOptions || !navigator.onLine) {
      this.state.set('DISCONNECTED');
      return;
    }
    const token = this.auth.getToken();
    if (!token) { this.state.set('ERROR'); return; }
    this.activeToken = token;
    this.state.set(reconnecting ? 'RECONNECTING' : 'CONNECTING');
    const url = new URL(`${this.apiBaseUrl.replace(/\/$/, '')}/realtime`, window.location.origin);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    url.searchParams.set('restaurantId', this.connectionOptions.restaurantId);
    if (this.connectionOptions.outletId) url.searchParams.set('outletId', this.connectionOptions.outletId);
    if (this.connectionOptions.clientVersion) url.searchParams.set('clientVersion', this.connectionOptions.clientVersion);
    if (this.connectionOptions.correlationId) url.searchParams.set('correlationId', this.connectionOptions.correlationId);
    try {
      const socket = new WebSocket(url.toString(), [REALTIME_PROTOCOL, `bearer.${token}`]);
      this.socket = socket;
      socket.onopen = () => {
        this.reconnectAttempts = 0;
        this.state.set('CONNECTED');
        for (const channel of this.handlers.keys()) {
          this.activeChannels.add(channel);
          this.sendCommand({ type: 'subscribe', version: 1, requestId: this.requestId(), channel });
        }
      };
      socket.onmessage = (message) => this.handleMessage(message.data);
      socket.onerror = () => { if (this.state() !== 'DISCONNECTED') this.state.set('ERROR'); };
      socket.onclose = () => {
        if (this.replacedSockets.delete(socket)) return;
        if (this.socket === socket) { this.socket = null; this.activeToken = null; }
        this.activeChannels.clear();
        if (this.manuallyDisconnected || !this.connectionOptions || !navigator.onLine) { this.state.set('DISCONNECTED'); return; }
        this.scheduleReconnect();
      };
    } catch {
      this.state.set('ERROR');
      this.scheduleReconnect();
    }
  }

  private handleMessage(raw: unknown): void {
    if (typeof raw !== 'string') return;
    let message: RealtimeServerMessage;
    try { message = JSON.parse(raw) as RealtimeServerMessage; } catch { return; }
    if (message.type === 'event') {
      const event = message as RealtimeEvent;
      this.eventsSubject.next(event);
      for (const channel of this.channelsForEvent(event)) for (const handler of this.handlers.get(channel) ?? []) handler(event);
    } else if (message.type === 'error') this.errorsSubject.next(message as RealtimeServerError);
    else if (message.type === 'subscribed' && typeof message.channel === 'string') this.activeChannels.add(message.channel);
    else if (message.type === 'unsubscribed' && typeof message.channel === 'string') this.activeChannels.delete(message.channel);
  }

  private channelsForEvent(event: RealtimeEvent): string[] {
    const base = `operations.${this.domainForEvent(event.eventType)}`;
    return event.outletId ? [base, `${base}.outlet.${event.outletId}`] : [base];
  }

  private domainForEvent(eventType: string): string {
    if (eventType.startsWith('KOT_')) return 'kitchen';
    if (eventType.startsWith('PAYMENT_')) return 'payments';
    if (eventType.startsWith('INVENTORY_')) return 'inventory';
    if (eventType.startsWith('WALLET_') || eventType.startsWith('GIFT_CARD_')) return 'stored-value';
    if (eventType.startsWith('PURCHASE_ORDER_')) return 'procurement';
    if (eventType.startsWith('CUSTOMER_')) return 'customers';
    if (eventType.startsWith('LOYALTY_')) return 'loyalty';
    if (eventType.startsWith('FEEDBACK_')) return 'feedback';
    if (eventType.startsWith('CAMPAIGN_')) return 'crm';
    if (eventType.startsWith('NOTIFICATION_')) return 'notifications';
    if (eventType.startsWith('WORKFORCE_')) return 'workforce';
    return 'orders';
  }

  private sendCommand(command: object): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(command));
  }

  private requestId(): string { return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`; }

  private scheduleReconnect(): void {
    if (this.reconnectTimer || this.reconnectAttempts >= REALTIME_MAX_RECONNECT_ATTEMPTS || !this.connectionOptions) { this.state.set('ERROR'); return; }
    const delay = Math.min(REALTIME_RECONNECT_BASE_DELAY_MS * (2 ** this.reconnectAttempts), REALTIME_RECONNECT_MAX_DELAY_MS);
    this.reconnectAttempts += 1;
    this.state.set('RECONNECTING');
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      this.openSocket(true);
    }, delay);
  }

  private listenForNetworkChanges(): void {
    if (this.onlineListener || !this.browser) return;
    this.onlineListener = () => {
      if (this.connectionOptions && !this.socket && !this.reconnectTimer) { this.reconnectAttempts = 0; this.openSocket(true); }
    };
    this.offlineListener = () => {
      this.clearReconnectTimer();
      this.socket?.close(1000, 'Browser offline');
      this.state.set('DISCONNECTED');
    };
    window.addEventListener('online', this.onlineListener);
    window.addEventListener('offline', this.offlineListener);
  }

  private removeNetworkListeners(): void {
    if (this.onlineListener) window.removeEventListener('online', this.onlineListener);
    if (this.offlineListener) window.removeEventListener('offline', this.offlineListener);
    this.onlineListener = undefined;
    this.offlineListener = undefined;
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
  }
}
