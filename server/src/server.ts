import 'dotenv/config';
import http from 'http';
import { createApp } from './app';
import { loadConfig } from './config';
import { createDatabaseManager } from './infrastructure/database/sequelize';
import { RealtimeGateway } from './modules/realtime/infrastructure/websocket/gateway';
import { RedisPlatform } from './infrastructure/redis/platform';
import { AppConfig } from './config/app.config';
import { createLogger } from './shared/logger/logger';
import { AggregatorRetryWorker } from './modules/integration/application/aggregator-retry-worker';
import { MigrationRunner } from './infrastructure/database/migration-runner';
import { ensureDatabaseExists, withDatabaseMigrationLock } from './infrastructure/database/startup';
import { bootstrapInitialAdmin } from './infrastructure/database/initial-admin-bootstrap';

interface RuntimeHandles {
  server: http.Server;
  databaseManager: ReturnType<typeof createDatabaseManager>;
  redisPlatform: RedisPlatform;
  realtimeGateway: RealtimeGateway;
  aggregatorRetryWorker?: AggregatorRetryWorker;
  shutdownTimeoutMs: number;
  logger: ReturnType<typeof createLogger>;
}

let runtime: RuntimeHandles | undefined;
let shutdownPromise: Promise<void> | undefined;
let processHandlersInstalled = false;

