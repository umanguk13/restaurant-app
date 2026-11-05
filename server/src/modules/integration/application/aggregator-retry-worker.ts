import { Logger } from 'pino';
import { AggregatorEventRepository } from '../domain/aggregators';

export interface AggregatorRetryProcessor {
  processDueEvent(eventId: string, restaurantId: string, now?: Date): Promise<boolean>;
}

export interface AggregatorRetryWorkerOptions {
  pollIntervalMs: number;
  batchSize: number;
}

export class AggregatorRetryWorker {
  private running = false;
  private loopPromise: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private wakeWait: (() => void) | null = null;

  constructor(
    private readonly repository: AggregatorEventRepository,
    private readonly processor: AggregatorRetryProcessor,
    private readonly logger: Logger,
    private readonly options: AggregatorRetryWorkerOptions,
  ) {
    if (!Number.isInteger(options.pollIntervalMs) || options.pollIntervalMs < 1000 || options.pollIntervalMs > 60_000) {
      throw new Error('Aggregator retry worker poll interval must be between 1000 and 60000 milliseconds.');
    }
    if (!Number.isInteger(options.batchSize) || options.batchSize < 1 || options.batchSize > 100) {
      throw new Error('Aggregator retry worker batch size must be between 1 and 100 events.');
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.loopPromise = this.runLoop();
  }

  async stop(): Promise<void> {
    this.running = false;
    this.wakeWait?.();
    await this.loopPromise;
    this.loopPromise = null;
  }

  async runOnce(now = new Date()): Promise<number> {
    const due = await this.repository.listDueEventIds(now, this.options.batchSize);
    let processed = 0;
    for (const event of due) {
      try {
        if (await this.processor.processDueEvent(event.id, event.restaurantId, now)) processed += 1;
      } catch {
        this.logger.error(
          { eventId: event.id, errorCode: 'AGGREGATOR_RETRY_EVENT_FAILED' },
          'Aggregator retry event failed before its outcome could be recorded',
        );
      }
    }
    return processed;
  }

  private async runLoop(): Promise<void> {
    while (this.running) {
      try {
        await this.runOnce();
      } catch {
        this.logger.error(
          { errorCode: 'AGGREGATOR_RETRY_BATCH_FAILED' },
          'Aggregator retry worker could not load due events',
        );
      }
      if (this.running) await this.waitForNextPoll();
    }
  }

  private waitForNextPoll(): Promise<void> {
    return new Promise((resolve) => {
      this.wakeWait = () => {
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
        this.wakeWait = null;
        resolve();
      };
      this.timer = setTimeout(() => {
        this.timer = null;
        this.wakeWait = null;
        resolve();
      }, this.options.pollIntervalMs);
    });
  }
}
