import * as dotenv from 'dotenv';
import { closeDatabase, getClient, initializeDatabase, runMigrations } from './index';

dotenv.config();

async function main(): Promise<void> {
  await initializeDatabase();

  const client = await getClient();
  try {
    await runMigrations(client);
  } finally {
    client.release();
  }

  await closeDatabase();
}

void main()
  .then(() => {
    console.log('✓ Migration process finished');
    process.exit(0);
  })
  .catch(async (error) => {
    console.error('✗ Migration process failed:', error);
    try {
      await closeDatabase();
    } finally {
      process.exit(1);
    }
  });
