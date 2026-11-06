import { PoolClient } from 'pg';
import bcrypt from 'bcryptjs';

/**
 * Database migrations for PostgreSQL
 * These tables are created based on the models defined in models/index.ts
 */

export async function runMigrations(client: PoolClient): Promise<void> {
  try {
    console.log('Running database migrations...');

    // Create companies table
    await client.query(`
      CREATE TABLE IF NOT EXISTS companies (
        company_id SERIAL PRIMARY KEY,
        company_name VARCHAR(150) NOT NULL,
        registration_no VARCHAR(100),
        gst_no VARCHAR(50),
        address TEXT,
        city VARCHAR(50),
        state VARCHAR(50),
        pincode VARCHAR(10),
        contact_phone VARCHAR(20),
        contact_email VARCHAR(100),
        status TEXT CHECK (status IN ('ACTIVE','INACTIVE')) DEFAULT 'ACTIVE',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await client.query(`ALTER TABLE companies ADD COLUMN IF NOT EXISTS status TEXT`);
    await client.query(`ALTER TABLE companies ADD COLUMN IF NOT EXISTS city VARCHAR(50)`);
    await client.query(`ALTER TABLE companies ADD COLUMN IF NOT EXISTS state VARCHAR(50)`);
    await client.query(`ALTER TABLE companies ADD COLUMN IF NOT EXISTS pincode VARCHAR(10)`);
    console.log('✓ Companies table created');

    // Create roles table
    await client.query(`
      CREATE TABLE IF NOT EXISTS roles (
        role_id SERIAL PRIMARY KEY,
        role_name VARCHAR(50) UNIQUE NOT NULL,
        description TEXT
      )
    `);
    console.log('✓ Roles table created');

    await client.query(`
      CREATE TABLE IF NOT EXISTS permissions (
        permission_id SERIAL PRIMARY KEY,
        permission_key VARCHAR(100) UNIQUE NOT NULL,
        permission_name VARCHAR(150) NOT NULL,
        description TEXT
      )
    `);
    console.log('✓ Permissions table created');

    await client.query(`
      CREATE TABLE IF NOT EXISTS role_permissions (
        role_id INTEGER NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
        permission_id INTEGER NOT NULL REFERENCES permissions(permission_id) ON DELETE CASCADE,
        PRIMARY KEY (role_id, permission_id)
      )
    `);
    console.log('✓ Role permissions table created');

    await client.query(`
      CREATE TABLE IF NOT EXISTS company_permissions (
        company_id INTEGER NOT NULL REFERENCES companies(company_id) ON DELETE CASCADE,
        permission_id INTEGER NOT NULL REFERENCES permissions(permission_id) ON DELETE CASCADE,
        PRIMARY KEY (company_id, permission_id)
      )
    `);
    console.log('✓ Company permissions table created');

    // Preserve legacy users data by renaming the old schema if it still exists
    await client.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1
          FROM information_schema.tables
          WHERE table_schema = 'public'
            AND table_name = 'users'
        ) AND EXISTS (
          SELECT 1
          FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = 'users'
            AND column_name = 'id'
        ) AND NOT EXISTS (
          SELECT 1
          FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = 'users'
            AND column_name = 'user_id'
        ) THEN
          ALTER TABLE users RENAME TO users_legacy;
        END IF;
      END $$;
    `);

    await client.query(`
      INSERT INTO roles (role_name, description) VALUES
      ('SUPER_ADMIN','Manages all companies'),
      ('ADMIN','Company admin'),
      ('ACCOUNTS','Accounts user'),
      ('MANAGER','Operations manager'),
      ('AGENT','Sales agent')
      ON CONFLICT (role_name) DO NOTHING;
    `);

    await client.query(`
      INSERT INTO permissions (permission_key, permission_name, description) VALUES
      ('company.read','Read companies','Can view company data'),
      ('company.write','Manage companies','Can create and update company data'),
      ('user.read','Read users','Can view users'),
      ('user.write','Manage users','Can create and update users'),
      ('project.read','Read projects','Can view project data'),
      ('project.write','Manage projects','Can create and update project data'),
      ('sales.read','Read sales','Can view sales data'),
      ('sales.write','Manage sales','Can create and update sales data'),
      ('report.read','Read reports','Can access reports'),
      ('customer.read','Read customers','Can view customer data'),
      ('customer.write','Manage customers','Can edit customer data'),
      ('customer.create','Create customers','Can create customer data'),
      ('customer.delete','Delete customers','Can delete customer data'),
      ('inquiry.read','Read inquiries','Can view inquiry data'),
      ('inquiry.write','Manage inquiries','Can edit inquiry data'),
      ('inquiry.create','Create inquiries','Can create inquiry data'),
      ('inquiry.delete','Delete inquiries','Can delete inquiry data'),
      ('unit.read','Read units','Can view unit data'),
      ('unit.write','Manage units','Can edit unit data'),
      ('unit.create','Create units','Can create unit data'),
      ('unit.delete','Delete units','Can delete unit data'),
      ('payment.read','Read payments','Can view payment data'),
      ('payment.write','Manage payments','Can edit payment data'),
      ('payment.create','Create payments','Can create payment data'),
      ('payment.delete','Delete payments','Can delete payment data'),
      ('document.read','Read documents','Can view document data'),
      ('document.write','Manage documents','Can edit document data'),
      ('document.create','Create documents','Can create document data'),
      ('document.delete','Delete documents','Can delete document data'),
      ('commission.read','Read commissions','Can view commission data'),
      ('commission.write','Manage commissions','Can edit commission data'),
      ('commission.create','Create commissions','Can create commission data'),
      ('commission.delete','Delete commissions','Can delete commission data'),
      ('portal.read','Read portals','Can view portal data'),
      ('portal.write','Manage portals','Can edit portal data'),
      ('portal.create','Create portals','Can create portal data'),
      ('portal.delete','Delete portals','Can delete portal data'),
      ('role.read','Read roles','Can view role data'),
      ('role.write','Manage roles','Can edit role data'),
      ('role.create','Create roles','Can create role data'),
      ('role.delete','Delete roles','Can delete role data')
      ON CONFLICT (permission_key) DO NOTHING;
    `);

    // Create users table
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        user_id SERIAL PRIMARY KEY,
        company_id INTEGER REFERENCES companies(company_id),
        role_id INTEGER NOT NULL REFERENCES roles(role_id),
        full_name VARCHAR(100),
        username VARCHAR(50) UNIQUE NOT NULL,
        email VARCHAR(255),
        password_hash VARCHAR(255) NOT NULL,
        status TEXT CHECK (status IN ('ACTIVE','INACTIVE')) DEFAULT 'ACTIVE',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS company_id INTEGER`);
    await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS role_id INTEGER`);
    await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(100)`);
    await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS username VARCHAR(50)`);
    await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(255)`);
    await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255)`);
    await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS status TEXT`);
    console.log('✓ Users table created');

    await client.query(`
      CREATE TABLE IF NOT EXISTS user_roles (
        user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
        role_id INTEGER NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
        PRIMARY KEY (user_id, role_id)
      )
    `);
    await client.query(
      `INSERT INTO user_roles (user_id, role_id)
       SELECT user_id, role_id
       FROM users
       WHERE role_id IS NOT NULL
       ON CONFLICT (user_id, role_id) DO NOTHING`,
    );
    console.log('✓ User roles table created');

    await client.query(`
      CREATE TABLE IF NOT EXISTS portals (
        portal_id SERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL REFERENCES companies(company_id),
        portal_name VARCHAR(150) NOT NULL,
        portal_slug VARCHAR(150) NOT NULL,
        status TEXT CHECK (status IN ('ACTIVE','INACTIVE','DELETED')) DEFAULT 'ACTIVE',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (company_id, portal_slug)
      )
    `);
    await client.query(`ALTER TABLE portals ADD COLUMN IF NOT EXISTS company_id INTEGER`);
    await client.query(`ALTER TABLE portals ADD COLUMN IF NOT EXISTS portal_name VARCHAR(150)`);
    await client.query(`ALTER TABLE portals ADD COLUMN IF NOT EXISTS portal_slug VARCHAR(150)`);
    await client.query(`ALTER TABLE portals ADD COLUMN IF NOT EXISTS status TEXT`);
    await client.query(`ALTER TABLE portals ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`);
    console.log('✓ Portals table created');

    await client.query(`
      CREATE TABLE IF NOT EXISTS portal_settings (
        portal_id INTEGER PRIMARY KEY REFERENCES portals(portal_id) ON DELETE CASCADE,
        settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await client.query(`ALTER TABLE portal_settings ADD COLUMN IF NOT EXISTS settings_json JSONB NOT NULL DEFAULT '{}'::jsonb`);
    await client.query(`ALTER TABLE portal_settings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`);
    console.log('✓ Portal settings table created');

    await client.query(`
      CREATE TABLE IF NOT EXISTS portal_users (
        portal_id INTEGER NOT NULL REFERENCES portals(portal_id) ON DELETE CASCADE,
        user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
        assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (portal_id, user_id)
      )
    `);
    await client.query(`ALTER TABLE portal_users ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`);
    console.log('✓ Portal users table created');

    // Create agents table
    await client.query(`
      CREATE TABLE IF NOT EXISTS agents (
        agent_id SERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL REFERENCES companies(company_id),
        user_id INTEGER UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
        agent_name VARCHAR(100),
        commission_percent DECIMAL(5,2),
        status TEXT CHECK (status IN ('ACTIVE','INACTIVE')) DEFAULT 'ACTIVE'
      )
    `);
    await client.query(`ALTER TABLE agents ADD COLUMN IF NOT EXISTS company_id INTEGER`);
    await client.query(`ALTER TABLE agents ADD COLUMN IF NOT EXISTS user_id INTEGER`);
    await client.query(`ALTER TABLE agents ADD COLUMN IF NOT EXISTS agent_name VARCHAR(100)`);
    await client.query(`ALTER TABLE agents ADD COLUMN IF NOT EXISTS commission_percent DECIMAL(5,2)`);
    await client.query(`ALTER TABLE agents ADD COLUMN IF NOT EXISTS status TEXT`);
    await client.query(`
      INSERT INTO agents (company_id, user_id, agent_name, status)
      SELECT u.company_id, u.user_id, u.full_name, 'ACTIVE'
      FROM users u
      INNER JOIN roles r ON r.role_id = u.role_id
      WHERE r.role_name = 'AGENT'
        AND u.company_id IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM agents a WHERE a.user_id = u.user_id)
    `);
    console.log('✓ Agents table created');

    // Create customers table
    await client.query(`
      CREATE TABLE IF NOT EXISTS customers (
        customer_id SERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL REFERENCES companies(company_id),
        full_name VARCHAR(100),
        phone VARCHAR(15),
        email VARCHAR(100),
        address TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS company_id INTEGER`);
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS full_name VARCHAR(100)`);
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS phone VARCHAR(15)`);
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS email VARCHAR(100)`);
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS address TEXT`);
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS city VARCHAR(50)`);
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS state VARCHAR(50)`);
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS pincode VARCHAR(10)`);
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS aadhar_number VARCHAR(12)`);
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS pan_number VARCHAR(10)`);
    await client.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`);
    console.log('✓ Customers table created');

    // Create projects table
    await client.query(`
      CREATE TABLE IF NOT EXISTS projects (
        project_id SERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL REFERENCES companies(company_id),
        project_name VARCHAR(100),
        project_type TEXT CHECK (project_type IN ('PLOT','APARTMENT','BUNGALOW','MIXED')),
        location VARCHAR(200),
        description TEXT,
        total_units INTEGER DEFAULT 0,
        start_date DATE,
        expected_completion DATE,
        status TEXT CHECK (status IN ('PLANNING','ACTIVE','COMPLETED','ON_HOLD','CANCELLED')) DEFAULT 'ACTIVE',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await client.query(`ALTER TABLE projects ADD COLUMN IF NOT EXISTS company_id INTEGER`);
    await client.query(`ALTER TABLE projects ADD COLUMN IF NOT EXISTS project_name VARCHAR(100)`);
    await client.query(`ALTER TABLE projects ADD COLUMN IF NOT EXISTS project_type TEXT`);
    await client.query(`
      ALTER TABLE projects DROP CONSTRAINT IF EXISTS projects_project_type_check;
      ALTER TABLE projects ADD CONSTRAINT projects_project_type_check
        CHECK (project_type IN ('FLAT', 'PLOT', 'APARTMENT', 'BUNGALOW', 'MIXED'));
    `);
    await client.query(`ALTER TABLE projects ADD COLUMN IF NOT EXISTS location VARCHAR(200)`);
    await client.query(`ALTER TABLE projects ADD COLUMN IF NOT EXISTS description TEXT`);
    await client.query(`ALTER TABLE projects ADD COLUMN IF NOT EXISTS total_units INTEGER DEFAULT 0`);
    await client.query(`ALTER TABLE projects ADD COLUMN IF NOT EXISTS start_date DATE`);
    await client.query(`ALTER TABLE projects ADD COLUMN IF NOT EXISTS expected_completion DATE`);
    await client.query(`ALTER TABLE projects ADD COLUMN IF NOT EXISTS status TEXT`);
    await client.query(`ALTER TABLE projects ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`);
    console.log('✓ Projects table created');

    // Create units table
    await client.query(`
      CREATE TABLE IF NOT EXISTS units (
        unit_id SERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL REFERENCES companies(company_id),
        project_id INTEGER NOT NULL REFERENCES projects(project_id),
        unit_type TEXT CHECK (unit_type IN ('PLOT','FLAT','BUNGALOW')),
        unit_no VARCHAR(50),
        area_sqft DECIMAL(10,2),
        price DECIMAL(14,2),
        sale_price DECIMAL(14,2),
        status TEXT CHECK (status IN ('AVAILABLE','BOOKED','SOLD','CANCELLED')) DEFAULT 'AVAILABLE',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await client.query(`ALTER TABLE units ADD COLUMN IF NOT EXISTS company_id INTEGER`);
    await client.query(`ALTER TABLE units ADD COLUMN IF NOT EXISTS project_id INTEGER`);
    await client.query(`ALTER TABLE units ADD COLUMN IF NOT EXISTS unit_type TEXT`);
    await client.query(`ALTER TABLE units ADD COLUMN IF NOT EXISTS unit_number VARCHAR(50)`);
    await client.query(`ALTER TABLE units ADD COLUMN IF NOT EXISTS size_sqft DECIMAL(10,2)`);
    await client.query(`ALTER TABLE units ADD COLUMN IF NOT EXISTS base_price DECIMAL(14,2)`);
    await client.query(`ALTER TABLE units ADD COLUMN IF NOT EXISTS sale_price DECIMAL(14,2)`);
    await client.query(`ALTER TABLE units ADD COLUMN IF NOT EXISTS unit_no VARCHAR(50)`);
    await client.query(`ALTER TABLE units ADD COLUMN IF NOT EXISTS area_sqft DECIMAL(10,2)`);
    await client.query(`ALTER TABLE units ADD COLUMN IF NOT EXISTS price DECIMAL(14,2)`);
    await client.query(`ALTER TABLE units ADD COLUMN IF NOT EXISTS status TEXT`);
    await client.query(`ALTER TABLE units ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`);
    console.log('✓ Units table created');

    // Create unit details table
    await client.query(`
      CREATE TABLE IF NOT EXISTS unit_details (
        detail_id SERIAL PRIMARY KEY,
        unit_id INTEGER UNIQUE REFERENCES units(unit_id) ON DELETE CASCADE,
        bhk INTEGER,
        bathrooms INTEGER,
        balconies INTEGER,
        parking_slots INTEGER,
        furnishing TEXT CHECK (furnishing IN ('YES','NO')),
        garden_area_sqft DECIMAL(8,2)
      )
    `);
    await client.query(`ALTER TABLE unit_details ADD COLUMN IF NOT EXISTS unit_id INTEGER`);
    await client.query(`ALTER TABLE unit_details ADD COLUMN IF NOT EXISTS bhk INTEGER`);
    await client.query(`ALTER TABLE unit_details ADD COLUMN IF NOT EXISTS bathrooms INTEGER`);
    await client.query(`ALTER TABLE unit_details ADD COLUMN IF NOT EXISTS parking_spaces INTEGER`);
    await client.query(`ALTER TABLE unit_details ADD COLUMN IF NOT EXISTS floor_number INTEGER`);
    await client.query(`ALTER TABLE unit_details ADD COLUMN IF NOT EXISTS amenities TEXT`);
    await client.query(`ALTER TABLE unit_details ADD COLUMN IF NOT EXISTS balconies INTEGER`);
    await client.query(`ALTER TABLE unit_details ADD COLUMN IF NOT EXISTS parking_slots INTEGER`);
    await client.query(`ALTER TABLE unit_details ADD COLUMN IF NOT EXISTS furnishing TEXT`);
    await client.query(`ALTER TABLE unit_details ADD COLUMN IF NOT EXISTS garden_area_sqft DECIMAL(8,2)`);
    console.log('✓ Unit details table created');

    // Create inquiries table
    await client.query(`
      CREATE TABLE IF NOT EXISTS inquiries (
        inquiry_id SERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL REFERENCES companies(company_id),
        customer_id INTEGER NOT NULL REFERENCES customers(customer_id),
        agent_id INTEGER NOT NULL REFERENCES agents(agent_id),
        project_id INTEGER NOT NULL REFERENCES projects(project_id),
        unit_id INTEGER REFERENCES units(unit_id),
        unit_type TEXT CHECK (unit_type IN ('PLOT','FLAT','BUNGALOW')),
        discussion_notes TEXT,
        next_followup_date DATE,
        followup_status TEXT CHECK (followup_status IN ('PENDING','DONE','NOT_INTERESTED','CONVERTED')) DEFAULT 'PENDING',
        inquiry_status TEXT CHECK (inquiry_status IN ('NEW','FOLLOW_UP','CONVERTED','LOST')) DEFAULT 'NEW',
        inquiry_date DATE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await client.query(`ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS company_id INTEGER`);
    await client.query(`ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS customer_id INTEGER`);
    await client.query(`ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS agent_id INTEGER`);
    await client.query(`ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS project_id INTEGER`);
    await client.query(`ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS unit_id INTEGER`);
    await client.query(`ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS unit_type TEXT`);
    await client.query(`ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS discussion_notes TEXT`);
    await client.query(`ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS next_followup_date DATE`);
    await client.query(`ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS followup_status TEXT`);
    await client.query(`ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS inquiry_status TEXT`);
    await client.query(`ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS inquiry_date DATE`);
    await client.query(`ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`);
    console.log('✓ Inquiries table created');

    // Create sales table
    await client.query(`
      CREATE TABLE IF NOT EXISTS sales (
        sale_id SERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL REFERENCES companies(company_id),
        inquiry_id INTEGER UNIQUE REFERENCES inquiries(inquiry_id),
        unit_id INTEGER UNIQUE NOT NULL REFERENCES units(unit_id),
        customer_id INTEGER NOT NULL REFERENCES customers(customer_id),
        agent_id INTEGER NOT NULL REFERENCES agents(agent_id),
        sale_price DECIMAL(14,2),
        booking_date DATE,
        booking_valid_till DATE,
        sale_status TEXT CHECK (sale_status IN ('BOOKED','REGISTERED','POSSESSION','CANCELLED')) DEFAULT 'BOOKED',
        remarks TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await client.query(`ALTER TABLE sales ADD COLUMN IF NOT EXISTS company_id INTEGER`);
    await client.query(`ALTER TABLE sales ADD COLUMN IF NOT EXISTS inquiry_id INTEGER`);
    await client.query(`ALTER TABLE sales ADD COLUMN IF NOT EXISTS unit_id INTEGER`);
    await client.query(`ALTER TABLE sales ADD COLUMN IF NOT EXISTS customer_id INTEGER`);
    await client.query(`ALTER TABLE sales ADD COLUMN IF NOT EXISTS agent_id INTEGER`);
    await client.query(`ALTER TABLE sales ADD COLUMN IF NOT EXISTS sale_price DECIMAL(14,2)`);
    await client.query(`ALTER TABLE sales ADD COLUMN IF NOT EXISTS booking_date DATE`);
    await client.query(`ALTER TABLE sales ADD COLUMN IF NOT EXISTS booking_valid_till DATE`);
    await client.query(`ALTER TABLE sales ADD COLUMN IF NOT EXISTS sale_status TEXT`);
    await client.query(`ALTER TABLE sales ADD COLUMN IF NOT EXISTS remarks TEXT`);
    await client.query(`ALTER TABLE sales ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`);
    console.log('✓ Sales table created');

    // Create payments table
    await client.query(`
      CREATE TABLE IF NOT EXISTS payments (
        payment_id SERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL REFERENCES companies(company_id),
        sale_id INTEGER REFERENCES sales(sale_id) ON DELETE CASCADE,
        amount DECIMAL(14,2),
        payment_date DATE,
        payment_mode TEXT,
        payment_status TEXT CHECK (payment_status IN ('PENDING','VERIFIED','REJECTED')) DEFAULT 'PENDING',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await client.query(`ALTER TABLE payments ADD COLUMN IF NOT EXISTS company_id INTEGER`);
    await client.query(`ALTER TABLE payments ADD COLUMN IF NOT EXISTS sale_id INTEGER`);
    await client.query(`ALTER TABLE payments ADD COLUMN IF NOT EXISTS amount DECIMAL(14,2)`);
    await client.query(`ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_date DATE`);
    await client.query(`ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_mode TEXT`);
    await client.query(`ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_status TEXT`);
    await client.query(`ALTER TABLE payments ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`);
    console.log('✓ Payments table created');

    // Create commissions table
    await client.query(`
      CREATE TABLE IF NOT EXISTS commissions (
        commission_id SERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL REFERENCES companies(company_id),
        sale_id INTEGER NOT NULL REFERENCES sales(sale_id),
        agent_id INTEGER NOT NULL REFERENCES agents(agent_id),
        commission_amount DECIMAL(14,2),
        payout_status TEXT CHECK (payout_status IN ('PENDING','PAID')) DEFAULT 'PENDING'
      )
    `);
    await client.query(`ALTER TABLE commissions ADD COLUMN IF NOT EXISTS company_id INTEGER`);
    await client.query(`ALTER TABLE commissions ADD COLUMN IF NOT EXISTS sale_id INTEGER`);
    await client.query(`ALTER TABLE commissions ADD COLUMN IF NOT EXISTS agent_id INTEGER`);
    await client.query(`ALTER TABLE commissions ADD COLUMN IF NOT EXISTS commission_amount DECIMAL(14,2)`);
    await client.query(`ALTER TABLE commissions ADD COLUMN IF NOT EXISTS payout_status TEXT`);
    console.log('✓ Commissions table created');

    await client.query(`
      CREATE TABLE IF NOT EXISTS inquiry_followups (
        followup_id SERIAL PRIMARY KEY,
        inquiry_id INTEGER NOT NULL REFERENCES inquiries(inquiry_id) ON DELETE CASCADE,
        company_id INTEGER NOT NULL REFERENCES companies(company_id),
        notes TEXT,
        followup_date DATE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('✓ Inquiry followups table created');

    await client.query(`
      CREATE TABLE IF NOT EXISTS sale_milestones (
        milestone_id SERIAL PRIMARY KEY,
        sale_id INTEGER NOT NULL REFERENCES sales(sale_id) ON DELETE CASCADE,
        company_id INTEGER NOT NULL REFERENCES companies(company_id),
        milestone_name VARCHAR(150) NOT NULL,
        amount DECIMAL(14,2),
        due_date DATE,
        status TEXT CHECK (status IN ('PENDING','PAID','OVERDUE')) DEFAULT 'PENDING',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('✓ Sale milestones table created');

    await client.query(`
      CREATE TABLE IF NOT EXISTS documents (
        document_id SERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL REFERENCES companies(company_id),
        sale_id INTEGER REFERENCES sales(sale_id) ON DELETE SET NULL,
        document_name VARCHAR(150) NOT NULL,
        document_type VARCHAR(100),
        document_url TEXT,
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('✓ Documents table created');

    // Create trigger function to mark unit sold on sale insert
    await client.query(`
      CREATE OR REPLACE FUNCTION trg_unit_sold_fn()
      RETURNS TRIGGER AS $$
      BEGIN
          UPDATE units SET status='SOLD' WHERE unit_id = NEW.unit_id;
          RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);

    await client.query('DROP TRIGGER IF EXISTS trg_unit_sold ON sales');

    await client.query(`
      CREATE TRIGGER trg_unit_sold
      AFTER INSERT ON sales
      FOR EACH ROW
      EXECUTE FUNCTION trg_unit_sold_fn();
    `);

    await seedDefaultLogin(client);

    console.log('✓ All migrations completed successfully');
  } catch (error) {
    console.error('✗ Migration error:', error);
    throw error;
  }
}

async function seedDefaultLogin(client: PoolClient): Promise<void> {
  const companyName = 'Umang Demo Company';
  const username = 'umang@test.cm';
  const password = 'password123';

  const companyResult = await client.query(
    'SELECT company_id FROM companies WHERE company_name = $1 LIMIT 1',
    [companyName],
  );

  let companyId = companyResult.rows[0]?.company_id as number | undefined;
  if (!companyId) {
    const insertedCompany = await client.query(
      `INSERT INTO companies (company_name, contact_email, contact_phone, status)
       VALUES ($1, $2, $3, 'ACTIVE')
       RETURNING company_id`,
      [companyName, username, '9999999999'],
    );
    companyId = insertedCompany.rows[0]?.company_id as number;
  }

  const roleResult = await client.query(
    'SELECT role_id FROM roles WHERE role_name = $1 LIMIT 1',
    ['SUPER_ADMIN'],
  );
  const roleId = roleResult.rows[0]?.role_id as number | undefined;
  if (!roleId || !companyId) {
    throw new Error('Unable to seed default login account');
  }

  const userResult = await client.query(
    'SELECT user_id FROM users WHERE username = $1 LIMIT 1',
    [username],
  );

  if (!userResult.rows[0]) {
    const passwordHash = await bcrypt.hash(password, 10);
    await client.query(
      `INSERT INTO users (company_id, role_id, full_name, username, password_hash, status)
       VALUES ($1, $2, $3, $4, $5, 'ACTIVE')`,
      [companyId, roleId, 'Umang', username, passwordHash],
    );
    console.log(`✓ Seeded default login user: ${username}`);
  }
}

/**
 * Drop all tables (use for development/testing only)
 */
export async function dropAllTables(client: PoolClient): Promise<void> {
  try {
    await client.query('DROP TABLE IF EXISTS portal_users CASCADE');
    await client.query('DROP TABLE IF EXISTS portal_settings CASCADE');
    await client.query('DROP TABLE IF EXISTS portals CASCADE');
    await client.query('DROP TABLE IF EXISTS role_permissions CASCADE');
    await client.query('DROP TABLE IF EXISTS user_roles CASCADE');
    await client.query('DROP TABLE IF EXISTS permissions CASCADE');
    await client.query('DROP TABLE IF EXISTS commissions CASCADE');
    await client.query('DROP TABLE IF EXISTS payments CASCADE');
    await client.query('DROP TABLE IF EXISTS sales CASCADE');
    await client.query('DROP TABLE IF EXISTS inquiries CASCADE');
    await client.query('DROP TABLE IF EXISTS unit_details CASCADE');
    await client.query('DROP TABLE IF EXISTS units CASCADE');
    await client.query('DROP TABLE IF EXISTS projects CASCADE');
    await client.query('DROP TABLE IF EXISTS customers CASCADE');
    await client.query('DROP TABLE IF EXISTS agents CASCADE');
    await client.query('DROP TABLE IF EXISTS users CASCADE');
    await client.query('DROP TABLE IF EXISTS roles CASCADE');
    await client.query('DROP TABLE IF EXISTS companies CASCADE');
    await client.query('DROP TABLE IF EXISTS users_legacy CASCADE');
    await client.query('DROP TABLE IF EXISTS inquiry_followups CASCADE');
    await client.query('DROP TABLE IF EXISTS sale_milestones CASCADE');
    await client.query('DROP TABLE IF EXISTS documents CASCADE');
    await client.query('DROP TABLE IF EXISTS properties CASCADE');
    console.log('✓ All tables dropped');
  } catch (error) {
    console.error('✗ Error dropping tables:', error);
    throw error;
  }
}
