import pino, { Logger } from 'pino';

export function createLogger(serviceName: string, environment: string, level: string, destination?: pino.DestinationStream): Logger {
  return pino({
    level,
    base: {
      service: serviceName,
      environment,
    },
    redact: {
      paths: [
        'req.headers.authorization', 'req.headers.cookie', 'authorization', 'cookie',
        'password', '*.password', '*.*.password', 'secret', '*.secret', '*.*.secret',
        'token', '*.token', '*.*.token', 'accessToken', '*.accessToken', 'refreshToken', '*.refreshToken',
        'apiKey', '*.apiKey', 'databaseUrl', '*.databaseUrl', 'redisUrl', '*.redisUrl',
        'giftCardCode', '*.giftCardCode', 'rawCode', '*.rawCode', 'cvv', '*.cvv', 'pan', '*.pan',
        'cardNumber', '*.cardNumber', 'paymentCredentials', '*.paymentCredentials',
        'JWT_ACCESS_SECRET', '*.JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', '*.JWT_REFRESH_SECRET',
        'DB_PASSWORD', '*.DB_PASSWORD', 'REDIS_PASSWORD', '*.REDIS_PASSWORD', 'DATABASE_URL', '*.DATABASE_URL', 'REDIS_URL', '*.REDIS_URL',
      ],
      remove: true,
    },
  }, destination);
}