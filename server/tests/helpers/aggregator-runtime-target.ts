import { isIP } from 'net';
import { QueryTypes, Sequelize } from 'sequelize';

export function aggregatorRuntimeTarget(env: NodeJS.ProcessEnv) {
  const container = env.AGGREGATOR_CONTAINER_RUNTIME === '1';
  const target = container
    ? { host: 'prompt085-postgres', port: '5432', name: 'restaurant_prompt085_claim_fencing', user: 'prompt085_runtime' }
    : { host: '127.0.0.1', port: '55480', name: 'restaurant_prompt080_claim_fencing', user: 'prompt080_runtime' };
  if (env.AGGREGATOR_RUNTIME !== '1'
    || env.DB_HOST !== target.host || env.DB_PORT !== target.port
    || env.DB_NAME !== target.name || env.DB_USER !== target.user
    || !env.DB_PASSWORD || env.DATABASE_URL
    || (env.AGGREGATOR_CONTAINER_RUNTIME && !container)) {
    throw new Error('Aggregator PostgreSQL runtime requires the explicitly provisioned disposable database target.');
  }
  if (container && (!/^\d+$/.test(env.PROMPT085_SYSTEM_IDENTIFIER ?? '')
    || isIP(env.PROMPT085_SERVER_ADDRESS ?? '') === 0
    || !/^[a-f0-9]{64}$/.test(env.PROMPT085_POSTGRES_CONTAINER_ID ?? '')
    || env.PROMPT085_PROJECT !== 'restaurant-prompt085-aggregator'
    || env.PROMPT085_RESOURCES_VERIFIED !== '1')) {
    throw new Error('Prompt 085 requires independently verified Compose resources and PostgreSQL server identity.');
  }
  return { ...target, container };
}

interface RuntimeIdentity {
  database_name: string; database_user: string; system_identifier?: string; server_address?: string;
  server_port?: number; server_version?: number;
}

export function assertAggregatorRuntimeIdentity(identity: RuntimeIdentity | undefined, env: NodeJS.ProcessEnv) {
  const target = aggregatorRuntimeTarget(env);
  if (!identity || identity.database_name !== target.name || identity.database_user !== target.user
    || (target.container && (identity.system_identifier !== env.PROMPT085_SYSTEM_IDENTIFIER
      || identity.server_address !== env.PROMPT085_SERVER_ADDRESS || identity.server_port !== 5432
      || !identity.server_version || identity.server_version < 180000 || identity.server_version >= 190000))) {
    throw new Error('Aggregator PostgreSQL runtime connected to an unexpected database/server identity.');
  }
  return identity;
}

export async function verifyAggregatorRuntimeIdentity(sequelize: Sequelize, env: NodeJS.ProcessEnv) {
  const target = aggregatorRuntimeTarget(env);
  const [identity] = await sequelize.query<RuntimeIdentity>(
    target.container ? `SELECT current_database() AS database_name, current_user AS database_user,
      (SELECT system_identifier::text FROM pg_control_system()) AS system_identifier,
      host(inet_server_addr()) AS server_address, inet_server_port() AS server_port,
      current_setting('server_version_num')::int AS server_version`
      : 'SELECT current_database() AS database_name, current_user AS database_user',
    { type: QueryTypes.SELECT },
  );
  return assertAggregatorRuntimeIdentity(identity, env);
}
