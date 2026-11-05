import { spawnSync } from 'child_process';
import { QueryTypes } from 'sequelize';
import { createDatabaseManager } from '../../src/infrastructure/database/sequelize';
import { MigrationRunner } from '../../src/infrastructure/database/migration-runner';
import { aggregatorRuntimeTarget, verifyAggregatorRuntimeIdentity } from './aggregator-runtime-target';

async function main() {
  const target = aggregatorRuntimeTarget(process.env);
  if (!target.container) throw new Error('This runner requires the explicit Prompt 085 container mode.');
  const manager = createDatabaseManager({
    enabled: true, host: target.host, port: Number(target.port), name: target.name, user: target.user,
    password: process.env.DB_PASSWORD!, poolMin: 0, poolMax: 2, idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000, ssl: false, sslRejectUnauthorized: true,
  });
  try {
    await manager.authenticate();
    const sequelize = manager.getSequelize()!;
    const identity = await verifyAggregatorRuntimeIdentity(sequelize, process.env);
    console.log('Verified disposable PostgreSQL identity:', JSON.stringify(identity));
    const tables = await sequelize.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`,
      { type: QueryTypes.SELECT },
    );
    console.log('Initial public tables:', JSON.stringify(tables));
    if (tables.length !== 0) throw new Error('Prompt 085 requires a newly initialized empty disposable database.');
    const runner = new MigrationRunner(sequelize);
    console.log('Initial migration status:', JSON.stringify(await runner.status()));
    await runner.up();
    const status = await runner.status();
    console.log('Applied migration status:', JSON.stringify(status));
    if (status.some((entry) => !entry.applied)
      || status.at(-2)?.name !== '035-enforce-null-outlet-order-idempotency'
      || status.at(-1)?.name !== '036-fence-aggregator-event-claims') {
      throw new Error('Unexpected migration state after supported MigrationRunner.up().');
    }
  } finally {
    await manager.close();
  }
  const authContextRuntime = process.env.PROMPT085_AUTH_CONTEXT_RUNTIME === '1';
  const runtimeTest = authContextRuntime
    ? 'server/tests/integration/auth-context.postgres.runtime.test.ts'
    : 'server/tests/integration/aggregator.postgres.runtime.test.ts';
  const testEnvironment = authContextRuntime
    ? { ...process.env, AUTH_CONTEXT_RUNTIME: '1' }
    : process.env;
  console.log(`Running isolated PostgreSQL suite: ${runtimeTest}`);
  const result = spawnSync(process.execPath, [
    'node_modules/jest/bin/jest.js', '--config', 'server/jest.config.cjs', '--runInBand',
    '--runTestsByPath', runtimeTest, '--verbose',
  ], { stdio: 'inherit', env: testEnvironment });
  if (result.error) throw result.error;
  if (result.signal || result.status !== 0) throw new Error(`PostgreSQL runtime suite failed (exit=${result.status}, signal=${result.signal}).`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Prompt 085 runner failed with a non-Error value.');
  process.exitCode = 1;
});
