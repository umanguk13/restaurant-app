import { randomUUID } from 'crypto';
import { QueryTypes, Sequelize, Transaction } from 'sequelize';
import bcrypt from 'bcryptjs';
import { AppConfig } from '../../config/app.config';

export type InitialAdminBootstrapResult =
  | 'disabled'
  | 'created'
  | 'already_completed'
  | 'skipped_existing_users';

export async function bootstrapInitialAdmin(
  sequelize: Sequelize,
  bootstrap: AppConfig['initialAdminBootstrap'],
  passwordSaltRounds: number,
): Promise<InitialAdminBootstrapResult> {
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS application_bootstrap (
      name VARCHAR(100) PRIMARY KEY,
      status VARCHAR(40) NOT NULL,
      completed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  return sequelize.transaction(async (transaction: Transaction) => {
    const completed = await sequelize.query<{ status: string }>(
      'SELECT status FROM application_bootstrap WHERE name = $1',
      { bind: ['initial-admin'], type: QueryTypes.SELECT, transaction },
    );
    if (completed.length > 0) {
      return completed[0].status === 'created' ? 'already_completed' : 'skipped_existing_users';
    }

    const users = await sequelize.query<{ exists: boolean }>(
      'SELECT EXISTS (SELECT 1 FROM users) AS exists',
      { type: QueryTypes.SELECT, transaction },
    );
    if (users[0]?.exists) {
      await recordBootstrap(sequelize, transaction, 'skipped_existing_users');
      return 'skipped_existing_users';
    }

    if (!bootstrap) return 'disabled';

    const organizationId = randomUUID();
    const userId = randomUUID();
    const roleId = randomUUID();
    const workspaceId = randomUUID();
    const restaurantId = randomUUID();
    const outletId = randomUUID();
    const now = new Date();
    const passwordHash = await bcrypt.hash(bootstrap.password, passwordSaltRounds);

    await sequelize.query(
      `INSERT INTO organizations (id, name, code, status, "createdAt", "updatedAt", "deletedAt")
       VALUES ($1, $2, $3, 'ACTIVE', $4, $4, NULL)`,
      { bind: [organizationId, bootstrap.organizationName, bootstrap.organizationCode, now], transaction },
    );
    // The UI needs one selectable location before any restaurant can be administered.
    await sequelize.query(
      `INSERT INTO workspaces (id, organization_id, name, code, status, "createdAt", "updatedAt", "deletedAt")
       VALUES ($1, $2, 'Main Workspace', 'MAIN', 'ACTIVE', $3, $3, NULL)`,
      { bind: [workspaceId, organizationId, now], transaction },
    );
    await sequelize.query(
      `INSERT INTO restaurants (id, workspace_id, name, code, legal_name, status, timezone, currency, locale, "createdAt", "updatedAt", "deletedAt")
       VALUES ($1, $2, $3, 'MAIN', NULL, 'ACTIVE', 'Asia/Kolkata', 'INR', 'en-IN', $4, $4, NULL)`,
      { bind: [restaurantId, workspaceId, bootstrap.organizationName, now], transaction },
    );
    await sequelize.query(
      `INSERT INTO outlets (id, restaurant_id, name, code, address_line1, city, country, status, timezone, currency, "createdAt", "updatedAt", "deletedAt")
       VALUES ($1, $2, 'Main Outlet', 'MAIN', 'To be updated', 'To be updated', 'India', 'ACTIVE', 'Asia/Kolkata', 'INR', $3, $3, NULL)`,
      { bind: [outletId, restaurantId, now], transaction },
    );
    await sequelize.query(
      `INSERT INTO users (id, organization_id, email, first_name, last_name, display_name, phone, password_hash, status, "createdAt", "updatedAt", "deletedAt")
       VALUES ($1, $2, $3, $4, $5, NULL, NULL, $6, 'ACTIVE', $7, $7, NULL)`,
      { bind: [userId, organizationId, bootstrap.email, bootstrap.firstName, bootstrap.lastName, passwordHash, now], transaction },
    );
    await sequelize.query(
      `INSERT INTO roles (id, organization_id, name, code, description, status, "createdAt", "updatedAt", "deletedAt")
       VALUES ($1, $2, 'Initial Administrator', 'INITIAL_ADMIN', 'Initial organization administrator', 'ACTIVE', $3, $3, NULL)`,
      { bind: [roleId, organizationId, now], transaction },
    );
    await sequelize.query(
      `INSERT INTO user_role_assignments (id, user_id, role_id, scope_type, scope_id, "createdAt", "updatedAt", "deletedAt")
       VALUES ($1, $2, $3, 'ORGANIZATION', $4, $5, $5, NULL)`,
      { bind: [randomUUID(), userId, roleId, organizationId, now], transaction },
    );
    await sequelize.query(
      `INSERT INTO role_permissions (id, role_id, permission_id, "createdAt", "updatedAt", "deletedAt")
       SELECT gen_random_uuid(), $1, id, $2, $2, NULL
       FROM permissions
       WHERE status = 'ACTIVE'
         AND domain NOT IN ('aggregator-integrations', 'aggregator-events')`,
      { bind: [roleId, now], transaction },
    );
    await recordBootstrap(sequelize, transaction, 'created');
    return 'created';
  });
}

async function recordBootstrap(
  sequelize: Sequelize,
  transaction: Transaction,
  status: 'created' | 'skipped_existing_users',
): Promise<void> {
  await sequelize.query(
    'INSERT INTO application_bootstrap (name, status) VALUES ($1, $2)',
    { bind: ['initial-admin', status], transaction },
  );
}
