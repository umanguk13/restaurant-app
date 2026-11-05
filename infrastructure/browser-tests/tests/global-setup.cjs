const { randomBytes, randomUUID } = require('node:crypto');
const { mkdir, writeFile } = require('node:fs/promises');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { Client } = require('pg');
const { assertMigrationsMatch } = require('../migration-verification.cjs');

function assertEnvironment() {
  for (const key of [
    'DB_HOST',
    'DB_NAME',
    'DB_USER',
    'DB_PASSWORD',
    'PROMPT100_SYSTEM_IDENTIFIER',
    'PROMPT100_SERVER_ADDRESS',
    'PROMPT100_EXPECTED_MIGRATIONS_B64',
    'PROMPT100_FIXTURE_FILE',
  ]) {
    if (!process.env[key]) throw new Error(`Missing verified Prompt 100 runner setting: ${key}`);
  }
}

async function insertTenant(client, organization, workspace, restaurants, outlets) {
  await client.query(
    `INSERT INTO organizations (id, name, code, status, "createdAt", "updatedAt")
     VALUES ($1, $2, $3, 'ACTIVE', now(), now())`,
    [organization.id, organization.name, organization.code],
  );
  await client.query(
    `INSERT INTO workspaces (id, organization_id, name, code, status, "createdAt", "updatedAt")
     VALUES ($1, $2, $3, $4, 'ACTIVE', now(), now())`,
    [workspace.id, organization.id, workspace.name, workspace.code],
  );
  for (const restaurant of restaurants) {
    await client.query(
      `INSERT INTO restaurants
        (id, workspace_id, name, code, legal_name, status, timezone, currency, locale, "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, NULL, 'ACTIVE', 'Asia/Kolkata', 'INR', 'en-IN', now(), now())`,
      [restaurant.id, workspace.id, restaurant.name, restaurant.code],
    );
  }
  for (const outlet of outlets) {
    await client.query(
      `INSERT INTO outlets
        (id, restaurant_id, name, code, address_line1, address_line2, city, state, country,
         postal_code, phone, email, status, timezone, currency, "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, '1 Test Street', NULL, 'Test City', NULL, 'IN',
         NULL, NULL, NULL, 'ACTIVE', 'Asia/Kolkata', 'INR', now(), now())`,
      [outlet.id, outlet.restaurantId, outlet.name, outlet.code],
    );
  }
}

async function insertUser(client, user, passwordHash, organizationId, scope, permissionIds) {
  const roleId = randomUUID();
  await client.query(
    `INSERT INTO users
      (id, organization_id, email, first_name, last_name, display_name, phone, password_hash,
       status, "createdAt", "updatedAt")
     VALUES ($1, $2, $3, $4, $5, $6, NULL, $7, 'ACTIVE', now(), now())`,
    [user.id, organizationId, user.email, 'Prompt', user.roleName, user.roleName, passwordHash],
  );
  await client.query(
    `INSERT INTO roles
      (id, organization_id, name, code, description, status, "createdAt", "updatedAt")
     VALUES ($1, $2, $3, $4, $5, 'ACTIVE', now(), now())`,
    [roleId, organizationId, user.roleName, `p100-${randomUUID()}`, 'Disposable Prompt 100 acceptance role.'],
  );
  await client.query(
    `INSERT INTO user_role_assignments
      (id, user_id, role_id, scope_type, scope_id, "createdAt", "updatedAt")
     VALUES ($1, $2, $3, $4, $5, now(), now())`,
    [randomUUID(), user.id, roleId, scope.type, scope.id],
  );
  for (const permissionId of permissionIds) {
    await client.query(
      `INSERT INTO role_permissions (id, role_id, permission_id, "createdAt", "updatedAt")
       VALUES ($1, $2, $3, now(), now())`,
      [randomUUID(), roleId, permissionId],
    );
  }
}

