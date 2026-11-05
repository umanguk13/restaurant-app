import { createErrorMiddleware } from '../../src/middleware/error.middleware';
import { AppError } from '../../src/shared/errors/app-error';

describe('production error response safety', () => {
  it('includes request/correlation IDs and removes internal details, stacks, SQL, and secrets', () => {
    const logger = { error: jest.fn(), warn: jest.fn() } as never;
    const middleware = createErrorMiddleware(logger, 'production');
    const request = { requestId: 'request-049', context: { requestId: 'request-049', correlationId: 'correlation-049' }, header: jest.fn() } as never;
    const response = { status: jest.fn().mockReturnThis(), json: jest.fn() } as never;
    const internal = new Error('postgres://user:synthetic-db-password@host/database with SQL SELECT secret');
    (internal as Error & { password?: string }).password = 'synthetic-secret-049';

    middleware(new AppError('DATABASE_ERROR', 'Database failed with secret data.', 503, { password: 'synthetic-secret-049', sql: 'SELECT private data' }, internal), request, response, jest.fn());

    expect((response as any).status).toHaveBeenCalledWith(503);
    const envelope = (response as any).json.mock.calls[0][0];
    expect(envelope).toMatchObject({ requestId: 'request-049', correlationId: 'correlation-049', error: { code: 'DATABASE_ERROR', message: 'Service temporarily unavailable.', details: {}, requestId: 'request-049', correlationId: 'correlation-049' } });
    expect(JSON.stringify(envelope)).not.toMatch(/synthetic|postgres:\/\/|SELECT/);
    expect(JSON.stringify((logger as any).error.mock.calls)).not.toMatch(/synthetic|postgres:\/\/|SELECT/);
  });
});
