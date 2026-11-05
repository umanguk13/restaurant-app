import { aggregatorRuntimeTarget, assertAggregatorRuntimeIdentity } from '../helpers/aggregator-runtime-target';
import { randomUUID } from 'crypto';

const host: NodeJS.ProcessEnv = {
  AGGREGATOR_RUNTIME: '1', DB_HOST: '127.0.0.1', DB_PORT: '55480',
  DB_NAME: 'restaurant_prompt080_claim_fencing', DB_USER: 'prompt080_runtime', DB_PASSWORD: randomUUID(),
};
const container: NodeJS.ProcessEnv = {
  ...host, AGGREGATOR_CONTAINER_RUNTIME: '1', DB_HOST: 'prompt085-postgres', DB_PORT: '5432',
  DB_NAME: 'restaurant_prompt085_claim_fencing', DB_USER: 'prompt085_runtime',
  PROMPT085_SYSTEM_IDENTIFIER: '123456789', PROMPT085_SERVER_ADDRESS: '172.30.0.2',
  PROMPT085_POSTGRES_CONTAINER_ID: 'a'.repeat(64), PROMPT085_PROJECT: 'restaurant-prompt085-aggregator',
  PROMPT085_RESOURCES_VERIFIED: '1',
};

describe('explicit aggregator runtime targets', () => {
  it('preserves the exact Prompt 080 host path', () => {
    expect(aggregatorRuntimeTarget(host)).toMatchObject({ container: false, host: '127.0.0.1', port: '55480' });
    expect(() => aggregatorRuntimeTarget({ ...host, DB_HOST: 'prompt085-postgres' })).toThrow();
  });
  it('requires both container opt-in and independent identity evidence', () => {
    expect(aggregatorRuntimeTarget(container).container).toBe(true);
    for (const key of ['AGGREGATOR_RUNTIME', 'AGGREGATOR_CONTAINER_RUNTIME', 'DB_PASSWORD',
      'PROMPT085_SYSTEM_IDENTIFIER', 'PROMPT085_SERVER_ADDRESS', 'PROMPT085_POSTGRES_CONTAINER_ID',
      'PROMPT085_PROJECT', 'PROMPT085_RESOURCES_VERIFIED']) {
      expect(() => aggregatorRuntimeTarget({ ...container, [key]: '' })).toThrow();
    }
  });
  it('rejects fallback, URL, shared and unexpected targets before connection', () => {
    for (const change of [
      { DATABASE_URL: 'postgres://invalid' }, { DB_NAME: 'restaurant_prompt070_aggregator_runtime' },
      { DB_HOST: 'localhost' }, { DB_PORT: '55480' }, { DB_USER: 'postgres' },
      { AGGREGATOR_CONTAINER_RUNTIME: 'true' }, { PROMPT085_SYSTEM_IDENTIFIER: 'unknown' },
    ]) expect(() => aggregatorRuntimeTarget({ ...container, ...change })).toThrow();
  });
  it('checks the connected system identifier, address, port, version, database and user', () => {
    const identity = {
      database_name: 'restaurant_prompt085_claim_fencing', database_user: 'prompt085_runtime', system_identifier: '123456789',
      server_address: '172.30.0.2', server_port: 5432, server_version: 180000,
    };
    expect(assertAggregatorRuntimeIdentity(identity, container)).toEqual(identity);
    for (const change of [
      { system_identifier: '987654321' }, { server_address: '172.30.0.3' }, { server_port: 5433 },
      { database_name: 'other' }, { database_user: 'other' }, { server_version: 170000 },
    ]) {
      expect(() => assertAggregatorRuntimeIdentity({ ...identity, ...change }, container)).toThrow('unexpected database/server identity');
    }
    expect(() => assertAggregatorRuntimeIdentity(undefined, container)).toThrow();
  });
});
