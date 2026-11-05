import { QueryInterface } from 'sequelize';

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(`
    CREATE UNIQUE INDEX order_idempotency_keys_scope_unique_idx
    ON order_idempotency_keys (restaurant_id, idempotency_key)
    WHERE outlet_id IS NULL
  `);
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query('DROP INDEX order_idempotency_keys_scope_unique_idx');
}
