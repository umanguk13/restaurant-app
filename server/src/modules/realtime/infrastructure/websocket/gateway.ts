import { randomUUID } from 'crypto';
import http, { IncomingMessage, Server as HttpServer } from 'http';
import { isIP } from 'net';
import proxyAddress = require('proxy-addr');
import { URL } from 'url';
import { Duplex } from 'stream';
import { Logger } from 'pino';
import WebSocket, { RawData, WebSocketServer } from 'ws';
import { AppConfig } from '../../../../config/app.config';
import { DatabaseManager } from '../../../../infrastructure/database/sequelize';
import { createAuthorizationService } from '../../../authorization/application/use-cases';
import { AuthorizationScopeRef } from '../../../authorization/domain/scope';
import { SequelizeRolePermissionRepository, SequelizeUserRoleAssignmentRepository } from '../../../access/infrastructure/repositories';
import { SequelizeAuthUserRepository, SequelizeSessionRepository } from '../../../auth/infrastructure/repositories';
import { createTokenService } from '../../../auth/infrastructure/token-service';
import { SequelizeOrganizationRepository, SequelizeOutletRepository, SequelizeRestaurantRepository, SequelizeWorkspaceRepository } from '../../../tenancy/infrastructure/repositories';
import { IntegrationEventPublisher, IntegrationEventSubscriber } from '../../../integration/application/dispatcher';
import { DomainEvent, eventCatalog } from '../../../integration/domain/events';
import { ChannelDefinition, eventChannelMappings, resolveChannel, sanitizeEventPayload } from '../../domain/channels/registry';
import { clientMessageSchema, errorMessage, RealtimeCommand } from '../../domain/messages/protocol';
import { RateLimitService } from '../../../../infrastructure/redis/contracts';

const realtimeProtocol = 'restaurant-realtime.v1';
const correlationPattern = /^[A-Za-z0-9._:-]{1,128}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface ConnectionContext {
  connectionId: string;
  userId: string;
  sessionId: string;
  organizationId: string;
  workspaceId: string;
  restaurantId: string;
  outletId: string | null;
  authenticatedAt: string;
  lastHeartbeatAt: number;
  tokenExpiresAt: number;
  subscribedChannels: Set<string>;
  roles: string[];
  capabilities: Set<string>;
  clientVersion: string | null;
  correlationId: string;
}

interface ConnectionState { socket: WebSocket; context: ConnectionContext; alive: boolean; subscribeTimes: number[]; messageQueue: Promise<void>; }
export interface RealtimeDiagnostics { enabled: boolean; activeConnections: number; totalConnections: number; rejectedConnections: number; activeSubscriptions: number; deliveredEvents: number; failedDeliveries: number; heartbeatTimeouts: number; unauthorizedSubscriptionAttempts: number; }
interface RealtimeGatewayOptions { config: AppConfig; databaseManager: DatabaseManager; publisher: IntegrationEventPublisher & IntegrationEventSubscriber; logger: Logger; rateLimitService?: RateLimitService; }

function configValues(config: AppConfig) {
  return config.realtime ?? { enabled: true, heartbeatIntervalMs: 25000, connectionTimeoutMs: 60000, maxConnections: 1000, maxSubscriptionsPerConnection: 20, maxMessageBytes: 8192, maxSubscribeRequestsPerMinute: 30 };
}

