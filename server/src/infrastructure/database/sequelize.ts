import { Sequelize } from 'sequelize';
import { DatabaseConfig } from '../../config/database.config';

export class DatabaseManager {
  private sequelize: Sequelize | null = null;
  private connectionStatus: 'UNKNOWN' | 'CONNECTED' | 'UNAVAILABLE' = 'UNKNOWN';

  constructor(private readonly config: DatabaseConfig) {}

  connect(): Sequelize | null {
    if (!this.config.enabled) {
      return null;
    }

    if (!this.sequelize) {
      const connectionOptions = {
        dialect: 'postgres' as const,
        logging: this.config.logging ? (sql: string) => console.debug(`[sql] ${sql.replace(/'(?:[^']|'')*'/g, "'[REDACTED]'")}`) : false,
        pool: {
          min: this.config.poolMin ?? 0,
          max: this.config.poolMax,
          idle: this.config.idleTimeoutMillis,
          acquire: this.config.connectionTimeoutMillis,
        },
        dialectOptions: this.config.ssl ? { ssl: { require: true, rejectUnauthorized: this.config.sslRejectUnauthorized ?? true } } : undefined,
      };
      this.sequelize = this.config.url
        ? new Sequelize(this.config.url, connectionOptions)
        : new Sequelize({
            ...connectionOptions,
            host: this.config.host,
            port: this.config.port,
            database: this.config.name,
            username: this.config.user,
            password: this.config.password,
          });
    }

    return this.sequelize;
  }

  async authenticate(): Promise<boolean> {
    const sequelize = this.connect();
    if (!sequelize) {
      return false;
    }

    try {
      await sequelize.authenticate();
      this.connectionStatus = 'CONNECTED';
      return true;
    } catch (error) {
      this.connectionStatus = 'UNAVAILABLE';
      throw error;
    }
  }

  async close(): Promise<void> {
    if (this.sequelize) {
      await this.sequelize.close();
      this.sequelize = null;
      this.connectionStatus = 'UNAVAILABLE';
    }
  }

  isConfigured(): boolean {
    return this.config.enabled;
  }

  getSequelize(): Sequelize | null {
    return this.sequelize;
  }

  diagnostics() {
    if (!this.config.enabled) return { configured: false, status: 'DISABLED' as const, pool: { size: 0, using: 0, available: 0, waiting: 0 } };
    const pool = (this.sequelize as (Sequelize & { connectionManager?: { pool?: { size: number; using: number; available: number; waiting: number } } }) | null)?.connectionManager?.pool;
    return { configured: true, status: this.connectionStatus, pool: { size: pool?.size ?? 0, using: pool?.using ?? 0, available: pool?.available ?? 0, waiting: pool?.waiting ?? 0 } };
  }
}

export function createDatabaseManager(config: DatabaseConfig): DatabaseManager {
  return new DatabaseManager(config);
}