export interface HttpMetric {
  method: string;
  route: string;
  statusClass: string;
  requests: number;
  errors: number;
  durationMsTotal: number;
}

export interface ApplicationMetricsSnapshot {
  httpRequestsTotal: number;
  httpErrorsTotal: number;
  httpRequestDurationMsTotal: number;
  http: HttpMetric[];
}

export class ApplicationMetrics {
  private readonly http = new Map<string, HttpMetric>();

  recordHttp(method: string, route: string, statusCode: number, durationMs: number): void {
    const normalizedMethod = method.toUpperCase();
    const safeRoute = route.slice(0, 200);
    const statusClass = `${Math.floor(statusCode / 100)}xx`;
    const key = `${normalizedMethod}|${safeRoute}|${statusClass}`;
    const existing = this.http.get(key) ?? { method: normalizedMethod, route: safeRoute, statusClass, requests: 0, errors: 0, durationMsTotal: 0 };
    existing.requests += 1;
    existing.errors += statusCode >= 400 ? 1 : 0;
    existing.durationMsTotal += durationMs;
    this.http.set(key, existing);
  }

  snapshot(): ApplicationMetricsSnapshot {
    const rows = [...this.http.values()].map((row) => ({ ...row }));
    return { httpRequestsTotal: rows.reduce((sum, row) => sum + row.requests, 0), httpErrorsTotal: rows.reduce((sum, row) => sum + row.errors, 0), httpRequestDurationMsTotal: rows.reduce((sum, row) => sum + row.durationMsTotal, 0), http: rows };
  }
}
