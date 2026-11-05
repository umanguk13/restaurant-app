export class RedisUnavailableError extends Error {
  readonly code: string = 'REDIS_UNAVAILABLE';
  constructor(message = 'Redis is unavailable.') { super(message); this.name = 'RedisUnavailableError'; }
}

export class RedisCommandTimeoutError extends RedisUnavailableError {
  readonly code = 'REDIS_COMMAND_TIMEOUT';
  constructor(command: string) { super(`Redis ${command} command timed out.`); this.name = 'RedisCommandTimeoutError'; }
}
