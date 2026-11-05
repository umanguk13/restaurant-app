export interface DatabaseConfig {
  enabled: boolean;
  url?: string;
  host?: string;
  port?: number;
  name?: string;
  user?: string;
  password?: string;
  poolMax: number;
  poolMin?: number;
  idleTimeoutMillis: number;
  connectionTimeoutMillis: number;
  ssl?: boolean;
  sslRejectUnauthorized?: boolean;
  logging?: boolean;
}

export function createDatabaseConfig(env: NodeJS.ProcessEnv): DatabaseConfig {
  const hasUrl = Boolean(env['DATABASE_URL']);
  const hasParts = Boolean(env['DB_HOST'] || env['DB_NAME'] || env['DB_USER']);

  return {
    enabled: hasUrl || hasParts,
    url: env['DATABASE_URL'] || undefined,
    host: env['DB_HOST'] || undefined,
    port: env['DB_PORT'] ? Number(env['DB_PORT']) : undefined,
    name: env['DB_NAME'] || undefined,
    user: env['DB_USER'] || undefined,
    password: env['DB_PASSWORD'] || undefined,
    poolMax: Number(env['DB_POOL_MAX'] ?? '20'),
    poolMin: Number(env['DB_POOL_MIN'] ?? '0'),
    idleTimeoutMillis: Number(env['DB_IDLE_TIMEOUT'] ?? '30000'),
    connectionTimeoutMillis: Number(env['DB_CONNECTION_TIMEOUT'] ?? '2000'),
    ssl: env['DB_SSL'] === 'true',
    sslRejectUnauthorized: env['DB_SSL_REJECT_UNAUTHORIZED'] !== 'false',
    logging: env['DB_LOG_SQL'] === 'true' && env['NODE_ENV'] !== 'production',
  };
}