import { ErrorCode } from './error-codes';

export interface AppErrorDetails {
  [key: string]: unknown;
}

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly status: number,
    public readonly details: AppErrorDetails = {},
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}