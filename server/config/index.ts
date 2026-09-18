import * as dotenv from 'dotenv';

dotenv.config();

/**
 * Application Configuration
 */
export const config = {
  // Server configuration
  port: process.env['PORT'] || 3000,
  nodeEnv: process.env['NODE_ENV'] || 'development',
  
  // Database configuration - PostgreSQL
  database: {
    host: process.env['DB_HOST'] || 'localhost',
    port: parseInt(process.env['DB_PORT'] || '5432'),
    database: process.env['DB_NAME'] || 'infra_erp',
    user: process.env['DB_USER'] || 'postgres',
    password: process.env['DB_PASSWORD'] || 'postgres',
    // Connection pool settings
    max: parseInt(process.env['DB_POOL_MAX'] || '20'),
    idleTimeoutMillis: parseInt(process.env['DB_IDLE_TIMEOUT'] || '30000'),
    connectionTimeoutMillis: parseInt(process.env['DB_CONNECTION_TIMEOUT'] || '2000')
  },
  
  // JWT configuration (example for future authentication)
  jwt: {
    secret: process.env['JWT_SECRET'] || 'your-secret-key-change-this',
    expiresIn: process.env['JWT_EXPIRES_IN'] || '24h'
  },
  
  // CORS configuration
  cors: {
    origin: process.env['CORS_ORIGIN'] || 'http://localhost:4200',
    credentials: true
  }
};
