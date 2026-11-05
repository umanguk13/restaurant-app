import { HttpErrorResponse } from '@angular/common/http';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId?: string,
    readonly correlationId?: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  get userMessage(): string {
    switch (this.status) {
      case 0:
        return 'The service could not be reached. Check your connection and try again.';
      case 401:
        return 'Your session has expired. Please sign in again.';
      case 403:
        return "You don't have permission to perform this action.";
      case 409:
        return 'The requested operation conflicts with current data.';
      case 429:
        return 'Too many requests. Please try again shortly.';
      default:
        return this.status >= 500
          ? 'Something went wrong. Please try again.'
          : this.message;
    }
  }
}

export function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (!(error instanceof HttpErrorResponse)) {
    return new ApiError(0, 'CLIENT_ERROR', 'The request could not be completed.');
  }

  const body = asRecord(error.error);
  const nestedError = asRecord(body['error']);
  const status = error.status;
  const code = stringValue(nestedError['code']) ?? (status === 0 ? 'NETWORK_ERROR' : 'HTTP_ERROR');
  const message = stringValue(nestedError['message']) ??
    (status === 0 ? 'The service could not be reached.' : 'The request could not be completed.');
  const requestId = stringValue(nestedError['requestId']) ??
    stringValue(body['requestId']) ??
    error.headers.get('X-Request-Id') ??
    undefined;
  const correlationId = stringValue(nestedError['correlationId']) ??
    stringValue(body['correlationId']) ??
    error.headers.get('X-Correlation-Id') ??
    undefined;

  return new ApiError(status, code, message, requestId, correlationId, nestedError['details']);
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}
