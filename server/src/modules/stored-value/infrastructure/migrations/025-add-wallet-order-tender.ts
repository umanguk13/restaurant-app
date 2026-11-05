import { QueryInterface } from 'sequelize';

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query("ALTER TYPE \"enum_order_payments_payment_method\" ADD VALUE IF NOT EXISTS 'WALLET'");
  await queryInterface.sequelize.query("ALTER TYPE \"enum_order_payments_payment_method\" ADD VALUE IF NOT EXISTS 'GIFT_CARD'");
}

export async function down(_queryInterface: QueryInterface): Promise<void> {
  // PostgreSQL enum values are intentionally retained for backward compatibility.
}
