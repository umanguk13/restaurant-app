import { loadConfig } from '../../config';
import { createDatabaseManager } from './sequelize';
import { MigrationRunner } from './migration-runner';
import { withDatabaseMigrationLock } from './startup';

async function main(): Promise<void> {
  const command = process.argv[2] ?? 'up';
  const config = loadConfig();
  const databaseManager = createDatabaseManager(config.database);
  const sequelize = databaseManager.connect();

  if (!sequelize) {
    throw new Error('Database is not configured');
  }

  const runner = new MigrationRunner(sequelize);
  if (command === 'up') await withDatabaseMigrationLock(config.database, () => runner.up());
  else if (command === 'down') await withDatabaseMigrationLock(config.database, () => runner.down());
  else if (command === 'status') console.log(JSON.stringify(await runner.status(), null, 2));
  else throw new Error(`Unknown migration command: ${command}`);

  await databaseManager.close();
}

if (require.main === module) {
  void main().catch((error) => {
    // eslint-disable-next-line no-console
    console.error(error);
    process.exit(1);
  });
}
