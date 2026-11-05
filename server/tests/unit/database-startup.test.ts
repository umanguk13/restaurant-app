import { Client } from 'pg';
import { DatabaseConfig } from '../../src/config/database.config';
import { ensureDatabaseExists, withDatabaseMigrationLock } from '../../src/infrastructure/database/startup';

const mockClient = {
  connect: jest.fn(),
  query: jest.fn(),
  end: jest.fn(),
};

jest.mock('pg', () => ({
  Client: jest.fn(() => mockClient),
}));

function databaseConfig(overrides: Partial<DatabaseConfig> = {}): DatabaseConfig {
  return {
    enabled: true,
    host: 'localhost',
    port: 5432,
    name: 'restaurant_app',
    user: 'restaurant_runtime',
    password: 'test-only-password',
    poolMax: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
    ssl: false,
    ...overrides,
  };
}

describe('database startup', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockClient.connect.mockResolvedValue(undefined);
    mockClient.query.mockResolvedValue({ rows: [{ exists: true }] });
    mockClient.end.mockResolvedValue(undefined);
  });

  it('does not create a database that already exists', async () => {
    await ensureDatabaseExists(databaseConfig());

    expect(mockClient.query).toHaveBeenCalledWith(
      'SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = $1) AS exists',
      ['restaurant_app'],
    );
    expect(mockClient.query).toHaveBeenCalledTimes(1);
    expect(mockClient.end).toHaveBeenCalledTimes(1);
  });

  it('creates the configured database with a safely quoted identifier', async () => {
    mockClient.query
      .mockResolvedValueOnce({ rows: [{ exists: false }] })
      .mockResolvedValueOnce({ rows: [] });

    await ensureDatabaseExists(databaseConfig({ name: 'restaurant"app' }));

    expect(mockClient.query).toHaveBeenNthCalledWith(
      2,
      'CREATE DATABASE "restaurant""app"',
    );
    expect(mockClient.end).toHaveBeenCalledTimes(1);
  });

  it('accepts another process creating the database concurrently', async () => {
    mockClient.query
      .mockResolvedValueOnce({ rows: [{ exists: false }] })
      .mockRejectedValueOnce({ code: '42P04' });

    await expect(ensureDatabaseExists(databaseConfig())).resolves.toBeUndefined();
  });

  it('uses the maintenance database derived from a PostgreSQL URL', async () => {
    const config = databaseConfig({
      url: 'postgres://restaurant_runtime:test-only-password@localhost:5432/restaurant%20app',
      name: undefined,
    });

    await ensureDatabaseExists(config);

    const clientOptions = jest.mocked(Client).mock.calls[0][0] as { connectionString: string };
    expect(new URL(clientOptions.connectionString).pathname).toBe('/postgres');
    expect(mockClient.query).toHaveBeenCalledWith(
      'SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = $1) AS exists',
      ['restaurant app'],
    );
  });

  it('holds a PostgreSQL advisory lock until migrations complete', async () => {
    const migration = jest.fn().mockResolvedValue(undefined);

    await withDatabaseMigrationLock(databaseConfig(), migration);

    expect(mockClient.query).toHaveBeenCalledWith(
      'SELECT pg_advisory_lock(hashtext($1), hashtext($2))',
      ['restaurant-app:schema-migrations', 'restaurant_app'],
    );
    expect(migration).toHaveBeenCalledTimes(1);
    expect(mockClient.end).toHaveBeenCalledTimes(1);
  });

  it('rejects a configured database name PostgreSQL would truncate', async () => {
    await expect(ensureDatabaseExists(databaseConfig({ name: 'x'.repeat(64) })))
      .rejects.toThrow('PostgreSQL database name must be configured and no longer than 63 bytes.');
    expect(mockClient.connect).not.toHaveBeenCalled();
  });
});
