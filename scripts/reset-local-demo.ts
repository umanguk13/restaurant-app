import { randomBytes, randomUUID, createHash } from 'crypto';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'fs';
import { resolve } from 'path';
import { Client } from 'pg';
import bcrypt from 'bcryptjs';
import { parse } from 'dotenv';

const databaseName = 'resturant-app';
const preservedTables = new Set([
  'schema_migrations', 'permissions',
  'workforce_metric_catalog', 'feedback_flags', 'aggregator_integrations', 'aggregator_external_events',
]);
type Row = Record<string, unknown>;
type Scope = 'ORGANIZATION' | 'RESTAURANT' | 'OUTLET';
interface Login {
  role: string;
  code: string;
  email: string;
  password: string;
  userId: string;
  scopeType: Scope;
  scopeId: string;
}
interface Context {
  organization_id: string;
  workspace_id: string;
  restaurant_id: string;
  outlet_id: string;
}

export function assertLocalTarget(environment: string, host: string, name: string, confirmation: string): void {
  if (environment !== 'development' || !['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)
    || name !== databaseName || confirmation !== `--confirm-reset=${databaseName}`) {
    throw new Error('Reset requires development, a loopback host, resturant-app, and --confirm-reset=resturant-app.');
  }
}

export function deletionOrder(tables: string[], foreignKeys: Array<{ child: string; parent: string }>): string[] {
  const remaining = new Set(tables);
  const result: string[] = [];
  while (remaining.size) {
    const leaves = [...remaining].filter((table) => !foreignKeys.some(
      ({ child, parent }) => parent === table && child !== parent && remaining.has(child),
    ));
    if (!leaves.length) throw new Error('Foreign-key cycle detected; reset refused.');
    for (const table of leaves) {
      remaining.delete(table);
      result.push(table);
    }
  }
  return result;
}

function quote(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

export async function resetLocalDemo(): Promise<void> {
  const env = { ...parse(readFileSync(resolve('.env'))), ...process.env };
  const url = env.DATABASE_URL ? new URL(env.DATABASE_URL) : undefined;
  const host = url?.hostname ?? env.DB_HOST ?? '';
  const name = url ? decodeURIComponent(url.pathname.slice(1)) : env.DB_NAME ?? '';
  assertLocalTarget(env.NODE_ENV ?? 'development', host, name, process.argv[2] ?? '');
  const credentialsPath = resolve('.env.demo-logins.json');
  if (existsSync(credentialsPath)) {
    throw new Error('Private .env.demo-logins.json already exists. Move it aside explicitly before another reset.');
  }
  const client = new Client(url ? { connectionString: env.DATABASE_URL } : {
    host, port: Number(env.DB_PORT ?? 5432), database: name, user: env.DB_USER, password: env.DB_PASSWORD,
  });
  const organizationId = randomUUID();
  const workspaces = Array.from({ length: 2 }, () => randomUUID());
  const contexts: Context[] = [];
  const logins: Login[] = [];
  const inserted = new Map<string, number>();
  let transactionOpen = false;
  let credentialsWritten = false;
  let committed = false;
  const insert = async (table: string, values: Row): Promise<string> => {
    const row = { id: randomUUID(), ...values };
    const keys = Object.keys(row);
    try {
      await client.query(
        `INSERT INTO public.${quote(table)} (${keys.map(quote).join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')})`,
        Object.values(row),
      );
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : 'UNKNOWN';
      throw new Error(`Demo insert failed for ${table} (database code ${code}); reset will roll back.`);
    }
    inserted.set(table, (inserted.get(table) ?? 0) + 1);
    return row.id;
  };
  try {
    await client.connect();
    const identity = await client.query<{ database: string; owned: boolean; local: boolean }>(`
      SELECT current_database() AS database, pg_get_userbyid(datdba) = current_user AS owned,
        inet_server_addr() IN ('127.0.0.1'::inet, '::1'::inet) AS local
      FROM pg_database WHERE datname = current_database()
    `);
    if (identity.rows[0]?.database !== databaseName || !identity.rows[0].owned || !identity.rows[0].local) {
      throw new Error('Server database identity, loopback address, or database ownership verification failed.');
    }
    await client.query('BEGIN');
    transactionOpen = true;
    await client.query("SET LOCAL lock_timeout = '5s'");
    await client.query("SELECT pg_advisory_xact_lock(hashtext('restaurant-local-demo-reset'))");
    const allTables = (await client.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
    )).rows.map((row) => row.tablename);
    await client.query(`LOCK TABLE ${allTables.map((table) => `public.${quote(table)}`).join(', ')} IN ACCESS EXCLUSIVE MODE`);
    for (const table of ['aggregator_integrations', 'aggregator_external_events']) {
      const result = await client.query<{ count: string }>(`SELECT count(*) FROM ${quote(table)}`);
      if (Number(result.rows[0].count) !== 0) {
        throw new Error('Aggregator records exist; reset refused rather than changing integration data.');
      }
    }
    const permissions = (await client.query<{ id: string; domain: string; action: string }>(
      `SELECT id, domain, action FROM permissions WHERE status = 'ACTIVE' AND "deletedAt" IS NULL
       AND domain NOT IN ('aggregator-integrations', 'aggregator-events')`,
    )).rows;
    if (!permissions.length) throw new Error('Migrated permission catalog is required; reset refused.');
    const foreignKeys = (await client.query<{ child: string; parent: string }>(`
      SELECT child.relname AS child, parent.relname AS parent
      FROM pg_constraint fk JOIN pg_class child ON child.oid = fk.conrelid
      JOIN pg_class parent ON parent.oid = fk.confrelid
      WHERE fk.contype = 'f' AND fk.connamespace = 'public'::regnamespace
    `)).rows;
    const writable = allTables.filter((table) => !preservedTables.has(table));
    for (const table of deletionOrder(writable, foreignKeys)) {
      await client.query(`DELETE FROM public.${quote(table)}`);
    }
    await insert('organizations', { id: organizationId, name: 'Demo Dining Group', code: 'DEMO', status: 'ACTIVE' });
    for (let w = 0; w < workspaces.length; w++) {
      await insert('workspaces', {
        id: workspaces[w], organization_id: organizationId, name: `${w === 0 ? 'West' : 'South'} Region`,
        code: `REGION-${w + 1}`, status: 'ACTIVE',
      });
      for (let r = 0; r < 3; r++) {
        const restaurantId = await insert('restaurants', {
          workspace_id: workspaces[w], name: `${['Royal Spice', 'Garden Cafe', 'Urban Kitchen'][r]} ${w === 0 ? 'West' : 'South'}`,
          code: `REST-${w + 1}-${r + 1}`, status: 'ACTIVE', timezone: 'Asia/Kolkata', currency: 'INR', locale: 'en-IN',
        });
        await insert('restaurant_settings', {
          restaurant_id: restaurantId, currency: 'INR', timezone: 'Asia/Kolkata', locale: 'en-IN',
        });
        for (let o = 0; o < 3; o++) {
          const outletId = await insert('outlets', {
            restaurant_id: restaurantId, name: ['Main Outlet', 'City Centre', 'Riverside'][o], code: `OUT-${o + 1}`,
            address_line1: `${o + 1} Demo Road`, city: w === 0 ? 'Ahmedabad' : 'Bengaluru', country: 'India',
            status: 'ACTIVE', timezone: 'Asia/Kolkata', currency: 'INR',
          });
          await insert('outlet_settings', {
            outlet_id: outletId, currency: 'INR', timezone: 'Asia/Kolkata', capacity: 40, default_preparation_time: 15,
          });
          contexts.push({ organization_id: organizationId, workspace_id: workspaces[w], restaurant_id: restaurantId, outlet_id: outletId });
        }
      }
    }
    const first = contexts[0];
    const roleSpecs: Array<{ name: string; code: string; email: string; scope: Scope; allow: (domain: string, action: string) => boolean }> = [
      { name: 'Initial Administrator', code: 'INITIAL_ADMIN', email: 'admin', scope: 'ORGANIZATION', allow: () => true },
      { name: 'Platform Super Admin', code: 'PLATFORM_SUPER_ADMIN', email: 'superadmin', scope: 'ORGANIZATION', allow: () => true },
      { name: 'Restaurant Manager', code: 'RESTAURANT_MANAGER', email: 'restaurant.manager', scope: 'RESTAURANT',
        allow: (domain) => !['organizations', 'workspaces', 'users', 'roles', 'permissions', 'integration-diagnostics'].includes(domain) },
      { name: 'Outlet Manager', code: 'OUTLET_MANAGER', email: 'outlet.manager', scope: 'OUTLET',
        allow: (domain) => /^(orders|menu|modifier|tax-categories|kitchen|kot|payments|refunds|inventory|procurement|notifications|outlets|settings)/.test(domain) },
      { name: 'Cashier', code: 'CASHIER', email: 'cashier', scope: 'OUTLET',
        allow: (domain, action) => (['orders', 'payments'].includes(domain) && ['READ', 'CREATE', 'UPDATE', 'PLACE', 'CAPTURE'].includes(action))
          || (/^(menu|modifier|tax-categories)/.test(domain) && action === 'READ') },
      { name: 'Inventory Manager', code: 'INVENTORY_MANAGER', email: 'inventory.manager', scope: 'RESTAURANT',
        allow: (domain, action) => /^(inventory|procurement)/.test(domain) || (domain.startsWith('reporting-') && ['READ', 'EXECUTE', 'EXPORT'].includes(action)) },
      { name: 'Delivery Operations Lead', code: 'DELIVERY_OPERATIONS_LEAD', email: 'delivery.lead', scope: 'RESTAURANT',
        allow: (domain, action) => ['orders', 'customers', 'customer-addresses', 'customer-orders', 'payments'].includes(domain) && action === 'READ' },
    ];
    for (const spec of roleSpecs) {
      const password = `Demo!${randomBytes(15).toString('base64url')}9a`;
      const userId = await insert('users', {
        organization_id: organizationId, email: `${spec.email}@example.com`, first_name: 'Demo', last_name: spec.name,
        password_hash: await bcrypt.hash(password, 12), status: 'ACTIVE',
      });
      const roleId = await insert('roles', {
        organization_id: organizationId, name: spec.name, code: spec.code, description: 'Local disposable demo role', status: 'ACTIVE',
      });
      const scopeId = spec.scope === 'ORGANIZATION' ? organizationId : spec.scope === 'RESTAURANT' ? first.restaurant_id : first.outlet_id;
      await insert('user_role_assignments', { user_id: userId, role_id: roleId, scope_type: spec.scope, scope_id: scopeId });
      const grants = permissions.filter((permission) => spec.allow(permission.domain, permission.action));
      if (!grants.length) throw new Error(`No permissions found for demo role ${spec.code}.`);
      for (const grant of grants) await insert('role_permissions', { role_id: roleId, permission_id: grant.id });
      logins.push({ role: spec.name, code: spec.code, email: `${spec.email}@example.com`, password, userId, scopeType: spec.scope, scopeId });
    }
    const actor = logins[0].userId;
    const today = new Date().toISOString().slice(0, 10);
    const year = Number(today.slice(0, 4));
    const leaveDay = new Date(`${today}T12:00:00Z`);
    leaveDay.setUTCDate(leaveDay.getUTCDate() + ((8 - leaveDay.getUTCDay()) % 7 || 7));
    const leaveDate = leaveDay.toISOString().slice(0, 10);
    const restaurantContexts = contexts.filter((_, index) => index % 3 === 0);
    for (const context of restaurantContexts) {
      const { outlet_id: _outlet, ...tenant } = context;
      const restaurantId = context.restaurant_id;
      const outlets = contexts.filter((item) => item.restaurant_id === restaurantId);
      const menu = await insert('menus', { restaurant_id: restaurantId, name: 'All Day Menu', code: 'ALL_DAY', status: 'ACTIVE', is_default: true });
      await insert('notification_settings', { restaurant_id: restaurantId, email_enabled: false });
      const program = await insert('loyalty_programs', {
        ...tenant, name: 'Demo Rewards', status: 'ACTIVE', points_per_currency_unit: 1, currency_unit: 'INR',
      });
      const itemIds: string[] = [];
      const inventoryIds: string[] = [];
      const unitIds: string[] = [];
      const customerIds: string[] = [];
      const supplierIds: string[] = [];
      for (let i = 0; i < 3; i++) {
        const category = await insert('menu_categories', {
          restaurant_id: restaurantId, menu_id: menu, name: ['Main Course', 'Snacks', 'Drinks'][i], code: `CAT-${i + 1}`, status: 'ACTIVE',
        });
        const tax = await insert('tax_categories', { restaurant_id: restaurantId, name: `Demo Zero Tax ${i + 1}`, code: `TAX-${i + 1}`, rate: 0, is_inclusive: false, status: 'ACTIVE' });
        const item = await insert('menu_items', {
          restaurant_id: restaurantId, menu_id: menu, category_id: category, sku: `MENU-${i + 1}`,
          name: ['Vegetable Rice', 'Paneer Wrap', 'Fresh Lime Soda'][i], status: 'ACTIVE',
          item_type: i === 2 ? 'BEVERAGE' : 'FOOD', is_vegetarian: true, is_vegan: i !== 1,
          is_available: true, tax_category_id: tax, preparation_time_minutes: 10,
        });
        itemIds.push(item);
        await insert('menu_item_prices', { menu_item_id: item, price: [180, 140, 70][i], currency: 'INR', status: 'ACTIVE', is_default: true });
        const group = await insert('modifier_groups', {
          restaurant_id: restaurantId, name: `Extras ${i + 1}`, code: `EXTRA-${i + 1}`, selection_type: 'SINGLE',
          min_selections: 0, max_selections: 1, is_required: false, status: 'ACTIVE',
        });
        await insert('modifiers', { modifier_group_id: group, name: 'Extra portion', code: 'EXTRA', price_adjustment: 20, status: 'ACTIVE' });
        await client.query('INSERT INTO menu_item_modifier_groups (menu_item_id, modifier_group_id, display_order) VALUES ($1, $2, 0)', [item, group]);
        const invCategory = await insert('inventory_categories', { restaurant_id: restaurantId, name: ['Grains', 'Dairy', 'Produce'][i], code: `RAW-${i + 1}` });
        const unit = await insert('inventory_units', { restaurant_id: restaurantId, code: `KG-${i + 1}`, name: `Kilogram ${i + 1}`, symbol: 'kg', unit_type: 'WEIGHT', conversion_factor: 1, precision: 6 });
        unitIds.push(unit);
        inventoryIds.push(await insert('inventory_items', {
          restaurant_id: restaurantId, category_id: invCategory, unit_id: unit, sku: `RAW-${i + 1}`,
          name: ['Rice', 'Paneer', 'Limes'][i], item_type: 'RAW_MATERIAL', minimum_stock_level: 5,
          reorder_level: 10, reorder_quantity: 20, default_cost: [60, 300, 100][i],
        }));
        supplierIds.push(await insert('suppliers', { restaurant_id: restaurantId, name: ['Fresh Farms', 'Dairy Direct', 'Market Produce'][i], code: `SUP-${i + 1}`, currency_code: 'INR' }));
        const customer = await insert('customers', {
          ...tenant, customer_number: `DEMO-CUST-${i + 1}`, first_name: ['Aarav', 'Diya', 'Kabir'][i],
          last_name: 'Demo', email: `customer${i + 1}@example.com`, status: 'ACTIVE',
        });
        customerIds.push(customer);
        await insert('customer_addresses', { customer_id: customer, label: 'Home', address_line1: `${i + 1} Sample Lane`, city: 'Ahmedabad', country: 'India', is_default: true });
        const loyalty = await insert('loyalty_accounts', { ...tenant, customer_id: customer, loyalty_program_id: program, account_number: `DEMO-LA-${i + 1}`, points_balance: 100, lifetime_earned_points: 100 });
        await insert('loyalty_transactions', { ...tenant, loyalty_account_id: loyalty, customer_id: customer, type: 'ADJUSTMENT_CREDIT', points: 100, balance_before: 0, balance_after: 100, description: 'Synthetic demo opening points' });
        await insert('loyalty_rewards', { ...tenant, name: `Reward ${i + 1}`, points_required: (i + 1) * 100 });
        const wallet = await insert('customer_wallets', { ...tenant, customer_id: customer, wallet_number: `DEMO-WAL-${i + 1}`, balance: 500, currency: 'INR' });
        await insert('wallet_transactions', { restaurant_id: restaurantId, wallet_id: wallet, transaction_number: `DEMO-WTX-${i + 1}`, transaction_type: 'CREDIT', amount: 500, balance_before: 0, balance_after: 500, reason: 'Synthetic demo opening credit', created_by: actor });
        const cardCode = randomBytes(20).toString('hex').toUpperCase();
        const card = await insert('gift_cards', { ...tenant, customer_id: customer, gift_card_number: `DEMO-GC-${i + 1}`, code_hash: createHash('sha256').update(cardCode).digest('hex'), display_code_last4: cardCode.slice(-4), initial_amount: 500, current_balance: 500, currency: 'INR', activated_at: new Date(), created_by: actor });
        await insert('gift_card_transactions', { restaurant_id: restaurantId, gift_card_id: card, transaction_number: `DEMO-GTX-${i + 1}`, transaction_type: 'ISSUE', amount: 500, balance_before: 0, balance_after: 500, reason: 'Synthetic demo card', created_by: actor });
        await insert('customer_communication_preferences', { ...tenant, customer_id: customer, channel: 'EMAIL', marketing_opt_in: false, transactional_opt_in: false });
        const segment = await insert('customer_segments', { ...tenant, name: `Demo Audience ${i + 1}`, code: `SEG-${i + 1}`, segment_type: 'STATIC', status: 'ACTIVE', member_count: 1, created_by_user_id: actor });
        await insert('customer_segment_memberships', { segment_id: segment, customer_id: customer, restaurant_id: restaurantId, membership_source: 'MANUAL' });
        await insert('campaign_templates', { ...tenant, name: `Demo Template ${i + 1}`, code: `TPL-${i + 1}`, channel: 'EMAIL', subject: 'Demo dining news', body: 'Local demo only. No message is sent.', created_by_user_id: actor });
        await insert('campaigns', { ...tenant, name: `Demo Campaign ${i + 1}`, code: `CMP-${i + 1}`, campaign_type: 'PROMOTIONAL', objective: 'GENERAL_ENGAGEMENT', audience_type: 'SEGMENT', segment_id: segment, status: 'DRAFT', created_by_user_id: actor });
        const expenseCategory = await insert('expense_categories', { ...tenant, name: ['Utilities', 'Cleaning', 'Transport'][i], code: `EXP-${i + 1}` });
        await insert('expenses', { ...context, category_id: expenseCategory, expense_number: `DEMO-EXP-${i + 1}`, expense_date: today, description: 'Synthetic draft expense', amount: (i + 1) * 250, currency: 'INR', payment_method: 'CASH', submitted_by_user_id: actor });
        const feedbackCategory = await insert('feedback_categories', { ...tenant, name: ['Food', 'Service', 'Ambience'][i], code: `FB-${i + 1}`, category_type: 'GENERAL' });
        const feedback = await insert('feedbacks', { ...context, customer_id: customer, feedback_number: `DEMO-FB-${i + 1}`, source: 'ADMIN_ENTERED', type: 'REVIEW', overall_rating: 4, title: 'Demo visit', comments: 'Synthetic sample feedback', created_by_user_id: actor });
        await insert('feedback_ratings', { feedback_id: feedback, category_id: feedbackCategory, rating: 4 });
        await insert('staff_departments', { restaurant_id: restaurantId, code: `DEP-${i + 1}`, name: ['Operations', 'Kitchen', 'Service'][i], status: 'ACTIVE' });
        await insert('staff_job_titles', { restaurant_id: restaurantId, code: `JOB-${i + 1}`, name: ['Supervisor', 'Cook', 'Server'][i], status: 'ACTIVE' });
        const leaveType = await insert('workforce_leave_types', { ...tenant, code: `LEAVE-${i + 1}`, name: ['Annual', 'Sick', 'Personal'][i], is_paid: true, requires_approval: true, allow_half_day: true, allow_hourly: false, requires_reason: true });
        await insert('workforce_leave_policies', { restaurant_id: restaurantId, leave_type_id: leaveType, annual_allocation: 12, carry_forward_allowed: false, allow_negative_balance: false, effective_from: `${year}-01-01` });
        const staff = await insert('staff_profiles', {
          ...tenant, user_id: logins[[2, 4, 5][i]].userId, primary_outlet_id: outlets[i].outlet_id,
          employee_number: `DEMO-EMP-${i + 1}`, first_name: 'Demo', last_name: ['Manager', 'Cashier', 'Inventory'][i],
          joining_date: `${year}-01-01`, employment_type: 'FULL_TIME', employment_status: 'ACTIVE',
        });
        await insert('staff_outlet_assignments', { staff_profile_id: staff, restaurant_id: restaurantId, outlet_id: outlets[i].outlet_id, is_primary: true, start_date: `${year}-01-01`, status: 'ACTIVE' });
        await insert('workforce_leave_balances', { staff_profile_id: staff, restaurant_id: restaurantId, leave_type_id: leaveType, year: Number(leaveDate.slice(0, 4)), allocated_days: 12 });
        await insert('workforce_leave_requests', { staff_profile_id: staff, restaurant_id: restaurantId, outlet_id: outlets[i].outlet_id, leave_type_id: leaveType, start_date: leaveDate, end_date: leaveDate, duration_days: 1, reason: 'Synthetic draft leave request' });
        await insert('staff_availabilities', { staff_profile_id: staff, restaurant_id: restaurantId, day_of_week: i + 1, available_from: '09:00', available_to: '18:00', is_available: true, effective_from: `${year}-01-01` });
      }
      for (const [outletIndex, outlet] of outlets.entries()) {
        const kitchen = await insert('kitchens', { ...outlet, code: 'MAIN', name: 'Main Kitchen', is_default: true });
        const station = await insert('kitchen_stations', { ...outlet, kitchen_id: kitchen, code: 'HOT', name: 'Hot Station', station_type: 'HOT' });
        await insert('online_ordering_channels', { restaurant_id: restaurantId, outlet_id: outlet.outlet_id, channel_type: 'ONLINE', code: 'WEB', name: 'Demo Web Ordering', public_slug: `demo-${restaurantId.slice(0, 8)}-${outletIndex + 1}` });
        for (let i = 0; i < 3; i++) {
          const price = [180, 140, 70][i];
          await insert('ordering_tables', { restaurant_id: restaurantId, outlet_id: outlet.outlet_id, table_code: `T${i + 1}`, display_name: `Table ${i + 1}`, seat_capacity: 4, qr_token: randomBytes(24).toString('hex') });
          await insert('menu_item_availability', { menu_item_id: itemIds[i], outlet_id: outlet.outlet_id, is_available: true });
          await insert('stock_balances', { inventory_item_id: inventoryIds[i], outlet_id: outlet.outlet_id, quantity_on_hand: 50, quantity_available: 50, quantity_reserved: 0, average_cost: [60, 300, 100][i], version: 1 });
          await insert('stock_movements', { restaurant_id: restaurantId, outlet_id: outlet.outlet_id, inventory_item_id: inventoryIds[i], movement_type: 'OPENING_BALANCE', quantity: 50, unit_cost: [60, 300, 100][i], total_cost: 50 * [60, 300, 100][i], balance_before: 0, balance_after: 50, reason: 'Synthetic demo opening stock', actor_user_id: actor });
          await insert('inventory_reorder_configs', { restaurant_id: restaurantId, outlet_id: outlet.outlet_id, inventory_item_id: inventoryIds[i], reorder_point: 10, reorder_quantity: 20, enabled: true });
          const recipe = await insert('inventory_recipes', { restaurant_id: restaurantId, outlet_id: outlet.outlet_id, menu_item_id: itemIds[i], name: `Demo Recipe ${i + 1}`, version: 1, status: 'ACTIVE', yield_quantity: 1, yield_unit_id: unitIds[i], yield_unit_code: `KG-${i + 1}`, yield_unit_symbol: 'kg' });
          await insert('inventory_recipe_components', { recipe_id: recipe, inventory_item_id: inventoryIds[i], quantity: '0.2', unit_id: unitIds[i], unit_code: `KG-${i + 1}`, unit_symbol: 'kg', unit_type: 'WEIGHT', unit_conversion_factor: 1, converted_base_quantity: '0.2', base_unit_code: `KG-${i + 1}`, waste_percent: 0 });
          const order = await insert('orders', { ...outlet, order_number: `DEMO-ORD-${outletIndex + 1}-${i + 1}`, order_type: ['DINE_IN', 'TAKEAWAY', 'DELIVERY'][i], source: 'POS', status: 'PLACED', currency: 'INR', customer_id: customerIds[i], subtotal: price, discount_total: 0, tax_total: 0, service_charge_total: 0, rounding_adjustment: 0, grand_total: price, placed_at: new Date(), created_by: actor, updated_by: actor });
          const orderItem = await insert('order_items', { order_id: order, menu_item_id: itemIds[i], sku: `MENU-${i + 1}`, name: ['Vegetable Rice', 'Paneer Wrap', 'Fresh Lime Soda'][i], quantity: 1, unit_price: price, line_subtotal: price, discount_amount: 0, tax_amount: 0, line_total: price, display_order: 0 });
          await insert('order_status_history', { order_id: order, from_status: null, to_status: 'PLACED', changed_by: actor, reason: 'Synthetic demo order' });
          const kot = await insert('kots', { ...outlet, order_id: order, kitchen_id: kitchen, kot_number: `DEMO-KOT-${i + 1}`, status: 'QUEUED', order_type: ['DINE_IN', 'TAKEAWAY', 'DELIVERY'][i], source: 'POS', fired_at: new Date() });
          const kotItem = await insert('kot_items', { kot_id: kot, order_item_id: orderItem, menu_item_id: itemIds[i], station_id: station, item_name_snapshot: ['Vegetable Rice', 'Paneer Wrap', 'Fresh Lime Soda'][i], quantity: 1 });
          await insert('kot_status_history', { kot_id: kot, from_status: null, to_status: 'QUEUED', changed_by_user_id: actor, changed_at: new Date(), reason: 'Synthetic demo ticket' });
          await insert('kot_item_status_history', { kot_item_id: kotItem, from_status: null, to_status: 'QUEUED', changed_by_user_id: actor, changed_at: new Date() });
          const payment = await insert('payments', { ...outlet, order_id: order, payment_number: `DEMO-PAY-${outletIndex + 1}-${i + 1}`, status: 'PENDING', payment_method: ['CASH', 'UPI', 'CARD'][i], currency: 'INR', amount: price, total_amount: price, created_by_user_id: actor, updated_by_user_id: actor });
          await insert('payment_allocations', { payment_id: payment, order_id: order, allocated_amount: price });
          await insert('payment_status_histories', { payment_id: payment, new_status: 'PENDING', changed_by_user_id: actor, reason: 'Synthetic pending payment; no settlement' });
          const po = await insert('purchase_orders', { restaurant_id: restaurantId, outlet_id: outlet.outlet_id, supplier_id: supplierIds[i], po_number: `DEMO-PO-${outletIndex + 1}-${i + 1}`, status: 'APPROVED', order_date: today, currency_code: 'INR', subtotal: 600, discount_amount: 0, tax_amount: 0, shipping_amount: 0, total_amount: 600, created_by_user_id: actor, approved_by_user_id: actor, approved_at: new Date() });
          const poItem = await insert('purchase_order_items', { purchase_order_id: po, inventory_item_id: inventoryIds[i], description_snapshot: 'Demo raw material', sku_snapshot: `RAW-${i + 1}`, unit_id: unitIds[i], ordered_quantity: 10, received_quantity: 0, unit_cost: 60, total_amount: 600 });
          const receipt = await insert('goods_receipts', { restaurant_id: restaurantId, outlet_id: outlet.outlet_id, purchase_order_id: po, receipt_number: `DEMO-GR-${outletIndex + 1}-${i + 1}`, received_at: new Date(), received_by_user_id: actor });
          await insert('goods_receipt_items', { goods_receipt_id: receipt, purchase_order_item_id: poItem, inventory_item_id: inventoryIds[i], ordered_quantity_snapshot: 10, received_quantity: 10, accepted_quantity: 10, rejected_quantity: 0, unit_cost: 60 });
          await insert('shift_definitions', { restaurant_id: restaurantId, outlet_id: outlet.outlet_id, name: ['Morning', 'Afternoon', 'Evening'][i], code: `SHIFT-${outletIndex + 1}-${i + 1}`, start_time: ['08:00', '12:00', '16:00'][i], end_time: ['12:00', '16:00', '20:00'][i], crosses_midnight: false, status: 'ACTIVE' });
          const cash = await insert('petty_cash_accounts', { ...outlet, account_number: `DEMO-CASH-${outletIndex + 1}-${i + 1}`, name: `Demo Float ${i + 1}`, opening_balance: 1000, current_balance: 1000, currency: 'INR' });
          await insert('petty_cash_transactions', { ...outlet, petty_cash_account_id: cash, transaction_number: `DEMO-CASH-TX-${outletIndex + 1}-${i + 1}`, transaction_type: 'OPENING_BALANCE', amount: 1000, balance_before: 0, balance_after: 1000, description: 'Synthetic opening float', performed_by_user_id: actor });
          const notification = await insert('notifications', { ...outlet, type: 'SYSTEM', category: 'SYSTEM', severity: 'INFO', title: `Demo notice ${i + 1}`, message: 'Synthetic local demo notification', created_by_user_id: actor });
          await insert('notification_recipients', { notification_id: notification, notification_restaurant_id: restaurantId, user_id: actor });
        }
      }
    }
    await client.query("INSERT INTO application_bootstrap (name, status) VALUES ('initial-admin', 'created')");
    const expected: Record<string, number> = {
      organizations: 1, workspaces: 2, restaurants: 6, outlets: 18, users: 7, roles: 7,
      menu_items: 18, customers: 18, inventory_items: 18, suppliers: 18, orders: 54, kots: 54,
      payments: 54, purchase_orders: 54, goods_receipts: 54, stock_balances: 54,
    };
    for (const [table, count] of Object.entries(expected)) {
      const actual = await client.query<{ count: string }>(`SELECT count(*) FROM ${quote(table)}`);
      if (Number(actual.rows[0].count) !== count) throw new Error(`Expected ${count} records in ${table}.`);
    }
    writeFileSync(credentialsPath, JSON.stringify({ database: databaseName, createdAt: new Date().toISOString(), logins, contexts }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    credentialsWritten = true;
    await client.query('COMMIT');
    transactionOpen = false;
    committed = true;
    console.log(JSON.stringify({ status: 'COMMITTED', database: databaseName, expected, inserted: Object.fromEntries(inserted), credentialsFile: credentialsPath, roles: logins.map(({ password: _password, ...login }) => login) }, null, 2));
  } finally {
    if (transactionOpen) await client.query('ROLLBACK');
    if (credentialsWritten && !committed) unlinkSync(credentialsPath);
    await client.end();
  }
}

if (require.main === module) {
  void resetLocalDemo().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Local demo reset failed.');
    process.exitCode = 1;
  });
}
