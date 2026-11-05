import { PassThrough } from 'stream';
import { createLogger } from '../../src/shared/logger/logger';

describe('structured log redaction', () => {
  it('removes credentials, tokens, gift-card codes, and payment fields from serialized logs', async () => {
    const stream = new PassThrough();
    const chunks: Buffer[] = [];
    stream.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
    const logger = createLogger('test-service', 'test', 'info', stream);
    const secrets = ['synthetic-password-049', 'synthetic-jwt-049', 'synthetic-refresh-049', 'synthetic-redis-password-049', 'synthetic-db-url-049', 'synthetic-gift-code-049', 'synthetic-card-number-049'];
    logger.info({ password: secrets[0], token: secrets[1], refreshToken: secrets[2], REDIS_PASSWORD: secrets[3], DATABASE_URL: secrets[4], giftCardCode: secrets[5], payment: { cardNumber: secrets[6] } }, 'redaction test');
    logger.flush();
    await new Promise((resolve) => setImmediate(resolve));
    const output = Buffer.concat(chunks).toString('utf8');
    for (const secret of secrets) expect(output).not.toContain(secret);
    expect(output).toContain('redaction test');
  });
});
