export interface RedisMetricsSnapshot {
  cacheHits: number;
  cacheMisses: number;
  cacheErrors: number;
  idempotencyStarts: number;
  idempotencyReplays: number;
  idempotencyConflicts: number;
  lockAcquisitions: number;
  lockFailures: number;
  rateLimitedRequests: number;
  commandErrors: number;
  activeConnections: number;
}

export class RedisMetrics {
  private readonly counters: Omit<RedisMetricsSnapshot, 'activeConnections'> = { cacheHits: 0, cacheMisses: 0, cacheErrors: 0, idempotencyStarts: 0, idempotencyReplays: 0, idempotencyConflicts: 0, lockAcquisitions: 0, lockFailures: 0, rateLimitedRequests: 0, commandErrors: 0 };
  increment(metric: keyof Omit<RedisMetricsSnapshot, 'activeConnections'>, amount = 1): void { this.counters[metric] += amount; }
  snapshot(activeConnections: number): RedisMetricsSnapshot { return { ...this.counters, activeConnections }; }
}