function writeUpgradeError(socket: Duplex, status: number, reason: string): void {
  const body = `${reason}\n`;
  socket.end(`HTTP/1.1 ${status} ${http.STATUS_CODES[status] ?? 'Error'}\r\nConnection: close\r\nContent-Type: text/plain\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
}

function rawMessageBuffer(data: RawData): Buffer {
  if (Buffer.isBuffer(data)) return data;
  if (Array.isArray(data)) return Buffer.concat(data);
  return Buffer.from(data);
}

function validCorrelationId(value: string | null): string | null { return value && correlationPattern.test(value) ? value : null; }
export function connectionRateLimitIdentity(request: IncomingMessage, trustProxy: boolean | string): string {
  if (!trustProxy) return request.socket.remoteAddress ?? 'unknown';
  if (trustProxy === true) {
    const forwarded = request.headers['x-forwarded-for'];
    const candidate = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : undefined;
    return candidate && isIP(candidate) ? candidate : request.socket.remoteAddress ?? 'unknown';
  }
  try { return proxyAddress(request, proxyAddress.compile(trustProxy)); }
  catch { return request.socket.remoteAddress ?? 'unknown'; }
}

export class RealtimeGateway {
  private readonly settings: ReturnType<typeof configValues>;
  private readonly webSockets: WebSocketServer;
  private readonly connections = new Map<WebSocket, ConnectionState>();
  private readonly listeners: Array<() => void> = [];
  private heartbeat: NodeJS.Timeout | undefined;
  private heartbeatRunning = false;
  private server: HttpServer | undefined;
  private pendingUpgrades = 0;
  private totalConnections = 0;
  private rejectedConnections = 0;
  private deliveredEvents = 0;
  private failedDeliveries = 0;
  private heartbeatTimeouts = 0;
  private unauthorizedSubscriptionAttempts = 0;
  private readonly tokenService;
  private readonly users = new SequelizeAuthUserRepository();
  private readonly sessions = new SequelizeSessionRepository();
  private readonly assignments = new SequelizeUserRoleAssignmentRepository();
  private readonly authorization;
  private readonly organizations = new SequelizeOrganizationRepository();
  private readonly workspaces = new SequelizeWorkspaceRepository();
  private readonly restaurants = new SequelizeRestaurantRepository();
  private readonly outlets = new SequelizeOutletRepository();

  constructor(private readonly options: RealtimeGatewayOptions) {
    this.settings = configValues(options.config);
    this.tokenService = createTokenService({ accessSecret: options.config.auth.accessSecret, issuer: options.config.auth.issuer, audience: options.config.auth.audience, accessTokenExpiresIn: options.config.auth.accessTokenExpiresIn });
    this.authorization = createAuthorizationService({ users: this.users, assignments: this.assignments, rolePermissions: new SequelizeRolePermissionRepository(), organizations: this.organizations, workspaces: this.workspaces, restaurants: this.restaurants, outlets: this.outlets });
    this.webSockets = new WebSocketServer({ noServer: true, maxPayload: this.settings.maxMessageBytes, handleProtocols: (protocols) => protocols.has(realtimeProtocol) ? realtimeProtocol : false });
    for (const definition of eventCatalog) {
      if (eventChannelMappings[definition.eventType]) {
        this.listeners.push(this.options.publisher.subscribe(definition.eventType, `realtime.gateway.${definition.eventType}`, (event) => this.deliver(event)));
      }
    }
  }

  attach(server: HttpServer): void {
    if (this.server) throw new Error('Realtime gateway is already attached to an HTTP server.');
    this.server = server;
    server.on('upgrade', this.handleUpgrade);
    this.heartbeat = setInterval(() => { void this.heartbeatConnections(); }, this.settings.heartbeatIntervalMs);
    this.heartbeat.unref();
  }

  diagnostics(): RealtimeDiagnostics {
    let activeSubscriptions = 0;
    for (const state of this.connections.values()) activeSubscriptions += state.context.subscribedChannels.size;
    return { enabled: this.settings.enabled, activeConnections: this.connections.size, totalConnections: this.totalConnections, rejectedConnections: this.rejectedConnections, activeSubscriptions, deliveredEvents: this.deliveredEvents, failedDeliveries: this.failedDeliveries, heartbeatTimeouts: this.heartbeatTimeouts, unauthorizedSubscriptionAttempts: this.unauthorizedSubscriptionAttempts };
  }

  async close(): Promise<void> {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = undefined;
    if (this.server) this.server.off('upgrade', this.handleUpgrade);
    this.server = undefined;
    for (const unsubscribe of this.listeners.splice(0)) unsubscribe();
    const sockets = [...this.connections.values()].map((state) => state.socket);
    for (const socket of sockets) socket.close(1001, 'Server shutting down');
    const forceClose = setTimeout(() => sockets.forEach((socket) => socket.terminate()), 1000);
    forceClose.unref();
    await new Promise<void>((resolve) => this.webSockets.close(() => resolve()));
  }

  private readonly handleUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer): void => {
    let url: URL;
    try { url = new URL(request.url ?? '/', 'http://localhost'); } catch { writeUpgradeError(socket, 400, 'Invalid WebSocket request'); return; }
    const endpoint = `${this.options.config.apiPrefix}/${this.options.config.apiVersion}/realtime`;
    if (url.pathname !== endpoint) { writeUpgradeError(socket, 404, 'WebSocket endpoint not found'); return; }
    if (!this.settings.enabled) { writeUpgradeError(socket, 503, 'Realtime is disabled'); return; }
    const origin = request.headers.origin;
    if (origin && !this.options.config.corsOrigin.includes(origin)) { this.reject(socket, 403, 'Forbidden origin'); return; }
    if (this.connections.size + this.pendingUpgrades >= this.settings.maxConnections) { this.reject(socket, 503, 'Connection limit reached'); return; }
    const protocolList = String(request.headers['sec-websocket-protocol'] ?? '').split(',').map((value) => value.trim()).filter(Boolean);
    const tokenProtocol = protocolList.find((value) => value.startsWith('bearer.'));
    const token = tokenProtocol?.slice('bearer.'.length);
    if (!protocolList.includes(realtimeProtocol) || !token || token.length > 4096) { this.reject(socket, 401, 'Authentication required'); return; }
    this.pendingUpgrades += 1;
    const authenticate = () => this.authenticateAndUpgrade(request, socket, head, url, token).finally(() => { this.pendingUpgrades = Math.max(0, this.pendingUpgrades - 1); });
    if (this.options.config.rateLimits?.enabled && this.options.rateLimitService) {
      const limit = this.options.config.rateLimits?.realtimeConnections ?? { limit: 20, windowMs: 60000 };
      const identity = connectionRateLimitIdentity(request, this.options.config.security?.trustProxy ?? false);
      void this.options.rateLimitService.check('realtime-connection', identity, limit.limit, limit.windowMs).then((result) => {
        if (!result.allowed) { this.reject(socket, 429, 'Connection rate limit exceeded'); this.pendingUpgrades = Math.max(0, this.pendingUpgrades - 1); return; }
        void authenticate();
      }).catch(() => { this.reject(socket, 429, 'Connection rate limit unavailable'); this.pendingUpgrades = Math.max(0, this.pendingUpgrades - 1); });
    } else void authenticate();
  };

  private reject(socket: Duplex, status: number, reason: string): void {
    this.rejectedConnections += 1;
    this.options.logger.warn({ status, reason, statusEvent: 'WEBSOCKET_REJECTED' }, 'Realtime connection rejected');
    writeUpgradeError(socket, status, reason);
  }

  private async authenticateAndUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer, url: URL, token: string): Promise<void> {
    try {
      const payload = await this.tokenService.verifyAccessToken(token);
      if (payload.expiresAt.getTime() <= Date.now()) { this.reject(socket, 401, 'Authentication required'); return; }
      const [session, user] = await Promise.all([this.sessions.findById(payload.sessionId), this.users.findByIdForAuth(payload.userId)]);
      if (!session || session.status !== 'ACTIVE' || session.expiresAt.getTime() <= Date.now() || session.organizationId !== payload.organizationId || session.userId !== payload.userId || !user || user.status !== 'ACTIVE' || user.organizationId !== payload.organizationId) { this.reject(socket, 401, 'Authentication required'); return; }
      const identity = {
        userId: payload.userId,
        organizationId: payload.organizationId,
        sessionId: payload.sessionId,
        status: 'ACTIVE' as const,
        issuedAt: new Date(),
        expiresAt: new Date(payload.expiresAt.getTime()),
      };
      const context = await this.resolveTenantContext(url, payload.userId, payload.sessionId, payload.organizationId, payload.expiresAt.getTime());
      if (!context) { this.reject(socket, 403, 'Requested tenant scope is not available'); return; }
      const scopeRef: AuthorizationScopeRef = context.outletId
        ? { scopeType: 'OUTLET', scopeId: context.outletId }
        : { scopeType: 'RESTAURANT', scopeId: context.restaurantId };
      if (!await this.authorization.hasEffectiveAssignmentInScope(identity, scopeRef)) {
        this.reject(socket, 403, 'Requested tenant scope is not authorized');
        return;
      }
      const presentedTenantHeaders = [
        ['x-organization-id', context.organizationId], ['x-workspace-id', context.workspaceId], ['x-restaurant-id', context.restaurantId],
      ] as const;
      if (presentedTenantHeaders.some(([header, value]) => request.headers[header] !== undefined && request.headers[header] !== value)) { this.reject(socket, 403, 'Tenant context mismatch'); return; }
      const outletHeader = request.headers['x-outlet-id'];
      if (outletHeader !== undefined && outletHeader !== context.outletId) { this.reject(socket, 403, 'Tenant context mismatch'); return; }
      const assignments = await this.assignments.listByUser(payload.userId);
      context.roles = [...new Set(assignments.filter((entry) => entry.role.status === 'ACTIVE').map((entry) => entry.role.code))];
      this.webSockets.handleUpgrade(request, socket, head, (webSocket) => this.onConnected(webSocket, request, context));
    } catch {
      if (!socket.destroyed) this.reject(socket, 401, 'Authentication required');
    }
  }

  private async resolveTenantContext(url: URL, userId: string, sessionId: string, organizationId: string, tokenExpiresAt: number): Promise<ConnectionContext | null> {
    const requestedRestaurantId = url.searchParams.get('restaurantId');
    const requestedOutletId = url.searchParams.get('outletId');
    if (!requestedRestaurantId || !uuidPattern.test(requestedRestaurantId) || (requestedOutletId && !uuidPattern.test(requestedOutletId))) return null;
    const restaurant = await this.restaurants.findById(requestedRestaurantId);
    if (!restaurant) return null;
    const workspace = await this.workspaces.findById(restaurant.workspaceId);
    if (!workspace || workspace.organizationId !== organizationId) return null;
    let outletId: string | null = null;
    if (requestedOutletId) {
      const outlet = await this.outlets.findById(requestedOutletId);
      if (!outlet || outlet.restaurantId !== restaurant.id) return null;
      outletId = outlet.id;
    }
    const requestedOrganizationId = url.searchParams.get('organizationId');
    const requestedWorkspaceId = url.searchParams.get('workspaceId');
    if ((requestedOrganizationId && requestedOrganizationId !== organizationId) || (requestedWorkspaceId && requestedWorkspaceId !== workspace.id)) return null;
    return {
      connectionId: randomUUID(), userId, sessionId, organizationId, workspaceId: workspace.id, restaurantId: restaurant.id, outletId,
      authenticatedAt: new Date().toISOString(), lastHeartbeatAt: Date.now(), tokenExpiresAt, subscribedChannels: new Set(),
      roles: [], capabilities: new Set(),
      clientVersion: url.searchParams.get('clientVersion')?.slice(0, 64) ?? null,
      correlationId: validCorrelationId(url.searchParams.get('correlationId')) ?? randomUUID(),
    };
  }

  private onConnected(socket: WebSocket, request: IncomingMessage, context: ConnectionContext): void {
    const state: ConnectionState = { socket, context, alive: true, subscribeTimes: [], messageQueue: Promise.resolve() };
    this.connections.set(socket, state);
    this.totalConnections += 1;
    this.options.logger.info({ connectionId: context.connectionId, userId: context.userId, restaurantId: context.restaurantId, outletId: context.outletId, correlationId: context.correlationId, statusEvent: 'WEBSOCKET_CONNECTED' }, 'Realtime connection established');
    this.options.logger.info({ connectionId: context.connectionId, userId: context.userId, restaurantId: context.restaurantId, outletId: context.outletId, correlationId: context.correlationId, statusEvent: 'WEBSOCKET_AUTHENTICATED' }, 'Realtime connection authenticated');
    socket.on('pong', () => { state.alive = true; context.lastHeartbeatAt = Date.now(); });
    socket.on('message', (data, isBinary) => {
      state.messageQueue = state.messageQueue.then(() => this.handleMessage(state, data, isBinary)).catch(() => {
        this.options.logger.warn({ connectionId: context.connectionId, userId: context.userId, restaurantId: context.restaurantId, correlationId: context.correlationId, errorCode: 'MESSAGE_PROCESSING_FAILED' }, 'Realtime message processing failed');
        this.sendError(state, null, 'MESSAGE_PROCESSING_FAILED', 'Message could not be processed.');
      });
    });
    socket.on('close', (code) => this.removeConnection(state, 'client_closed', code));
    socket.on('error', (error) => { this.options.logger.warn({ connectionId: context.connectionId, errorCode: 'SOCKET_ERROR' }, 'Realtime socket error'); this.removeConnection(state, 'socket_error'); });
  }

  private async handleMessage(state: ConnectionState, data: RawData, isBinary: boolean): Promise<void> {
    if (isBinary) { this.sendError(state, null, 'INVALID_MESSAGE', 'Binary messages are not supported.'); return; }
    const buffer = rawMessageBuffer(data);
    if (buffer.byteLength > this.settings.maxMessageBytes) { this.sendError(state, null, 'MESSAGE_TOO_LARGE', 'Message exceeds the configured limit.'); state.socket.close(1009, 'Message too large'); return; }
    let parsed: unknown;
    try { parsed = JSON.parse(buffer.toString('utf8')); } catch { this.sendError(state, null, 'MALFORMED_MESSAGE', 'Message must be valid JSON.'); return; }
    const validation = clientMessageSchema.validate(parsed, { abortEarly: false, convert: false });
    if (validation.error) {
      const requestId = typeof parsed === 'object' && parsed !== null && 'requestId' in parsed && typeof (parsed as { requestId?: unknown }).requestId === 'string' ? (parsed as { requestId: string }).requestId : null;
      this.sendError(state, requestId, 'INVALID_MESSAGE', 'Message does not match the supported v1 protocol.');
      return;
    }
    const command = validation.value as RealtimeCommand;
    if (Date.now() >= state.context.tokenExpiresAt) { this.sendError(state, command.requestId, 'AUTHENTICATION_EXPIRED', 'Reconnect with a valid access token.'); state.socket.close(1008, 'Authentication expired'); return; }
    if (command.type === 'ping') { this.send(state, { type: 'pong', version: 1, requestId: command.requestId }); return; }
    if (command.type === 'subscribe') await this.subscribe(state, command);
    else this.unsubscribe(state, command);
  }

  private async subscribe(state: ConnectionState, command: Extract<RealtimeCommand, { type: 'subscribe' }>): Promise<void> {
    const now = Date.now();
    state.subscribeTimes = state.subscribeTimes.filter((timestamp) => now - timestamp < 60000);
    if (state.subscribeTimes.length >= this.settings.maxSubscribeRequestsPerMinute) { this.sendError(state, command.requestId, 'RATE_LIMITED', 'Too many subscription requests.'); return; }
    state.subscribeTimes.push(now);
    if (this.options.config.rateLimits?.enabled && this.options.rateLimitService) {
      const limit = this.options.config.rateLimits?.realtimeSubscriptions ?? { limit: 30, windowMs: 60000 };
      const rate = await this.options.rateLimitService.check('realtime-subscription', state.context.userId, limit.limit, limit.windowMs);
      if (!rate.allowed) { this.sendError(state, command.requestId, 'RATE_LIMITED', 'Too many subscription requests.'); return; }
    }
    const resolved = resolveChannel(command.channel);
    if (!resolved) { this.sendError(state, command.requestId, 'INVALID_CHANNEL', 'Channel is not registered.'); return; }
    if (resolved.outletId && state.context.outletId && resolved.outletId !== state.context.outletId) { this.unauthorizedSubscriptionAttempts += 1; this.sendError(state, command.requestId, 'FORBIDDEN', 'Subscription is not authorized.'); return; }
    const targetOutletId = resolved.outletId ?? state.context.outletId;
    if (resolved.outletId) {
      const outlet = await this.outlets.findById(resolved.outletId);
      if (!outlet || outlet.restaurantId !== state.context.restaurantId) {
        this.unauthorizedSubscriptionAttempts += 1;
        this.sendError(state, command.requestId, 'FORBIDDEN', 'Subscription is not authorized.');
        return;
      }
    }
    if (state.context.subscribedChannels.has(command.channel)) {
      this.send(state, { type: 'subscribed', version: 1, requestId: command.requestId, channel: command.channel, alreadySubscribed: true });
      return;
    }
    if (state.context.subscribedChannels.size >= this.settings.maxSubscriptionsPerConnection) { this.sendError(state, command.requestId, 'SUBSCRIPTION_LIMIT', 'Subscription limit reached.'); return; }
    const scopeType = targetOutletId ? 'OUTLET' : 'RESTAURANT';
    const scopeRef: AuthorizationScopeRef = { scopeType, scopeId: targetOutletId ?? state.context.restaurantId };
    const result = await this.authorization.can({ userId: state.context.userId, organizationId: state.context.organizationId, sessionId: state.context.sessionId, status: 'ACTIVE', issuedAt: new Date(state.context.authenticatedAt), expiresAt: new Date(state.context.tokenExpiresAt) }, { domain: resolved.definition.capabilityDomain, action: 'READ', scope: scopeType }, scopeRef);
    if (!result.allowed) {
      this.unauthorizedSubscriptionAttempts += 1;
      this.options.logger.warn({ connectionId: state.context.connectionId, userId: state.context.userId, restaurantId: state.context.restaurantId, outletId: targetOutletId, channel: command.channel, correlationId: state.context.correlationId, reason: result.denialReason, statusEvent: 'WEBSOCKET_REJECTED' }, 'Realtime subscription denied');
      this.sendError(state, command.requestId, 'FORBIDDEN', 'Subscription is not authorized.');
      return;
    }
    state.context.capabilities.add(result.capabilityCode);
    state.context.subscribedChannels.add(command.channel);
    this.options.logger.info({ connectionId: state.context.connectionId, userId: state.context.userId, restaurantId: state.context.restaurantId, outletId: targetOutletId, channel: command.channel, correlationId: state.context.correlationId, statusEvent: 'WEBSOCKET_SUBSCRIBED' }, 'Realtime channel subscribed');
    this.send(state, { type: 'subscribed', version: 1, requestId: command.requestId, channel: command.channel, alreadySubscribed: false });
  }

  private unsubscribe(state: ConnectionState, command: Extract<RealtimeCommand, { type: 'unsubscribe' }>): void {
    if (!resolveChannel(command.channel)) { this.sendError(state, command.requestId, 'INVALID_CHANNEL', 'Channel is not registered.'); return; }
    if (!state.context.subscribedChannels.delete(command.channel)) { this.sendError(state, command.requestId, 'NOT_SUBSCRIBED', 'Connection does not own this subscription.'); return; }
    this.options.logger.info({ connectionId: state.context.connectionId, userId: state.context.userId, restaurantId: state.context.restaurantId, channel: command.channel, correlationId: state.context.correlationId, statusEvent: 'WEBSOCKET_UNSUBSCRIBED' }, 'Realtime channel unsubscribed');
    this.send(state, { type: 'unsubscribed', version: 1, requestId: command.requestId, channel: command.channel });
  }

  private deliver(event: DomainEvent): void {
    const mapping = eventChannelMappings[event.eventType];
    if (!mapping) return;
    const eventOutletId = typeof event.payload['outletId'] === 'string' ? event.payload['outletId'] : event.context.outletId;
    const privateUserId = mapping.privateTargetField ? event.payload[mapping.privateTargetField] : null;
    const message = {
      type: 'event', version: 1, eventId: event.eventId, eventType: event.eventType, occurredAt: event.occurredAt,
      correlationId: event.context.correlationId, restaurantId: event.context.restaurantId, outletId: eventOutletId,
      payload: sanitizeEventPayload(event.eventType, event.payload),
    };
    const delivered = new Set<WebSocket>();
    for (const state of this.connections.values()) {
      if (state.socket.readyState !== WebSocket.OPEN || state.context.tokenExpiresAt <= Date.now()) continue;
      if (state.context.organizationId !== event.context.organizationId || state.context.workspaceId !== event.context.workspaceId || state.context.restaurantId !== event.context.restaurantId) continue;
      if (mapping.privateTargetField && privateUserId !== state.context.userId) continue;
      for (const channel of state.context.subscribedChannels) {
        const resolved = resolveChannel(channel);
        if (!resolved || resolved.definition.channel !== mapping.channel || (resolved.outletId && resolved.outletId !== eventOutletId)) continue;
        if (state.context.outletId && state.context.outletId !== eventOutletId) continue;
        if (delivered.has(state.socket)) break;
        this.send(state, message, () => {
          this.deliveredEvents += 1;
          this.options.logger.info({ connectionId: state.context.connectionId, userId: state.context.userId, restaurantId: state.context.restaurantId, outletId: eventOutletId, channel, eventId: event.eventId, eventType: event.eventType, correlationId: event.context.correlationId, statusEvent: 'WEBSOCKET_EVENT_DELIVERED' }, 'Realtime event delivered');
        });
        delivered.add(state.socket);
        break;
      }
    }
  }

  private send(state: ConnectionState, value: unknown, onSent?: () => void): void {
    if (state.socket.readyState !== WebSocket.OPEN) return;
    try {
      state.socket.send(JSON.stringify(value), (error) => {
        if (!error) { onSent?.(); return; }
        this.failedDeliveries += 1;
        this.options.logger.warn({ connectionId: state.context.connectionId, restaurantId: state.context.restaurantId, correlationId: state.context.correlationId, errorCode: 'DELIVERY_FAILED', statusEvent: 'WEBSOCKET_DELIVERY_FAILED' }, 'Realtime event delivery failed');
        state.socket.terminate();
      });
    } catch {
      this.failedDeliveries += 1;
      this.options.logger.warn({ connectionId: state.context.connectionId, restaurantId: state.context.restaurantId, correlationId: state.context.correlationId, errorCode: 'DELIVERY_FAILED', statusEvent: 'WEBSOCKET_DELIVERY_FAILED' }, 'Realtime event delivery failed');
      state.socket.terminate();
    }
  }

  private sendError(state: ConnectionState, requestId: string | null, code: string, message: string): void { this.send(state, errorMessage(requestId, code, message)); }

  private async heartbeatConnections(): Promise<void> {
    if (this.heartbeatRunning) return;
    this.heartbeatRunning = true;
    const now = Date.now();
    try {
      await Promise.all([...this.connections.values()].map(async (state) => {
        if (now - state.context.lastHeartbeatAt > this.settings.connectionTimeoutMs || !state.alive) {
          this.heartbeatTimeouts += 1;
          this.options.logger.warn({ connectionId: state.context.connectionId, userId: state.context.userId, restaurantId: state.context.restaurantId, outletId: state.context.outletId, correlationId: state.context.correlationId, statusEvent: 'WEBSOCKET_HEARTBEAT_TIMEOUT' }, 'Realtime heartbeat timed out');
          state.socket.terminate();
          this.removeConnection(state, 'heartbeat_timeout');
          return;
        }
        if (state.context.tokenExpiresAt <= now) { state.socket.close(1008, 'Authentication expired'); return; }
        try {
          const [session, user] = await Promise.all([this.sessions.findById(state.context.sessionId), this.users.findByIdForAuth(state.context.userId)]);
          if (!session || session.status !== 'ACTIVE' || session.expiresAt.getTime() <= now || !user || user.status !== 'ACTIVE' || user.organizationId !== state.context.organizationId) {
            this.options.logger.warn({ connectionId: state.context.connectionId, userId: state.context.userId, restaurantId: state.context.restaurantId, correlationId: state.context.correlationId, reason: 'session_or_user_inactive', statusEvent: 'WEBSOCKET_REJECTED' }, 'Realtime authentication context expired');
            state.socket.close(1008, 'Authentication context expired');
            return;
          }
        } catch {
          state.socket.close(1011, 'Authentication check failed');
          return;
        }
        if (state.socket.readyState !== WebSocket.OPEN) return;
        state.alive = false;
        state.socket.ping();
      }));
    } finally {
      this.heartbeatRunning = false;
    }
  }

  private removeConnection(state: ConnectionState, reason: string, code?: number): void {
    if (!this.connections.delete(state.socket)) return;
    state.context.subscribedChannels.clear();
    this.options.logger.info({ connectionId: state.context.connectionId, userId: state.context.userId, restaurantId: state.context.restaurantId, outletId: state.context.outletId, correlationId: state.context.correlationId, reason, code, statusEvent: 'WEBSOCKET_DISCONNECTED' }, 'Realtime connection closed');
  }
}

export function createRealtimeGateway(options: RealtimeGatewayOptions): RealtimeGateway { return new RealtimeGateway(options); }
