import { Client, ClientConfig } from 'pg';
import { DatabaseConfig } from '../../config/database.config';

function databaseName(config: DatabaseConfig): string {
  const name = config.url
    ? decodeURIComponent(new URL(config.url).pathname.slice(1))
    : config.name;

  if (!name || Buffer.byteLength(name, 'utf8') > 63) {
    throw new Error('PostgreSQL database name must be configured and no longer than 63 bytes.');
  }

  return name;
}

function clientConfig(config: DatabaseConfig, database: string): ClientConfig {
  const options: ClientConfig = config.url
    ? {
        connectionString: (() => {
          const url = new URL(config.url!);
          url.pathname = `/${encodeURIComponent(database)}`;
          return url.toString();
        })(),
        connectionTimeoutMillis: config.connectionTimeoutMillis,
      }
    : {
        host: config.host,
        port: config.port,
        database,
        user: config.user,
        password: config.password,
        connectionTimeoutMillis: config.connectionTimeoutMillis,
      };

  if (config.ssl) {
    options.ssl = { rejectUnauthorized: config.sslRejectUnauthorized ?? true };
  }

  return options;
}

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

function hasPostgresCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

export async function ensureDatabaseExists(config: DatabaseConfig): Promise<void> {
  const name = databaseName(config);
  const client = new Client(clientConfig(config, 'postgres'));
  await client.connect();

  try {
    const result = await client.query<{ exists: boolean }>(
      'SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = $1) AS exists',
      [name],
    );
    if (result.rows[0]?.exists) return;

    try {
      await client.query(`CREATE DATABASE ${quoteIdentifier(name)}`);
    } catch (error) {
      if (!hasPostgresCode(error, '42P04')) throw error;
    }
  } finally {
    await client.end();
  }
}

export async function withDatabaseMigrationLock<T>(
  config: DatabaseConfig,
  migrate: () => Promise<T>,
): Promise<T> {
  const name = databaseName(config);
  const client = new Client(clientConfig(config, name));
  await client.connect();

  try {
    await client.query('SELECT pg_advisory_lock(hashtext($1), hashtext($2))', [
      'restaurant-app:schema-migrations',
      name,
    ]);
    return await migrate();
  } finally {
    await client.end();
  }
}
