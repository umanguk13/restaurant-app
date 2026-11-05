import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { ApiError, normalizeApiError } from './api-error';

describe('normalizeApiError', () => {
  it('preserves normalized backend error metadata and maps permission failures safely', () => {
    const error = new HttpErrorResponse({
      status: 403,
      statusText: 'Forbidden',
      headers: new HttpHeaders({ 'X-Correlation-Id': 'corr-1', 'X-Request-Id': 'req-1' }),
      error: { error: { code: 'FORBIDDEN', message: 'Restricted.', details: { scope: 'OUTLET' } } },
    });

    const normalized = normalizeApiError(error);

    expect(normalized).toEqual(jasmine.any(ApiError));
    expect(normalized.code).toBe('FORBIDDEN');
    expect(normalized.message).toBe('Restricted.');
    expect(normalized.requestId).toBe('req-1');
    expect(normalized.correlationId).toBe('corr-1');
    expect(normalized.details).toEqual({ scope: 'OUTLET' });
    expect(normalized.userMessage).toBe("You don't have permission to perform this action.");
  });

  it('maps common status codes without exposing server internals', () => {
    const expected: Array<[number, string]> = [
      [401, 'Your session has expired. Please sign in again.'],
      [409, 'The requested operation conflicts with current data.'],
      [429, 'Too many requests. Please try again shortly.'],
      [503, 'Something went wrong. Please try again.'],
    ];
    for (const [status, message] of expected) {
      expect(new ApiError(status, 'BACKEND_ERROR', 'database password rejected').userMessage).toBe(message);
    }
  });
});
