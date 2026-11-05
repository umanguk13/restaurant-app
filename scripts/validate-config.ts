import { loadConfig } from '../server/src/config/env';

try {
  const config = loadConfig();
  process.stdout.write(`configuration valid (${config.environment})\n`);
} catch {
  process.stderr.write('configuration invalid; set required environment fields and retry\n');
  process.exitCode = 1;
}
