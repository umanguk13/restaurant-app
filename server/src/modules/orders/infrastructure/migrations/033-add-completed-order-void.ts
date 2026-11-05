import { DataTypes, QueryInterface } from 'sequelize';

const previousOrderStatuses = ['DRAFT', 'PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED'];

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(`
    ALTER TYPE enum_orders_status ADD VALUE IF NOT EXISTS 'VOIDED';
    ALTER TYPE enum_order_status_history_from_status ADD VALUE IF NOT EXISTS 'VOIDED';
    ALTER TYPE enum_order_status_history_to_status ADD VALUE IF NOT EXISTS 'VOIDED';
  `);
  await queryInterface.addColumn('orders', 'voided_at', { type: DataTypes.DATE, allowNull: true });
  await queryInterface.addColumn('orders', 'void_reason', { type: DataTypes.STRING(500), allowNull: true });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(`
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM orders WHERE status::text = 'VOIDED')
        OR EXISTS (
          SELECT 1 FROM order_status_history
          WHERE from_status::text = 'VOIDED' OR to_status::text = 'VOIDED'
        ) THEN
        RAISE EXCEPTION 'Cannot roll back completed-order void migration while VOIDED orders or history exist';
      END IF;
    END;
    $$;
  `);
  await queryInterface.removeColumn('orders', 'void_reason');
  await queryInterface.removeColumn('orders', 'voided_at');
  await queryInterface.sequelize.query(`
    ALTER TABLE orders ALTER COLUMN status DROP DEFAULT;
    ALTER TABLE orders ALTER COLUMN status TYPE TEXT USING status::text;
    ALTER TABLE order_status_history ALTER COLUMN from_status TYPE TEXT USING from_status::text;
    ALTER TABLE order_status_history ALTER COLUMN to_status TYPE TEXT USING to_status::text;

    DROP TYPE enum_order_status_history_from_status;
    DROP TYPE enum_order_status_history_to_status;
    DROP TYPE enum_orders_status;

    CREATE TYPE enum_orders_status AS ENUM (${previousOrderStatuses.map((status) => `'${status}'`).join(', ')});
    CREATE TYPE enum_order_status_history_from_status AS ENUM (${previousOrderStatuses.map((status) => `'${status}'`).join(', ')});
    CREATE TYPE enum_order_status_history_to_status AS ENUM (${previousOrderStatuses.map((status) => `'${status}'`).join(', ')});

    ALTER TABLE orders ALTER COLUMN status TYPE enum_orders_status USING status::enum_orders_status;
    ALTER TABLE orders ALTER COLUMN status SET DEFAULT 'DRAFT'::enum_orders_status;
    ALTER TABLE order_status_history ALTER COLUMN from_status TYPE enum_order_status_history_from_status USING from_status::enum_order_status_history_from_status;
    ALTER TABLE order_status_history ALTER COLUMN to_status TYPE enum_order_status_history_to_status USING to_status::enum_order_status_history_to_status;
  `);
}
