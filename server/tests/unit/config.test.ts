import { loadConfig } from '../../src/config';

describe('configuration', () => {
  const dbUrl = 'postgres://service:aB3cD4eF5gH6zQ9xK2pLmN7vT8wR1sX2@postgres.example:5432/restaurant';
  it('loads and validates backend configuration', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: '4100',
      API_PREFIX: '/api',
      API_VERSION: 'v1',
      SERVICE_NAME: 'restaurant-api',
      SERVICE_VERSION: '1.0.0',
      CORS_ORIGIN: 'http://localhost:4200',
      CORS_CREDENTIALS: 'true',
      JSON_BODY_LIMIT: '1mb',
      SWAGGER_ENABLED: 'false',
      LOG_LEVEL: 'silent',
      PASSWORD_SALT_ROUNDS: '12',
      JWT_ACCESS_SECRET: 'replace-with-a-long-random-string-at-least-32-chars',
      JWT_REFRESH_SECRET: 'replace-with-a-long-random-string-at-least-32-chars',
      JWT_ISSUER: 'restaurant-api',
      JWT_AUDIENCE: 'restaurant-web',
      JWT_ACCESS_EXPIRES_IN: '15m',
      JWT_REFRESH_EXPIRES_IN: '30d',
      DATABASE_URL: '',
      DB_HOST: '',
      DB_NAME: '',
      DB_USER: '',
      DB_PASSWORD: '',
      DB_POOL_MAX: '10',
      DB_IDLE_TIMEOUT: '1000',
      DB_CONNECTION_TIMEOUT: '1000',
    });

    expect(config.port).toBe(4100);
    expect(config.swaggerEnabled).toBe(false);
    expect(config.database.enabled).toBe(false);
    expect(Object.isFrozen(config)).toBe(true);
    expect(Object.isFrozen(config.auth)).toBe(true);
  });

  it('accepts staging with explicit secure infrastructure values and metadata', () => {
    const config = loadConfig({
      NODE_ENV: 'staging', PORT: '8443', API_PREFIX: '/api', API_VERSION: 'v1',
      APP_NAME: 'restaurant-api', APP_VERSION: '2.0.0', BUILD_VERSION: 'build-abc', COMMIT_SHA: 'abc123',
      CORS_ALLOWED_ORIGINS: 'https://staging.restaurant.example', CORS_CREDENTIALS: 'true',
      JWT_ACCESS_SECRET: 'aB3!cD4@eF5#gH6$zQ9^'.repeat(3), JWT_REFRESH_SECRET: 'aB3!cD4@eF5#gH6$zR8&'.repeat(3),
      DATABASE_URL: dbUrl,
      OPENAPI_ENABLED: 'false', REDIS_ENABLED: 'false', TRUST_PROXY: 'loopback',
    });
    expect(config).toMatchObject({ environment: 'staging', serviceName: 'restaurant-api', serviceVersion: '2.0.0', buildVersion: 'build-abc', commitSha: 'abc123', swaggerEnabled: false });
    expect(config.corsOrigin).toEqual(['https://staging.restaurant.example']);
  });

  it('loads explicit one-time initial administrator settings without trimming the password', () => {
    const config = loadConfig({
      JWT_ACCESS_SECRET: 'aB3!cD4@eF5#gH6$zQ9^'.repeat(3),
      JWT_REFRESH_SECRET: 'aB3!cD4@eF5#gH6$zR8&'.repeat(3),
      INITIAL_ADMIN_EMAIL: '  ADMIN@example.com ',
      INITIAL_ADMIN_PASSWORD: '  a strong test passphrase  ',
      INITIAL_ADMIN_FIRST_NAME: ' Admin ',
      INITIAL_ADMIN_LAST_NAME: ' User ',
      INITIAL_ADMIN_ORGANIZATION_NAME: ' Restaurant Group ',
      INITIAL_ADMIN_ORGANIZATION_CODE: ' RESTAURANT-GROUP ',
    });

    expect(config.initialAdminBootstrap).toEqual({
      email: 'admin@example.com',
      password: '  a strong test passphrase  ',
      firstName: 'Admin',
      lastName: 'User',
      organizationName: 'Restaurant Group',
      organizationCode: 'RESTAURANT-GROUP',
    });
  });

  it('requires all initial administrator values and rejects bcrypt-incompatible passwords', () => {
    const secrets = {
      JWT_ACCESS_SECRET: 'aB3!cD4@eF5#gH6$zQ9^'.repeat(3),
      JWT_REFRESH_SECRET: 'aB3!cD4@eF5#gH6$zR8&'.repeat(3),
    };
    expect(() => loadConfig({ ...secrets, INITIAL_ADMIN_EMAIL: 'admin@example.com' }))
      .toThrow('INITIAL_ADMIN_PASSWORD');
    expect(() => loadConfig({
      ...secrets,
      INITIAL_ADMIN_EMAIL: 'admin@example.com',
      INITIAL_ADMIN_PASSWORD: 'x'.repeat(73),
      INITIAL_ADMIN_FIRST_NAME: 'Admin',
      INITIAL_ADMIN_LAST_NAME: 'User',
      INITIAL_ADMIN_ORGANIZATION_NAME: 'Restaurant Group',
      INITIAL_ADMIN_ORGANIZATION_CODE: 'RESTAURANT-GROUP',
    })).toThrow('INITIAL_ADMIN_PASSWORD');
  });

  it('rejects unsafe production defaults without echoing secret values', () => {
    const secret = 'replace-with-a-sensitive-production-secret-value';
    expect(() => loadConfig({ NODE_ENV: 'production', JWT_ACCESS_SECRET: secret, JWT_REFRESH_SECRET: 'refresh-key-'.repeat(4), DATABASE_URL: dbUrl, CORS_ALLOWED_ORIGINS: 'https://app.example', OPENAPI_ENABLED: 'false' })).toThrow('JWT_ACCESS_SECRET, JWT_REFRESH_SECRET');
    try {
      loadConfig({ NODE_ENV: 'production', JWT_ACCESS_SECRET: secret, JWT_REFRESH_SECRET: 'replace-with-a-long-random-string-at-least-32-chars', DATABASE_URL: dbUrl, CORS_ALLOWED_ORIGINS: 'https://app.example', OPENAPI_ENABLED: 'false' });
    } catch (error) {
      expect((error as Error).message).not.toContain(secret);
    }
  });

  it('rejects invalid environments, ports, malformed database URLs, wildcard CORS, and production SQL logging', () => {
    const validSecrets = { JWT_ACCESS_SECRET: 'aB3!cD4@eF5#gH6$zQ9^'.repeat(3), JWT_REFRESH_SECRET: 'aB3!cD4@eF5#gH6$zR8&'.repeat(3) };
    expect(() => loadConfig({ ...validSecrets, NODE_ENV: 'prod' })).toThrow('NODE_ENV');
    expect(() => loadConfig({ ...validSecrets, PORT: '70000' })).toThrow('PORT');
    expect(() => loadConfig({ ...validSecrets, JSON_BODY_LIMIT: 'many-megabytes' })).toThrow('JSON_BODY_LIMIT');
    expect(() => loadConfig({ ...validSecrets, JWT_ACCESS_EXPIRES_IN: 'soon' })).toThrow('JWT_ACCESS_EXPIRES_IN');
    expect(() => loadConfig({ ...validSecrets, DATABASE_URL: 'not-a-url' })).toThrow('DATABASE_URL');
    expect(() => loadConfig({ ...validSecrets, CORS_ALLOWED_ORIGINS: '*', CORS_CREDENTIALS: 'false' })).toThrow('CORS_ALLOWED_ORIGINS');
    expect(() => loadConfig({ NODE_ENV: 'production', ...validSecrets, DATABASE_URL: dbUrl, CORS_ALLOWED_ORIGINS: 'https://app.example', DB_LOG_SQL: 'true', OPENAPI_ENABLED: 'false' })).toThrow('DB_LOG_SQL');
    expect(() => loadConfig({ ...validSecrets, DB_POOL_MIN: '5', DB_POOL_MAX: '2' })).toThrow('DB_POOL_MIN');
    expect(() => loadConfig({ ...validSecrets, TRUST_PROXY: 'trust-everything' })).toThrow('TRUST_PROXY');
    expect(() => loadConfig({ NODE_ENV: 'production', ...validSecrets, DATABASE_URL: dbUrl, CORS_ALLOWED_ORIGINS: 'https://app.example', TRUST_PROXY: 'true', OPENAPI_ENABLED: 'false' })).toThrow('TRUST_PROXY');
    expect(() => loadConfig({ NODE_ENV: 'production', ...validSecrets, DATABASE_URL: dbUrl, CORS_ALLOWED_ORIGINS: 'https://app.example', TRUST_PROXY: 'loopback,0.0.0.0/0', OPENAPI_ENABLED: 'false' })).toThrow('TRUST_PROXY');
    expect(() => loadConfig({ NODE_ENV: 'production', ...validSecrets, DATABASE_URL: dbUrl, CORS_ALLOWED_ORIGINS: 'https://app.example', REDIS_ENABLED: 'true', REDIS_URL: 'redis://:validpassword@redis.example:6379', OPENAPI_ENABLED: 'false' })).toThrow('REDIS_URL must use TLS');
    expect(() => loadConfig({ NODE_ENV: 'production', ...validSecrets, DATABASE_URL: dbUrl, CORS_ALLOWED_ORIGINS: 'https://app.example', REDIS_ENABLED: 'true', REDIS_URL: 'rediss://redis.example:6379', OPENAPI_ENABLED: 'false' })).toThrow('REDIS_URL credentials');
    expect(() => loadConfig({ NODE_ENV: 'production', ...validSecrets, DATABASE_URL: dbUrl, CORS_ALLOWED_ORIGINS: 'https://app.example', REDIS_ENABLED: 'true', REDIS_HOST: 'redis.internal', REDIS_PASSWORD: 'aB3cD4eF5gH6zQ9xK2pLmN7vT8wR1sX2', OPENAPI_ENABLED: 'false' })).toThrow('REDIS_URL must use authenticated TLS');
  });
});