async function closeWithin(promise: Promise<unknown>, timeoutMs: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([promise.then(() => undefined, () => undefined), new Promise<void>((resolve) => { timer = setTimeout(resolve, timeoutMs); })]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function shutdownServer(exitCode = 0): Promise<void> {
  if (shutdownPromise) return shutdownPromise;
  const current = runtime;
  if (!current) return Promise.resolve();
  shutdownPromise = (async () => {
    const timeout = current.shutdownTimeoutMs;
    const deadlineAt = Date.now() + timeout;
    const remaining = () => Math.max(1, deadlineAt - Date.now());
    let deadlineReached = false;
    const deadline = setTimeout(() => {
      deadlineReached = true;
      current.logger.error({ statusEvent: 'SHUTDOWN_TIMEOUT' }, 'Shutdown deadline reached; force-closing remaining connections');
      current.server.closeAllConnections?.();
      void current.redisPlatform.close();
      void current.databaseManager.close();
    }, timeout);
    deadline.unref();
    current.logger.info({ statusEvent: 'SHUTDOWN_STARTED', timeoutMs: timeout }, 'Application shutdown started');
    await closeWithin(current.aggregatorRetryWorker?.stop() ?? Promise.resolve(), remaining());
    current.logger.info({ statusEvent: 'SHUTDOWN_AGGREGATOR_WORKER_STOPPED' }, 'Aggregator retry worker stopped');
    const httpClosed = new Promise<void>((resolve) => {
      current.server.close((error) => {
        if (error) current.logger.warn({ errorCode: 'HTTP_CLOSE_FAILED' }, 'HTTP server close reported an error');
        resolve();
      });
    });
    current.logger.info({ statusEvent: 'SHUTDOWN_HTTP_STOPPED' }, 'Stopped accepting new HTTP connections');
    await closeWithin(current.realtimeGateway.close(), remaining());
    current.logger.info({ statusEvent: 'SHUTDOWN_REALTIME_CLOSED' }, 'Realtime gateway closed');
    await closeWithin(httpClosed, remaining());
    await closeWithin(current.redisPlatform.close(), remaining());
    current.logger.info({ statusEvent: 'SHUTDOWN_REDIS_CLOSED' }, 'Redis connections closed');
    await closeWithin(current.databaseManager.close(), remaining());
    current.logger.info({ statusEvent: 'SHUTDOWN_DATABASE_CLOSED' }, 'PostgreSQL connections closed');
    clearTimeout(deadline);
    if (processHandlersInstalled) {
      process.off('SIGINT', handleSignal);
      process.off('SIGTERM', handleSignal);
      process.off('message', handleSupervisorMessage);
      process.off('uncaughtException', handleUncaughtException);
      process.off('unhandledRejection', handleUnhandledRejection);
      processHandlersInstalled = false;
    }
    runtime = undefined;
    process.exitCode = deadlineReached ? 1 : exitCode;
    current.logger.info({ statusEvent: 'SHUTDOWN_COMPLETED', exitCode: process.exitCode }, 'Application shutdown completed');
  })();
  return shutdownPromise;
}

function handleSignal(): void { void shutdownServer(0); }
function handleSupervisorMessage(message: unknown): void {
  if (message && typeof message === 'object' && 'command' in message && (message as { command?: unknown }).command === 'shutdown') void shutdownServer(0);
}
function handleUncaughtException(error: Error): void {
  runtime?.logger.fatal({ errorName: error.name, errorCode: 'UNCAUGHT_EXCEPTION' }, 'Uncaught exception; shutting down');
  void shutdownServer(1);
}
function handleUnhandledRejection(): void {
  runtime?.logger.fatal({ errorCode: 'UNHANDLED_REJECTION' }, 'Unhandled rejection; shutting down');
  void shutdownServer(1);
}

export async function startServer(config: AppConfig = loadConfig()): Promise<http.Server> {
  if (runtime) throw new Error('Application server is already running.');
  shutdownPromise = undefined;
  const logger = createLogger(config.serviceName, config.environment, config.logLevel);
  const databaseManager = createDatabaseManager(config.database);
  let databaseStartupStep = 'database bootstrap';
  try {
    if (config.database.enabled) {
      await ensureDatabaseExists(config.database);
      databaseStartupStep = 'database connection';
      await databaseManager.authenticate();
      databaseStartupStep = 'database migrations';
      const sequelize = databaseManager.getSequelize();
      if (!sequelize) throw new Error('PostgreSQL connection was not initialized.');
      const migrationRunner = new MigrationRunner(sequelize);
      const adminBootstrapResult = await withDatabaseMigrationLock(config.database, async () => {
        await migrationRunner.up();
        return bootstrapInitialAdmin(
          sequelize,
          config.initialAdminBootstrap,
          config.auth.passwordSaltRounds,
        );
      });
      if (adminBootstrapResult === 'created') {
        logger.info({ statusEvent: 'INITIAL_ADMIN_BOOTSTRAPPED' }, 'Initial administrator account created');
      } else if (adminBootstrapResult === 'skipped_existing_users') {
        logger.warn({ statusEvent: 'INITIAL_ADMIN_BOOTSTRAP_SKIPPED' }, 'Initial administrator bootstrap skipped because users already exist');
      } else if (adminBootstrapResult === 'disabled') {
        logger.warn({ statusEvent: 'INITIAL_ADMIN_BOOTSTRAP_NOT_CONFIGURED' }, 'No initial administrator is configured; set the INITIAL_ADMIN_* environment variables to provision one on an empty database');
      }
    }
  } catch (error) {
    const cause = error instanceof Error ? { errorName: error.name } : {};
    const databaseErrorCode = getDatabaseErrorCode(error);
    logger.fatal(
      { errorCode: 'POSTGRES_STARTUP_UNAVAILABLE', startupStep: databaseStartupStep, ...cause, databaseErrorCode },
      'Required PostgreSQL startup check failed',
    );
    await databaseManager.close();
    throw new Error('Required PostgreSQL startup check failed.');
  }
  let app: ReturnType<typeof createApp>;
  try { app = createApp({ config, databaseManager, logger }); }
  catch {
    logger.fatal({ errorCode: 'APPLICATION_INITIALIZATION_FAILED' }, 'Application initialization failed');
    await databaseManager.close();
    throw new Error('Application initialization failed.');
  }
  const redisPlatform = app.locals['redisPlatform'] as RedisPlatform;
  await redisPlatform.start();
  const server = http.createServer(app);
  const security = config.security ?? { trustProxy: false, hstsEnabled: config.environment === 'production', contentSecurityPolicyEnabled: true, shutdownTimeoutMs: 15000, requestTimeoutMs: 30000, headersTimeoutMs: 15000, keepAliveTimeoutMs: 5000 };
  server.requestTimeout = security.requestTimeoutMs;
  server.headersTimeout = security.headersTimeoutMs;
  server.keepAliveTimeout = security.keepAliveTimeoutMs;
  const realtimeGateway = app.locals['realtimeGateway'] as RealtimeGateway;
  const aggregatorRetryWorker = app.locals['aggregatorRetryWorker'] as AggregatorRetryWorker | undefined;
  realtimeGateway.attach(server);
  runtime = { server, databaseManager, redisPlatform, realtimeGateway, aggregatorRetryWorker, shutdownTimeoutMs: security.shutdownTimeoutMs, logger };

  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(config.port, config.host, () => { server.off('error', reject); resolve(); });
    });
  } catch {
    runtime = undefined;
    await realtimeGateway.close();
    await redisPlatform.close();
    await databaseManager.close();
    logger.fatal({ errorCode: 'HTTP_STARTUP_FAILED' }, 'HTTP listener failed to start');
    throw new Error('HTTP listener failed to start.');
  }
  logger.info({ host: config.host, port: (server.address() as { port?: number } | null)?.port ?? config.port, version: config.serviceVersion, buildVersion: config.buildVersion ?? config.serviceVersion, statusEvent: 'APPLICATION_STARTED' }, 'Application started');

  aggregatorRetryWorker?.start();
  processHandlersInstalled = true;
  process.on('SIGINT', handleSignal);
  process.on('SIGTERM', handleSignal);
  process.on('message', handleSupervisorMessage);
  process.on('uncaughtException', handleUncaughtException);
  process.on('unhandledRejection', handleUnhandledRejection);

  return server;
}

function getDatabaseErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  if ('code' in error && typeof error.code === 'string') return error.code;
  const nestedErrors = [
    'original' in error ? error.original : undefined,
    'parent' in error ? error.parent : undefined,
    'cause' in error ? error.cause : undefined,
  ];
  for (const nested of nestedErrors) {
    if (typeof nested === 'object' && nested !== null && 'code' in nested && typeof nested.code === 'string') {
      return nested.code;
    }
  }
  return undefined;
}

if (require.main === module) {
  void startServer().catch((error) => {
    console.error('Failed to start server due to invalid configuration or unavailable required dependencies.');
    process.exit(1);
  });
}