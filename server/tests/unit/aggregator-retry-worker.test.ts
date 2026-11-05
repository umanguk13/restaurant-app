import { AggregatorEventRepository } from '../../src/modules/integration/domain/aggregators';
import { AggregatorRetryWorker } from '../../src/modules/integration/application/aggregator-retry-worker';
import { loadConfig } from '../../src/config/env';
import { createApp } from '../../src/app';
import { createDatabaseManager } from '../../src/infrastructure/database/sequelize';

const configEnv = (workerEnabled?: boolean) => ({
  NODE_ENV: 'test',
  JWT_ACCESS_SECRET: 'aggregator-worker-unit-access-secret-12345',
  JWT_REFRESH_SECRET: 'aggregator-worker-unit-refresh-secret-12345',
  ...(workerEnabled === undefined ? {} : { AGGREGATOR_RETRY_WORKER_ENABLED: String(workerEnabled) }),
});

describe('aggregator retry worker', () => {
  it('processes a bounded due batch and keeps running after a per-event failure', async () => {
    const repository = {
      listDueEventIds: jest.fn().mockResolvedValue([
        { id: 'event-1', restaurantId: 'restaurant-1' },
        { id: 'event-2', restaurantId: 'restaurant-2' },
      ]),
    } as unknown as AggregatorEventRepository;
    const processor = {
      processDueEvent: jest.fn()
        .mockRejectedValueOnce(new Error('sensitive internal detail'))
        .mockResolvedValueOnce(true),
    };
    const logger = { error: jest.fn() };
    const worker = new AggregatorRetryWorker(repository, processor, logger as never, {
      pollIntervalMs: 5000,
      batchSize: 2,
    });

    await expect(worker.runOnce(new Date('2026-10-16T00:00:00Z'))).resolves.toBe(1);

    expect(repository.listDueEventIds).toHaveBeenCalledWith(new Date('2026-10-16T00:00:00Z'), 2);
    expect(processor.processDueEvent).toHaveBeenCalledTimes(2);
    expect(logger.error).toHaveBeenCalledWith(
      { eventId: 'event-1', errorCode: 'AGGREGATOR_RETRY_EVENT_FAILED' },
      expect.any(String),
    );
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain('sensitive internal detail');
  });

  it('stops its polling loop without waiting for the next interval', async () => {
    const repository = {
      listDueEventIds: jest.fn().mockResolvedValue([]),
    } as unknown as AggregatorEventRepository;
    const processor = { processDueEvent: jest.fn() };
    const worker = new AggregatorRetryWorker(repository, processor, { error: jest.fn() } as never, {
      pollIntervalMs: 5000,
      batchSize: 10,
    });

    worker.start();
    await new Promise<void>((resolve) => setImmediate(resolve));
    await worker.stop();

    expect(repository.listDueEventIds).toHaveBeenCalledTimes(1);
  });

  it('rejects unsafe polling options', () => {
    const repository = { listDueEventIds: jest.fn() } as unknown as AggregatorEventRepository;
    expect(() => new AggregatorRetryWorker(repository, { processDueEvent: jest.fn() }, { error: jest.fn() } as never, {
      pollIntervalMs: 10,
      batchSize: 1,
    })).toThrow('poll interval');
    expect(() => new AggregatorRetryWorker(repository, { processDueEvent: jest.fn() }, { error: jest.fn() } as never, {
      pollIntervalMs: 1000,
      batchSize: 101,
    })).toThrow('batch size');
  });

  it('keeps the retry worker disabled by default and only wires it when explicitly enabled', async () => {
    const defaults = loadConfig(configEnv());
    expect(defaults.aggregatorRetryWorker?.enabled).toBe(false);

    const databaseConfig = {
      enabled: true,
      host: '127.0.0.1',
      port: 5432,
      name: 'aggregator_worker_unit_test',
      user: 'test',
      password: 'test',
      poolMin: 0,
      poolMax: 1,
      idleTimeoutMillis: 1000,
      connectionTimeoutMillis: 1000,
    };
    const databaseManager = createDatabaseManager(databaseConfig);
    const aggregatorRuntime = { adapters: [], orderIngress: { createOrder: jest.fn() } };
    const disabledApp = createApp({ config: defaults, databaseManager, aggregatorRuntime });
    expect(disabledApp.locals['aggregatorRetryWorker']).toBeUndefined();

    const enabled = loadConfig(configEnv(true));
    const enabledApp = createApp({
      config: { ...enabled, database: databaseConfig },
      databaseManager,
      aggregatorRuntime,
    });
    expect(enabledApp.locals['aggregatorRetryWorker']).toBeInstanceOf(AggregatorRetryWorker);
    await databaseManager.close();
  });
});
