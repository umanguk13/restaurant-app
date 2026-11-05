import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ApiDiagnosticsService {
  private readonly correlationIdSignal = signal<string | null>(null);
  private readonly requestIdSignal = signal<string | null>(null);
  readonly lastCorrelationId = this.correlationIdSignal.asReadonly();
  readonly lastRequestId = this.requestIdSignal.asReadonly();

  capture(correlationId: string | null, requestId: string | null): void {
    if (correlationId) this.correlationIdSignal.set(correlationId);
    if (requestId) this.requestIdSignal.set(requestId);
  }

  clear(): void {
    this.correlationIdSignal.set(null);
    this.requestIdSignal.set(null);
  }
}
