import { Signal, signal } from '@angular/core';
import { Observable, catchError, finalize, tap, throwError } from 'rxjs';
import { ApiError, normalizeApiError } from '../api/api-error';

export type RequestStatus = 'idle' | 'loading' | 'success' | 'error';

export interface RequestState<T> {
  status: RequestStatus;
  value: T | null;
  error: ApiError | null;
}

export class ApiRequestState<T> {
  private readonly stateSignal = signal<RequestState<T>>({ status: 'idle', value: null, error: null });
  readonly state: Signal<RequestState<T>> = this.stateSignal.asReadonly();

  track(source: Observable<T>): Observable<T> {
    this.stateSignal.set({ status: 'loading', value: this.stateSignal().value, error: null });
    return source.pipe(
      tap((value) => this.stateSignal.set({ status: 'success', value, error: null })),
      catchError((error: unknown) => {
        const normalized = normalizeApiError(error);
        this.stateSignal.set({ status: 'error', value: null, error: normalized });
        return throwError(() => normalized);
      }),
      finalize(() => {
        if (this.stateSignal().status === 'loading') {
          this.stateSignal.set({ status: 'idle', value: this.stateSignal().value, error: null });
        }
      }),
    );
  }

  reset(): void {
    this.stateSignal.set({ status: 'idle', value: null, error: null });
  }
}
