import { DatabaseConfig } from './database.config';

export type AppEnvironment = 'development' | 'test' | 'staging' | 'production';

export interface AppConfig {
  serviceName: string;
  serviceVersion: string;
  buildVersion?: string;
  commitSha?: string;
  environment: AppEnvironment;
  host: string;
  port: number;
  apiPrefix: string;
  apiVersion: string;
  corsOrigin: string[];
  corsCredentials: boolean;
  jsonBodyLimit: string;
  urlEncodedBodyLimit?: string;
  swaggerEnabled: boolean;
  logLevel: string;
  auth: {
    passwordSaltRounds: number;
    accessSecret: string;
    refreshSecret: string;
    issuer: string;
    audience: string;
    accessTokenExpiresIn: string;
    refreshTokenExpiresIn: string;
  };
  initialAdminBootstrap?: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    organizationName: string;
    organizationCode: string;
  };
  database: DatabaseConfig;
  realtime?: {
    enabled: boolean;
    heartbeatIntervalMs: number;
    connectionTimeoutMs: number;
    maxConnections: number;
    maxSubscriptionsPerConnection: number;
    maxMessageBytes: number;
    maxSubscribeRequestsPerMinute: number;
  };
  redis?: {
    enabled: boolean;
    url?: string;
    host: string;
    port: number;
    username?: string;
    password?: string;
    database: number;
    connectTimeoutMs: number;
    commandTimeoutMs: number;
    reconnectLimit: number;
    idempotencyTtlMs: number;
  };
  security?: {
    trustProxy: boolean | string;
    hstsEnabled: boolean;
    contentSecurityPolicyEnabled: boolean;
    shutdownTimeoutMs: number;
    requestTimeoutMs: number;
    headersTimeoutMs: number;
    keepAliveTimeoutMs: number;
  };
  aggregatorRetryWorker?: {
    enabled: boolean;
    pollIntervalMs: number;
    batchSize: number;
  };
  rateLimits?: {
    enabled: boolean;
    login: { limit: number; windowMs: number };
    refresh: { limit: number; windowMs: number };
    passwordChange: { limit: number; windowMs: number };
    publicOrdering: { limit: number; windowMs: number };
    realtimeConnections: { limit: number; windowMs: number };
    realtimeSubscriptions: { limit: number; windowMs: number };
  };
}