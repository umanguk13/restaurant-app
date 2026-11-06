import { Pool, PoolClient } from 'pg';
import { config } from '../config';

/**
 * PostgreSQL Database Connection Pool
 * Manages connection pooling for the application
 */
let pool: Pool | null = null;

/**
 * Initialize the database connection pool
 */
export async function initializeDatabase(): Promise<void> {
  try {
    pool = new Pool({
      host: config.database.host,
      port: config.database.port,
      database: config.database.database,
      user: config.database.user,
      password: config.database.password,
      max: config.database.max,
      idleTimeoutMillis: config.database.idleTimeoutMillis,
      connectionTimeoutMillis: config.database.connectionTimeoutMillis,
    });

    // Test the connection
    const client = await pool.connect();
    console.log('✓ Connected to PostgreSQL database');
    client.release();
  } catch (error) {
    pool = null;
    console.error('✗ Failed to connect to PostgreSQL database:', error);
    throw error;
  }
}

/**
 * Get a client from the pool
 */
export async function getClient(): Promise<PoolClient> {
  if (!pool) {
    throw new Error('Database pool not initialized');
  }
  return pool.connect();
}

/**
 * Execute a query using the pool
 */
export async function query(text: string, params?: any[]): Promise<any> {
  if (!pool) {
    throw new Error('Database pool not initialized');
  }
  return pool.query(text, params);
}

/**
 * Close the database connection pool
 */
export async function closeDatabase(): Promise<void> {
  if (pool) {
    await pool.end();
    console.log('✓ Database connection pool closed');
  }
}

/**
 * Get the pool instance
 */
export function getPool(): Pool {
  if (!pool) {
    throw new Error('Database pool not initialized');
  }
  return pool;
}

export default {
  initializeDatabase,
  getClient,
  query,
  closeDatabase,
  getPool,
};
