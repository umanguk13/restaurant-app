import { createClient } from 'redis';
import { AppConfig } from '../../../config/app.config';
import { Logger } from 'pino';
import { RedisCommandTimeoutError, RedisUnavailableError } from './errors';
import { RedisMetrics } from './metrics';

export type RedisClient = ReturnType<typeof createClient>;
export type RedisHealthStatus = 'DISABLED' | 'READY' | 'UNAVAILABLE' | 'DEGRADED';
export interface RedisHealth { enabled: boolean; status: RedisHealthStatus; latencyMs: number | null; }

function defaults(config: AppConfig) {
  return config.redis ?? { enabled: false, host: '127.0.0.1', port: 6379, database: 0, connectTimeoutMs: 3000, commandTimeoutMs: 1000, reconnectLimit: 5 };
}

export class RedisConnectionManager {
  readonly metrics = new RedisMetrics();
  private readonly settings: ReturnType<typeof defaults>;
  private client: RedisClient | null = null;
  private state: RedisHealthStatus;
  private latencyMs: number | null = null;
  private started = false;

  constructor(config: AppConfig, private readonly logger: Logger) {
    this.settings = defaults(config);
    this.state = this.settings.enabled ? 'UNAVAILABLE' : 'DISABLED';
  }

  async start(): Promise<void> {
    if (!this.settings.enabled || this.started) return;
    this.started = true;
    const socket = {
      connectTimeout: this.settings.connectTimeoutMs,
      reconnectStrategy: (retries: number) => {
        if (retries >= this.settings.reconnectLimit) {
          this.state = 'UNAVAILABLE';
          this.logger.error({ statusEvent: 'REDIS_ERROR', code: 'RECONNECT_LIMIT' }, 'Redis reconnect limit reached');
          return new Error('Redis reconnect limit reached');
        }
        this.state = 'DEGRADED';
        const delay = Math.min(100 * (2 ** retries), 2000);
        this.logger.warn({ retry: retries + 1, delayMs: delay, statusEvent: 'REDIS_RECONNECTING' }, 'Redis reconnecting');
        return delay;
      },
    };
    this.client = createClient(this.settings.url ? { url: this.settings.url, socket, username: this.settings.username, password: this.settings.password } : {
      socket: { ...socket, host: this.settings.host, port: this.settings.port },
      username: this.settings.username,
      password: this.settings.password,
      database: this.settings.database,
    });
    this.client.on('connect', () => { this.state = 'DEGRADED'; this.logger.info({ statusEvent: 'REDIS_CONNECTED' }, 'Redis transport connected'); });
    this.client.on('ready', () => { this.state = 'READY'; this.logger.info({ statusEvent: 'REDIS_READY' }, 'Redis ready'); });
    this.client.on('reconnecting', () => { this.state = 'DEGRADED'; this.logger.warn({ statusEvent: 'REDIS_RECONNECTING' }, 'Redis reconnecting'); });
    this.client.on('end', () => { if (this.settings.enabled) this.state = 'UNAVAILABLE'; this.logger.warn({ statusEvent: 'REDIS_DISCONNECTED' }, 'Redis disconnected'); });
    this.client.on('error', (error) => { this.state = 'DEGRADED'; this.metrics.increment('commandErrors'); this.logger.error({ errorCode: typeof error === 'object' && 'code' in error ? String(error.code) : 'REDIS_ERROR', statusEvent: 'REDIS_ERROR' }, 'Redis client error'); });
    try {
      await this.client.connect();
      await this.ping();
    } catch {
      this.state = 'UNAVAILABLE';
      this.logger.error({ statusEvent: 'REDIS_ERROR', code: 'INITIAL_CONNECT_FAILED' }, 'Redis unavailable during startup; application will continue in degraded mode');
    }
  }

  health(): RedisHealth { return { enabled: this.settings.enabled, status: this.settings.enabled ? this.state : 'DISABLED', latencyMs: this.settings.enabled ? this.latencyMs : null }; }
  metricsSnapshot(): ReturnType<RedisMetrics['snapshot']> { return this.metrics.snapshot(this.state === 'READY' ? 1 : 0); }
  logEvent(statusEvent: string): void { this.logger.debug({ statusEvent }, statusEvent); }

  async execute<T>(command: string, action: (client: RedisClient) => Promise<T>): Promise<T> {
    if (!this.settings.enabled || !this.client?.isReady) throw new RedisUnavailableError();
    const startedAt = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<never>((_resolve, reject) => { timer = setTimeout(() => reject(new RedisCommandTimeoutError(command)), this.settings.commandTimeoutMs); });
      const result = await Promise.race([action(this.client), timeout]);
      this.state = 'READY';
      return result;
    } catch (error) {
      this.metrics.increment('commandErrors');
      if (error instanceof RedisUnavailableError) this.state = 'DEGRADED';
      this.logger.error({ command, errorCode: error instanceof RedisUnavailableError ? error.code : 'REDIS_COMMAND_FAILED', statusEvent: 'REDIS_COMMAND_FAILED' }, 'Redis command failed');
      throw error instanceof RedisUnavailableError ? error : new RedisUnavailableError(`Redis ${command} command failed.`);
    } finally {
      if (timer) clearTimeout(timer);
      this.latencyMs = Date.now() - startedAt;
    }
  }

  private async ping(): Promise<void> {
    if (!this.client) return;
    const startedAt = Date.now();
    try { await this.client.ping(); this.latencyMs = Date.now() - startedAt; this.state = 'READY'; }
    catch { this.state = 'UNAVAILABLE'; throw new RedisUnavailableError(); }
  }

  async close(): Promise<void> {
    if (!this.client) return;
    const client = this.client;
    this.client = null;
    this.started = false;
    try { if (client.isOpen) await client.close(); }
    catch { client.destroy(); }
    this.state = this.settings.enabled ? 'UNAVAILABLE' : 'DISABLED';
  }
}
