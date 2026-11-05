export type RealtimeConnectionState = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'RECONNECTING' | 'ERROR';

export interface RealtimeConnectOptions {
  restaurantId: string;
  outletId?: string | null;
  clientVersion?: string | null;
  correlationId?: string | null;
}

export interface RealtimeEvent<TPayload = Record<string, unknown>> {
  type: 'event';
  version: 1;
  eventId: string;
  eventType: string;
  occurredAt: string;
  correlationId: string;
  restaurantId: string;
  outletId: string | null;
  payload: TPayload;
}

export interface RealtimeServerError {
  type: 'error';
  version: 1;
  requestId: string | null;
  code: string;
  message: string;
}
