import Joi from 'joi';
import { isIP } from 'net';
import { AppConfig } from './app.config';
import { createDatabaseConfig } from './database.config';

const schema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'staging', 'production').default('development'),
  HOST: Joi.string().default('0.0.0.0'),
  PORT: Joi.number().port().default(3000),
  API_PREFIX: Joi.string().pattern(/^\/[A-Za-z0-9/_-]*$/).default('/api'),
  API_VERSION: Joi.string().pattern(/^[A-Za-z0-9._-]+$/).default('v1'),
  APP_NAME: Joi.string().optional(),
  APP_VERSION: Joi.string().optional(),
  BUILD_VERSION: Joi.string().allow('').optional(),
  COMMIT_SHA: Joi.string().allow('').optional(),
  SERVICE_NAME: Joi.string().default('restaurant-api'),
  SERVICE_VERSION: Joi.string().default('1.0.0'),
  CORS_ALLOWED_ORIGINS: Joi.string().allow('').optional(),
  CORS_ORIGIN: Joi.string().allow('').optional(),
  CORS_CREDENTIALS: Joi.string().valid('true', 'false').default('true'),
  JSON_BODY_LIMIT: Joi.string().pattern(/^\d+(?:b|kb|mb)$/i).default('1mb'),
  URL_ENCODED_BODY_LIMIT: Joi.string().pattern(/^\d+(?:b|kb|mb)$/i).default('1mb'),
  OPENAPI_ENABLED: Joi.string().valid('true', 'false').optional(),
  SWAGGER_ENABLED: Joi.string().valid('true', 'false').optional(),
  LOG_LEVEL: Joi.string().valid('fatal', 'error', 'warn', 'info', 'debug', 'silent').default('info'),
  PASSWORD_SALT_ROUNDS: Joi.number().integer().min(10).max(15).default(12),
  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  JWT_REFRESH_SECRET: Joi.string().min(32).required(),
  JWT_ISSUER: Joi.string().default('restaurant-api'),
  JWT_AUDIENCE: Joi.string().default('restaurant-web'),
  JWT_ACCESS_EXPIRES_IN: Joi.string().pattern(/^\d+[smhd]$/).default('15m'),
  JWT_REFRESH_EXPIRES_IN: Joi.string().pattern(/^\d+[smhd]$/).default('30d'),
  INITIAL_ADMIN_EMAIL: Joi.string().trim().email().max(255).allow('').optional(),
  INITIAL_ADMIN_PASSWORD: Joi.string().min(12).allow('').optional(),
  INITIAL_ADMIN_FIRST_NAME: Joi.string().trim().max(120).allow('').optional(),
  INITIAL_ADMIN_LAST_NAME: Joi.string().trim().max(120).allow('').optional(),
  INITIAL_ADMIN_ORGANIZATION_NAME: Joi.string().trim().max(200).allow('').optional(),
  INITIAL_ADMIN_ORGANIZATION_CODE: Joi.string().trim().pattern(/^[A-Za-z0-9_-]{1,80}$/).allow('').optional(),
  DATABASE_URL: Joi.string().uri({ scheme: ['postgres', 'postgresql'] }).allow('').optional(),
  DB_HOST: Joi.string().allow('').optional(),
  DB_PORT: Joi.number().port().optional(),
  DB_NAME: Joi.string().allow('').optional(),
  DB_USER: Joi.string().allow('').optional(),
  DB_PASSWORD: Joi.string().allow('').optional(),
  DB_POOL_MAX: Joi.number().integer().positive().default(20),
  DB_POOL_MIN: Joi.number().integer().min(0).default(0),
  DB_IDLE_TIMEOUT: Joi.number().integer().positive().default(30000),
  DB_CONNECTION_TIMEOUT: Joi.number().integer().positive().default(2000),
  DB_SSL: Joi.string().valid('true', 'false').default('false'),
  DB_SSL_REJECT_UNAUTHORIZED: Joi.string().valid('true', 'false').default('true'),
  DB_LOG_SQL: Joi.string().valid('true', 'false').default('false'),
  TRUST_PROXY: Joi.string().allow('').default('false'),
  HSTS_ENABLED: Joi.string().valid('true', 'false').optional(),
  CONTENT_SECURITY_POLICY_ENABLED: Joi.string().valid('true', 'false').default('true'),
  SHUTDOWN_TIMEOUT_MS: Joi.number().integer().min(1000).default(15000),
  HTTP_REQUEST_TIMEOUT_MS: Joi.number().integer().min(1000).default(30000),
  HTTP_HEADERS_TIMEOUT_MS: Joi.number().integer().min(1000).default(15000),
  HTTP_KEEP_ALIVE_TIMEOUT_MS: Joi.number().integer().min(1000).default(5000),
  LOGIN_RATE_LIMIT: Joi.number().integer().min(1).default(10),
  LOGIN_RATE_WINDOW_MS: Joi.number().integer().min(1000).default(60000),
  REFRESH_RATE_LIMIT: Joi.number().integer().min(1).default(20),
  REFRESH_RATE_WINDOW_MS: Joi.number().integer().min(1000).default(60000),
  PASSWORD_CHANGE_RATE_LIMIT: Joi.number().integer().min(1).default(5),
  PASSWORD_CHANGE_RATE_WINDOW_MS: Joi.number().integer().min(1000).default(300000),
  PUBLIC_ORDERING_RATE_LIMIT: Joi.number().integer().min(1).default(30),
  PUBLIC_ORDERING_RATE_WINDOW_MS: Joi.number().integer().min(1000).default(60000),
  DISTRIBUTED_RATE_LIMITS_ENABLED: Joi.string().valid('true', 'false').optional(),
  REALTIME_CONNECTION_RATE_LIMIT: Joi.number().integer().min(1).default(20),
  REALTIME_CONNECTION_RATE_WINDOW_MS: Joi.number().integer().min(1000).default(60000),
  REALTIME_SUBSCRIPTION_RATE_LIMIT: Joi.number().integer().min(1).default(30),
  REALTIME_SUBSCRIPTION_RATE_WINDOW_MS: Joi.number().integer().min(1000).default(60000),
  REALTIME_ENABLED: Joi.string().valid('true', 'false').default('true'),
  REALTIME_HEARTBEAT_INTERVAL_MS: Joi.number().integer().min(1000).default(25000),
  REALTIME_CONNECTION_TIMEOUT_MS: Joi.number().integer().min(2000).default(60000),
  REALTIME_MAX_CONNECTIONS: Joi.number().integer().min(1).default(1000),
  REALTIME_MAX_SUBSCRIPTIONS_PER_CONNECTION: Joi.number().integer().min(1).default(20),
  REALTIME_MAX_MESSAGE_BYTES: Joi.number().integer().min(256).default(8192),
  REALTIME_MAX_SUBSCRIBE_REQUESTS_PER_MINUTE: Joi.number().integer().min(1).default(30),
  AGGREGATOR_RETRY_WORKER_ENABLED: Joi.string().valid('true', 'false').default('false'),
  AGGREGATOR_RETRY_POLL_INTERVAL_MS: Joi.number().integer().min(1000).max(60000).default(5000),
  AGGREGATOR_RETRY_BATCH_SIZE: Joi.number().integer().min(1).max(100).default(25),
  REDIS_ENABLED: Joi.string().valid('true', 'false').default('false'),
  REDIS_URL: Joi.string().uri({ scheme: ['redis', 'rediss'] }).allow('').optional(),
  REDIS_HOST: Joi.string().default('127.0.0.1'),
  REDIS_PORT: Joi.number().port().default(6379),
  REDIS_USERNAME: Joi.string().allow('').optional(),
  REDIS_PASSWORD: Joi.string().allow('').optional(),
  REDIS_DATABASE: Joi.number().integer().min(0).default(0),
  REDIS_CONNECT_TIMEOUT_MS: Joi.number().integer().min(100).default(3000),
  REDIS_COMMAND_TIMEOUT_MS: Joi.number().integer().min(50).default(1000),
  REDIS_RECONNECT_LIMIT: Joi.number().integer().min(0).default(5),
  REDIS_IDEMPOTENCY_TTL_MS: Joi.number().integer().min(1000).default(86400000),
}).unknown(true);

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const result = schema.validate(env, { abortEarly: false, stripUnknown: true });

  if (result.error) {
    const fields = [...new Set(result.error.details.map((detail) => String(detail.path[0] ?? 'configuration')))];
    throw new Error(`Invalid environment configuration: ${fields.join(', ')}`);
  }

  const value = result.value as Record<string, string | number | undefined>;
  const environment = String(value['NODE_ENV'] ?? 'development') as AppConfig['environment'];
  const trustProxy = parseTrustProxy(String(value['TRUST_PROXY'] ?? 'false'));
  const configuredCors = String(value['CORS_ALLOWED_ORIGINS'] ?? value['CORS_ORIGIN'] ?? (environment === 'production' || environment === 'staging' ? '' : 'http://localhost:4200'));
  const corsOrigin = configuredCors
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (corsOrigin.includes('*') || (String(value['CORS_CREDENTIALS'] ?? 'true') === 'true' && corsOrigin.includes('*'))) {
    throw new Error('Invalid environment configuration: CORS_ALLOWED_ORIGINS');
  }
  for (const origin of corsOrigin) {
    try {
      const parsed = new URL(origin);
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== origin) throw new Error();
    } catch {
      throw new Error('Invalid environment configuration: CORS_ALLOWED_ORIGINS');
    }
  }

  const accessSecret = String(value['JWT_ACCESS_SECRET']);
  const refreshSecret = String(value['JWT_REFRESH_SECRET']);
  const initialAdminKeys = [
    'INITIAL_ADMIN_EMAIL',
    'INITIAL_ADMIN_PASSWORD',
    'INITIAL_ADMIN_FIRST_NAME',
    'INITIAL_ADMIN_LAST_NAME',
    'INITIAL_ADMIN_ORGANIZATION_NAME',
    'INITIAL_ADMIN_ORGANIZATION_CODE',
  ] as const;
  const initialAdminValues = Object.fromEntries(
    initialAdminKeys.map((key) => [
      key,
      key === 'INITIAL_ADMIN_PASSWORD'
        ? String(value[key] ?? '')
        : String(value[key] ?? '').trim(),
    ]),
  ) as Record<(typeof initialAdminKeys)[number], string>;
  const hasInitialAdminSettings = initialAdminKeys.some((key) => initialAdminValues[key] !== '');
  if (hasInitialAdminSettings) {
    const missingSettings = initialAdminKeys.filter((key) => initialAdminValues[key] === '');
    if (missingSettings.length > 0) {
      throw new Error(`Invalid environment configuration: ${missingSettings.join(', ')}`);
    }
    if (Buffer.byteLength(initialAdminValues.INITIAL_ADMIN_PASSWORD, 'utf8') > 72) {
      throw new Error('Invalid environment configuration: INITIAL_ADMIN_PASSWORD');
    }
  }
  const isProductionLike = environment === 'production' || environment === 'staging';
  const unsafePlaceholder = (secret: string) => /replace-with|change[-_]?me|development|example|test-secret/i.test(secret);
  const insecureSecret = (secret: string) => unsafePlaceholder(secret) || secret.length < 32 || new Set(secret).size < 12 || /(.)\1{7,}/.test(secret);
  if (isProductionLike && (insecureSecret(accessSecret) || insecureSecret(refreshSecret) || accessSecret === refreshSecret)) {
    throw new Error('Invalid environment configuration: JWT_ACCESS_SECRET, JWT_REFRESH_SECRET');
  }

  const database = createDatabaseConfig(env);
  if ((database.poolMin ?? 0) > database.poolMax) throw new Error('Invalid environment configuration: DB_POOL_MIN');
  if (isProductionLike && (!database.enabled || (!database.url && (!database.host || !database.name || !database.user)))) {
    throw new Error('Invalid environment configuration: DATABASE_URL or DB_HOST, DB_NAME, DB_USER');
  }
  if (isProductionLike) {
    const databaseHost = database.url ? new URL(database.url).hostname : database.host ?? '';
    if (['localhost', '127.0.0.1', '::1'].includes(databaseHost.toLowerCase())) throw new Error('Invalid environment configuration: production database host');
    if (database.password && unsafePlaceholder(database.password)) throw new Error('Invalid environment configuration: DB_PASSWORD');
    if (database.url) {
      const url = new URL(database.url);
      if (url.password && unsafePlaceholder(decodeURIComponent(url.password))) throw new Error('Invalid environment configuration: DATABASE_URL');
    }
    const redisEnabled = String(value['REDIS_ENABLED'] ?? 'false') === 'true';
    if (redisEnabled) {
      const redisUrl = String(value['REDIS_URL'] ?? '');
      const redisPassword = String(value['REDIS_PASSWORD'] ?? '');
      if (!redisUrl) throw new Error('Invalid environment configuration: REDIS_URL must use authenticated TLS in production');
      if (new URL(redisUrl).protocol !== 'rediss:') throw new Error('Invalid environment configuration: REDIS_URL must use TLS in production');
      if (redisUrl) {
        const parsedRedisUrl = new URL(redisUrl);
        const urlPassword = decodeURIComponent(parsedRedisUrl.password);
        const credentialPassword = redisPassword || urlPassword;
        if (!credentialPassword || unsafePlaceholder(credentialPassword)) throw new Error('Invalid environment configuration: REDIS_URL credentials');
      }
    }
  }
  if (isProductionLike && String(value['DB_LOG_SQL'] ?? 'false') === 'true') {
    throw new Error('Invalid environment configuration: DB_LOG_SQL');
  }
  if (isProductionLike && corsOrigin.length === 0) {
    throw new Error('Invalid environment configuration: CORS_ALLOWED_ORIGINS');
  }
  if (isProductionLike && ['true', '*', '0.0.0.0/0', '::/0'].includes(String(value['TRUST_PROXY'] ?? 'false').toLowerCase())) {
    throw new Error('Invalid environment configuration: TRUST_PROXY');
  }
  if (isProductionLike && typeof trustProxy === 'string' && trustProxy.split(',').some((entry) => /\/0$/.test(entry.trim()))) {
    throw new Error('Invalid environment configuration: TRUST_PROXY');
  }
  if (String(value['LOG_LEVEL'] ?? 'info') === 'silent' && environment !== 'test') {
    throw new Error('Invalid environment configuration: LOG_LEVEL');
  }
  const openApiRequested = String(value['OPENAPI_ENABLED'] ?? value['SWAGGER_ENABLED'] ?? (environment === 'development' ? 'true' : 'false')) === 'true';
  if (isProductionLike && openApiRequested) throw new Error('Invalid environment configuration: OPENAPI_ENABLED');

  const config: AppConfig = {
    serviceName: String(value['APP_NAME'] ?? value['SERVICE_NAME'] ?? 'restaurant-api'),
    serviceVersion: String(value['APP_VERSION'] ?? value['SERVICE_VERSION'] ?? '1.0.0'),
    buildVersion: String(value['BUILD_VERSION'] ?? value['COMMIT_SHA'] ?? value['APP_VERSION'] ?? value['SERVICE_VERSION'] ?? '1.0.0'),
    commitSha: String(value['COMMIT_SHA'] ?? '') || undefined,
    environment,
    host: String(value['HOST'] ?? '0.0.0.0'),
    port: Number(value['PORT'] ?? 3000),
    apiPrefix: String(value['API_PREFIX'] ?? '/api'),
    apiVersion: String(value['API_VERSION'] ?? 'v1'),
    corsOrigin,
    corsCredentials: String(value['CORS_CREDENTIALS'] ?? 'true') === 'true',
    jsonBodyLimit: String(value['JSON_BODY_LIMIT'] ?? '1mb'),
    urlEncodedBodyLimit: String(value['URL_ENCODED_BODY_LIMIT'] ?? '1mb'),
    swaggerEnabled: openApiRequested,
    logLevel: String(value['LOG_LEVEL'] ?? 'info'),
    auth: {
      passwordSaltRounds: Number(value['PASSWORD_SALT_ROUNDS'] ?? 12),
      accessSecret,
      refreshSecret,
      issuer: String(value['JWT_ISSUER'] ?? 'restaurant-api'),
      audience: String(value['JWT_AUDIENCE'] ?? 'restaurant-web'),
      accessTokenExpiresIn: String(value['JWT_ACCESS_EXPIRES_IN'] ?? '15m'),
      refreshTokenExpiresIn: String(value['JWT_REFRESH_EXPIRES_IN'] ?? '30d'),
    },
    initialAdminBootstrap: hasInitialAdminSettings
      ? {
          email: initialAdminValues.INITIAL_ADMIN_EMAIL.toLowerCase(),
          password: initialAdminValues.INITIAL_ADMIN_PASSWORD,
          firstName: initialAdminValues.INITIAL_ADMIN_FIRST_NAME,
          lastName: initialAdminValues.INITIAL_ADMIN_LAST_NAME,
          organizationName: initialAdminValues.INITIAL_ADMIN_ORGANIZATION_NAME,
          organizationCode: initialAdminValues.INITIAL_ADMIN_ORGANIZATION_CODE,
        }
      : undefined,
    database: { ...database, poolMin: Number(value['DB_POOL_MIN'] ?? 0), ssl: String(value['DB_SSL'] ?? 'false') === 'true', sslRejectUnauthorized: String(value['DB_SSL_REJECT_UNAUTHORIZED'] ?? 'true') === 'true', logging: String(value['DB_LOG_SQL'] ?? 'false') === 'true' && environment !== 'production' },
    realtime: {
      enabled: String(value['REALTIME_ENABLED'] ?? 'true') === 'true',
      heartbeatIntervalMs: Number(value['REALTIME_HEARTBEAT_INTERVAL_MS'] ?? 25000),
      connectionTimeoutMs: Number(value['REALTIME_CONNECTION_TIMEOUT_MS'] ?? 60000),
      maxConnections: Number(value['REALTIME_MAX_CONNECTIONS'] ?? 1000),
      maxSubscriptionsPerConnection: Number(value['REALTIME_MAX_SUBSCRIPTIONS_PER_CONNECTION'] ?? 20),
      maxMessageBytes: Number(value['REALTIME_MAX_MESSAGE_BYTES'] ?? 8192),
      maxSubscribeRequestsPerMinute: Number(value['REALTIME_MAX_SUBSCRIBE_REQUESTS_PER_MINUTE'] ?? 30),
    },
    aggregatorRetryWorker: {
      enabled: String(value['AGGREGATOR_RETRY_WORKER_ENABLED'] ?? 'false') === 'true',
      pollIntervalMs: Number(value['AGGREGATOR_RETRY_POLL_INTERVAL_MS'] ?? 5000),
      batchSize: Number(value['AGGREGATOR_RETRY_BATCH_SIZE'] ?? 25),
    },
    redis: {
      enabled: String(value['REDIS_ENABLED'] ?? 'false') === 'true',
      url: String(value['REDIS_URL'] ?? '') || undefined,
      host: String(value['REDIS_HOST'] ?? '127.0.0.1'),
      port: Number(value['REDIS_PORT'] ?? 6379),
      username: String(value['REDIS_USERNAME'] ?? '') || undefined,
      password: String(value['REDIS_PASSWORD'] ?? '') || undefined,
      database: Number(value['REDIS_DATABASE'] ?? 0),
      connectTimeoutMs: Number(value['REDIS_CONNECT_TIMEOUT_MS'] ?? 3000),
      commandTimeoutMs: Number(value['REDIS_COMMAND_TIMEOUT_MS'] ?? 1000),
      reconnectLimit: Number(value['REDIS_RECONNECT_LIMIT'] ?? 5),
      idempotencyTtlMs: Number(value['REDIS_IDEMPOTENCY_TTL_MS'] ?? 86400000),
    },
    security: {
      trustProxy,
      hstsEnabled: String(value['HSTS_ENABLED'] ?? (environment === 'production' ? 'true' : 'false')) === 'true',
      contentSecurityPolicyEnabled: String(value['CONTENT_SECURITY_POLICY_ENABLED'] ?? 'true') === 'true',
      shutdownTimeoutMs: Number(value['SHUTDOWN_TIMEOUT_MS'] ?? 15000),
      requestTimeoutMs: Number(value['HTTP_REQUEST_TIMEOUT_MS'] ?? 30000),
      headersTimeoutMs: Number(value['HTTP_HEADERS_TIMEOUT_MS'] ?? 15000),
      keepAliveTimeoutMs: Number(value['HTTP_KEEP_ALIVE_TIMEOUT_MS'] ?? 5000),
    },
    rateLimits: {
      enabled: String(value['DISTRIBUTED_RATE_LIMITS_ENABLED'] ?? (isProductionLike ? 'true' : 'false')) === 'true',
      login: { limit: Number(value['LOGIN_RATE_LIMIT'] ?? 10), windowMs: Number(value['LOGIN_RATE_WINDOW_MS'] ?? 60000) },
      refresh: { limit: Number(value['REFRESH_RATE_LIMIT'] ?? 20), windowMs: Number(value['REFRESH_RATE_WINDOW_MS'] ?? 60000) },
      passwordChange: { limit: Number(value['PASSWORD_CHANGE_RATE_LIMIT'] ?? 5), windowMs: Number(value['PASSWORD_CHANGE_RATE_WINDOW_MS'] ?? 300000) },
      publicOrdering: { limit: Number(value['PUBLIC_ORDERING_RATE_LIMIT'] ?? 30), windowMs: Number(value['PUBLIC_ORDERING_RATE_WINDOW_MS'] ?? 60000) },
      realtimeConnections: { limit: Number(value['REALTIME_CONNECTION_RATE_LIMIT'] ?? 20), windowMs: Number(value['REALTIME_CONNECTION_RATE_WINDOW_MS'] ?? 60000) },
      realtimeSubscriptions: { limit: Number(value['REALTIME_SUBSCRIPTION_RATE_LIMIT'] ?? 30), windowMs: Number(value['REALTIME_SUBSCRIPTION_RATE_WINDOW_MS'] ?? 60000) },
    },
  };
  return deepFreeze(config);
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

function parseTrustProxy(input: string): boolean | string {
  const normalized = input.trim().toLowerCase();
  if (normalized === '' || normalized === 'false') return false;
  if (normalized === 'true') return true;
  const entries = normalized.split(',').map((entry) => entry.trim()).filter(Boolean);
  const validEntry = (entry: string): boolean => {
    if (['loopback', 'linklocal', 'uniquelocal'].includes(entry)) return true;
    if (/^\d+$/.test(entry)) return Number(entry) >= 0;
    const [ip, prefix, ...extra] = entry.split('/');
    if (extra.length > 0 || isIP(ip) === 0) return false;
    if (prefix === undefined) return true;
    if (!/^\d+$/.test(prefix)) return false;
    return Number(prefix) <= (isIP(ip) === 4 ? 32 : 128);
  };
  if (entries.length === 0 || entries.some((entry) => !validEntry(entry))) throw new Error('Invalid environment configuration: TRUST_PROXY');
  return normalized;
}