async function main() {
  assertEnvironment();
  await mkdir('/tmp/prompt100-evidence', { recursive: true, mode: 0o700 });
  const client = new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    connectionTimeoutMillis: 5000,
  });
  await client.connect();
  let transactionOpen = false;
  try {
    const identity = await client.query(
      `SELECT current_database() AS database_name, current_user AS database_user,
        (SELECT system_identifier::text FROM pg_control_system()) AS system_identifier,
        host(inet_server_addr()) AS server_address, inet_server_port() AS server_port,
        current_setting('server_version_num')::int AS server_version`,
    );
    const observed = identity.rows[0];
    if (observed.database_name !== process.env.DB_NAME ||
        observed.database_user !== process.env.DB_USER ||
        observed.system_identifier !== process.env.PROMPT100_SYSTEM_IDENTIFIER ||
        observed.server_address !== process.env.PROMPT100_SERVER_ADDRESS ||
        observed.server_port !== 5432 ||
        observed.server_version < 180000 || observed.server_version >= 190000) {
      throw new Error('Browser fixture connection did not match the independently verified disposable PostgreSQL identity.');
    }

    const requiredMigrations = JSON.parse(
      Buffer.from(process.env.PROMPT100_EXPECTED_MIGRATIONS_B64, 'base64').toString('utf8'),
    );
    const migrations = await client.query('SELECT name FROM schema_migrations ORDER BY name');
    const appliedMigrations = migrations.rows.map((row) => row.name);
    assertMigrationsMatch(requiredMigrations, appliedMigrations);
    const initialData = await client.query(
      `SELECT (SELECT count(*) FROM organizations) + (SELECT count(*) FROM users) +
        (SELECT count(*) FROM workspaces) + (SELECT count(*) FROM restaurants) AS fixture_rows`,
    );
    if (Number(initialData.rows[0].fixture_rows) !== 0) {
      throw new Error('Refusing to seed Prompt 100 data into a non-empty disposable database.');
    }

    const suffix = randomUUID();
    const password = randomBytes(32).toString('base64url');
    const passwordHash = await bcrypt.hash(password, 10);
    const organizationA = { id: randomUUID(), name: `Prompt 100 Organization ${suffix.slice(0, 8)}`, code: `P100-A-${suffix}` };
    const workspaceA = { id: randomUUID(), name: 'Prompt 100 Workspace A', code: `P100-WA-${suffix}` };
    const workspaceEmpty = { id: randomUUID(), name: 'Prompt 100 Empty Workspace', code: `P100-WE-${suffix}` };
    const organizationB = { id: randomUUID(), name: `Prompt 100 Organization B ${suffix.slice(0, 8)}`, code: `P100-B-${suffix}` };
    const workspaceB = { id: randomUUID(), name: 'Prompt 100 Workspace B', code: `P100-WB-${suffix}` };
    const restaurantsA = Array.from({ length: 21 }, (_, index) => ({
      id: randomUUID(),
      name: `Prompt 100 Restaurant ${String(index + 1).padStart(2, '0')}`,
      code: `P100-R${String(index + 1).padStart(2, '0')}-${suffix}`,
    }));
    const restaurantB = {
      id: randomUUID(),
      name: `Prompt 100 Foreign Restaurant ${suffix.slice(0, 8)}`,
      code: `P100-RB-${suffix}`,
    };
    const outletsA = [0, 1].map((index) => ({
      id: randomUUID(),
      restaurantId: restaurantsA[index].id,
      name: `Prompt 100 Outlet A${index + 1}`,
      code: `P100-OA${index + 1}-${suffix}`,
    }));
    const pagedOutlets = Array.from({ length: 20 }, (_, index) => ({
      id: randomUUID(),
      restaurantId: restaurantsA[0].id,
      name: `Prompt 100 Paged Outlet ${String(index + 1).padStart(2, '0')}`,
      code: `P100-OP${index + 1}-${suffix}`,
    }));
    const outletB = {
      id: randomUUID(),
      restaurantId: restaurantB.id,
      name: `Prompt 100 Foreign Outlet ${suffix.slice(0, 8)}`,
      code: `P100-OB-${suffix}`,
    };

    const adminA = { id: randomUUID(), email: `prompt100-admin-a-${suffix}@example.com`, roleName: 'Organization Administrator' };
    const restrictedA = { id: randomUUID(), email: `prompt100-restricted-${suffix}@example.com`, roleName: 'Outlet Read Only' };
    const adminB = { id: randomUUID(), email: `prompt100-admin-b-${suffix}@example.com`, roleName: 'Foreign Organization Administrator' };
    const administratorPermissions = [
      'organizations.read.organization',
      'workspaces.read.organization',
      'restaurants.read.organization',
      'restaurants.read.workspace',
      'restaurants.create.workspace',
      'restaurants.read.restaurant',
      'restaurants.update.restaurant',
      'outlets.read.restaurant',
      'outlets.create.restaurant',
      'outlets.read.outlet',
      'outlets.update.outlet',
    ];
    const restrictedPermissions = ['outlets.read.outlet'];
    const requiredCodes = [...new Set([...administratorPermissions, ...restrictedPermissions])];

    await client.query('BEGIN');
    transactionOpen = true;
    await insertTenant(client, organizationA, workspaceA, restaurantsA, [...outletsA, ...pagedOutlets]);
    await client.query(
      `INSERT INTO workspaces (id, organization_id, name, code, status, "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, 'ACTIVE', now(), now())`,
      [workspaceEmpty.id, organizationA.id, workspaceEmpty.name, workspaceEmpty.code],
    );
    await insertTenant(client, organizationB, workspaceB, [restaurantB], [outletB]);

    const permissionResult = await client.query(
      'SELECT id, code FROM permissions WHERE code = ANY($1::varchar[]) AND status = $2',
      [requiredCodes, 'ACTIVE'],
    );
    const permissionIdsByCode = new Map(permissionResult.rows.map((permission) => [permission.code, permission.id]));
    const missingPermissions = requiredCodes.filter((code) => !permissionIdsByCode.has(code));
    if (missingPermissions.length) throw new Error(`Required existing permissions are missing: ${missingPermissions.join(', ')}`);

    await insertUser(
      client,
      adminA,
      passwordHash,
      organizationA.id,
      { type: 'ORGANIZATION', id: organizationA.id },
      administratorPermissions.map((code) => permissionIdsByCode.get(code)),
    );
    await insertUser(
      client,
      restrictedA,
      passwordHash,
      organizationA.id,
      { type: 'OUTLET', id: outletsA[0].id },
      restrictedPermissions.map((code) => permissionIdsByCode.get(code)),
    );
    await insertUser(
      client,
      adminB,
      passwordHash,
      organizationB.id,
      { type: 'ORGANIZATION', id: organizationB.id },
      administratorPermissions.map((code) => permissionIdsByCode.get(code)),
    );
    await client.query('COMMIT');
    transactionOpen = false;

    const fixture = {
      password,
      organizationA,
      organizationB,
      workspaceA,
      workspaceEmpty,
      workspaceB,
      restaurantA: restaurantsA[0],
      restaurantA2: restaurantsA[1],
      restaurantA21: restaurantsA[20],
      restaurantsA,
      restaurantB,
      outletA1: outletsA[0],
      outletA2: outletsA[1],
      lastPagedOutlet: pagedOutlets[19],
      outletB,
      adminA,
      restrictedA,
      adminB,
      createdRestaurantCode: `P100-CREATED-R-${suffix}`,
      createdRestaurantName: `Prompt 100 Created Restaurant ${suffix.slice(0, 8)}`,
      updatedRestaurantName: `Prompt 100 Updated Restaurant ${suffix.slice(0, 8)}`,
      createdOutletCode: `P100-CREATED-O-${suffix}`,
      createdOutletName: `Prompt 100 Created Outlet ${suffix.slice(0, 8)}`,
      updatedOutletName: `Prompt 100 Updated Outlet ${suffix.slice(0, 8)}`,
    };
    const target = process.env.PROMPT100_FIXTURE_FILE;
    await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
    await writeFile(target, JSON.stringify(fixture), { mode: 0o600 });
    await writeFile('/tmp/prompt100-evidence/database.json', JSON.stringify({
      identity: observed,
      requiredMigrations,
      migrations: appliedMigrations,
      initialFixtureRows: Number(initialData.rows[0].fixture_rows),
      roles: [
        { name: adminA.roleName, scope: 'ORGANIZATION A', permissions: administratorPermissions },
        { name: restrictedA.roleName, scope: 'OUTLET A1', permissions: restrictedPermissions },
        { name: adminB.roleName, scope: 'ORGANIZATION B', permissions: administratorPermissions },
      ],
    }, null, 2), { mode: 0o600 });
    process.stdout.write('Prompt 100 synthetic fixture setup passed; verified PostgreSQL identity and 36 migrations; credentials withheld.\n');
  } catch (error) {
    if (transactionOpen) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        throw new AggregateError([error, rollbackError], 'Fixture setup failed and its transaction could not be rolled back.');
      }
    }
    throw error;
  } finally {
    await client.end();
  }
}

module.exports = main;
