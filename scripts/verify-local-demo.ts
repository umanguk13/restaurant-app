import assert from 'assert/strict';
import { readFileSync } from 'fs';
import { parse } from 'dotenv';
import request from 'supertest';
import { QueryTypes } from 'sequelize';
import { createApp } from '../server/src/app';
import { loadConfig } from '../server/src/config/env';
import { createDatabaseManager } from '../server/src/infrastructure/database/sequelize';
import { assertLocalTarget } from './reset-local-demo';

interface Context {
  organization_id: string;
  workspace_id: string;
  restaurant_id: string;
  outlet_id: string;
}
interface Login {
  role: string;
  code: string;
  email: string;
  password: string;
  userId: string;
  scopeType: 'ORGANIZATION' | 'RESTAURANT' | 'OUTLET';
  scopeId: string;
}

async function main(): Promise<void> {
  const env = { ...parse(readFileSync('.env')), ...process.env };
  const config = loadConfig({ ...env, LOG_LEVEL: 'error' });
  const url = config.database.url ? new URL(config.database.url) : undefined;
  assertLocalTarget(config.environment, url?.hostname ?? config.database.host ?? '',
    url ? decodeURIComponent(url.pathname.slice(1)) : config.database.name ?? '', '--confirm-reset=resturant-app');
  const fixture: { database: string; logins: Login[]; contexts: Context[] } = JSON.parse(readFileSync('.env.demo-logins.json', 'utf8'));
  assert.equal(fixture.database, 'resturant-app');
  assert.equal(fixture.logins.length, 7);
  assert.equal(fixture.contexts.length, 18);
  const manager = createDatabaseManager(config.database);
  const app = createApp({ config, databaseManager: manager });
  const base = `${config.apiPrefix}/${config.apiVersion}`;
  const tokens = new Map<string, string>();
  let checks = 0;
  let counts: object | undefined;
  let consistencyChecks = 0;
  const expectStatus = (response: request.Response, status: number, label: string): void => {
    assert.equal(response.status, status, `${label}: expected HTTP ${status}, got ${response.status} (${response.body?.error?.code ?? 'no error code'})`);
    checks++;
  };
  const headers = (token: string, context: Context): Record<string, string> => ({
    Authorization: `Bearer ${token}`,
    'X-Organization-Id': context.organization_id, 'X-Workspace-Id': context.workspace_id,
    'X-Restaurant-Id': context.restaurant_id, 'X-Outlet-Id': context.outlet_id,
  });
  try {
    await manager.authenticate();
    const db = manager.getSequelize();
    assert(db);
    for (const login of fixture.logins) {
      const response = await request(app).post(`${base}/auth/login`).send({ email: login.email, password: login.password });
      expectStatus(response, 200, `${login.code} login`);
      assert.equal(response.body.data.user.id, login.userId);
      const token: string = response.body.data.accessToken;
      assert.equal(typeof token, 'string');
      tokens.set(login.code, token);
      const options = await request(app).get(`${base}/auth/context-options`).set('Authorization', `Bearer ${token}`);
      expectStatus(options, 200, `${login.code} context options`);
      const expectedRestaurants = login.scopeType === 'ORGANIZATION' ? 6 : 1;
      const expectedOutlets = login.scopeType === 'ORGANIZATION' ? 18 : login.scopeType === 'RESTAURANT' ? 3 : 1;
      assert.equal(options.body.data.organizations.length, 1);
      assert.equal(options.body.data.workspaces.length, login.scopeType === 'ORGANIZATION' ? 2 : 1);
      assert.equal(options.body.data.restaurants.length, expectedRestaurants);
      assert.equal(options.body.data.outlets.length, expectedOutlets);
      const capabilities = await request(app).get(`${base}/auth/capabilities`)
        .set('Authorization', `Bearer ${token}`).query({ scopeType: login.scopeType, scopeId: login.scopeId });
      expectStatus(capabilities, 200, `${login.code} capabilities`);
      assert(capabilities.body.data.capabilities.length > 0);
      assert(!capabilities.body.data.capabilities.some((capability: { domain: string }) => capability.domain.startsWith('aggregator-')));
      console.log(`${login.role}: login verified; ${expectedRestaurants} restaurant(s), ${expectedOutlets} outlet(s).`);
    }
    const admin = tokens.get('INITIAL_ADMIN');
    assert(admin);
    for (const context of fixture.contexts) {
      for (const path of ['/menu-items', '/orders', '/kots', '/payments', '/inventory/stock', '/inventory/recipes',
        '/procurement/purchase-orders', '/procurement/goods-receipts', '/online-ordering/tables']) {
        const response: request.Response = await request(app).get(`${base}${path}`).set(headers(admin, context))
          .query(path === '/online-ordering/tables' ? { restaurantId: context.restaurant_id, outletId: context.outlet_id } : {});
        expectStatus(response, 200, `${path} at ${context.outlet_id}`);
        assert.equal(response.body.data.length, 3, `${path} must expose three records in each outlet`);
      }
    }
    const restaurants = fixture.contexts.filter((_, index) => index % 3 === 0);
    for (const context of restaurants) {
      for (const path of ['/customers', '/procurement/suppliers', '/loyalty/accounts', '/loyalty/rewards',
        '/workforce/staff', '/workforce/leave-types', '/expenses', '/feedback', '/crm/segments', '/crm/campaigns', '/crm/templates', '/gift-cards']) {
        const response: request.Response = await request(app).get(`${base}${path}`).set(headers(admin, context));
        expectStatus(response, 200, `${path} at ${context.restaurant_id}`);
        assert.equal(response.body.data.length, 3, `${path} must expose three records per restaurant`);
      }
      const definitions: request.Response = await request(app).get(`${base}/reporting/definitions`).set(headers(admin, context));
      expectStatus(definitions, 200, 'Reporting catalog initialization');
      assert.equal(definitions.body.data.length, 7);
    }
    const first = fixture.contexts[0];
    const cashier = tokens.get('CASHIER');
    const restaurantManager = tokens.get('RESTAURANT_MANAGER');
    const inventory = tokens.get('INVENTORY_MANAGER');
    assert(cashier && restaurantManager && inventory);
    expectStatus(await request(app).get(`${base}/orders`).set(headers(cashier, first)), 200, 'Cashier own outlet');
    expectStatus(await request(app).get(`${base}/orders`).set(headers(cashier, fixture.contexts[1])), 403, 'Cashier sibling outlet denied');
    expectStatus(await request(app).get(`${base}/inventory/items`).set(headers(cashier, first)), 403, 'Cashier inventory denied');
    expectStatus(await request(app).get(`${base}/orders`).set(headers(restaurantManager, fixture.contexts[3])), 403, 'Manager sibling restaurant denied');
    expectStatus(await request(app).get(`${base}/inventory/items`).set(headers(inventory, first)), 200, 'Inventory manager inventory access');
    expectStatus(await request(app).get(`${base}/payments`).set(headers(inventory, first)), 403, 'Inventory manager payments denied');
    const badPassword = await request(app).post(`${base}/auth/login`).send({ email: fixture.logins[0].email, password: 'Definitely-Wrong-Demo-Password!' });
    expectStatus(badPassword, 401, 'Invalid password denied');
    const identities = await db.query<{ restaurants: string; outlets: string; users: string; orders: string; definitions: string; aggregator_integrations: string; aggregator_events: string }>(`
      SELECT (SELECT count(*) FROM restaurants) restaurants, (SELECT count(*) FROM outlets) outlets,
        (SELECT count(*) FROM users) users, (SELECT count(*) FROM orders) orders,
        (SELECT count(*) FROM report_definitions) definitions,
        (SELECT count(*) FROM aggregator_integrations) aggregator_integrations,
        (SELECT count(*) FROM aggregator_external_events) aggregator_events
    `, { type: QueryTypes.SELECT });
    assert.deepEqual(identities[0], {
      restaurants: '6', outlets: '18', users: '7', orders: '54', definitions: '42',
      aggregator_integrations: '0', aggregator_events: '0',
    });
    counts = identities[0];
    const invariants: Record<string, string> = {
      hierarchy: 'SELECT count(*) FROM restaurants r WHERE (SELECT count(*) FROM outlets o WHERE o.restaurant_id=r.id)<>3',
      orderTotals: 'SELECT count(*) FROM orders WHERE grand_total<>subtotal-discount_total+tax_total+service_charge_total+rounding_adjustment',
      stockLedger: 'SELECT count(*) FROM stock_balances b WHERE b.quantity_on_hand<>(SELECT COALESCE(sum(m.quantity),0) FROM stock_movements m WHERE m.inventory_item_id=b.inventory_item_id AND m.outlet_id=b.outlet_id)',
      walletLedger: 'SELECT count(*) FROM customer_wallets w WHERE w.balance<>(SELECT COALESCE(sum(t.amount),0) FROM wallet_transactions t WHERE t.wallet_id=w.id)',
      giftCardLedger: 'SELECT count(*) FROM gift_cards g WHERE g.current_balance<>(SELECT COALESCE(sum(t.amount),0) FROM gift_card_transactions t WHERE t.gift_card_id=g.id)',
      loyaltyLedger: 'SELECT count(*) FROM loyalty_accounts a WHERE a.points_balance<>(SELECT COALESCE(sum(t.points),0) FROM loyalty_transactions t WHERE t.loyalty_account_id=a.id)',
      cashLedger: 'SELECT count(*) FROM petty_cash_accounts a WHERE a.current_balance<>(SELECT COALESCE(sum(t.amount),0) FROM petty_cash_transactions t WHERE t.petty_cash_account_id=a.id)',
      receiptQuantities: 'SELECT count(*) FROM goods_receipt_items WHERE received_quantity<>accepted_quantity+rejected_quantity',
      aggregatorGrants: "SELECT count(*) FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id WHERE p.domain IN ('aggregator-integrations','aggregator-events')",
      draftLeaveBalances: "SELECT count(*) FROM workforce_leave_requests r WHERE r.status='DRAFT' AND (r.leave_balance_id IS NOT NULL OR NOT EXISTS (SELECT 1 FROM workforce_leave_balances b WHERE b.staff_profile_id=r.staff_profile_id AND b.leave_type_id=r.leave_type_id AND b.year=EXTRACT(YEAR FROM r.start_date)))",
    };
    for (const [label, sql] of Object.entries(invariants)) {
      const result: Array<{ count: string }> = await db.query<{ count: string }>(sql, { type: QueryTypes.SELECT });
      assert.equal(result[0].count, '0', `${label} consistency check`);
      consistencyChecks++;
    }
  } finally {
    try {
      for (const [role, token] of tokens) {
        expectStatus(await request(app).post(`${base}/auth/logout`).set('Authorization', `Bearer ${token}`), 200, `${role} verification-session logout`);
      }
    } finally {
      await manager.close();
    }
  }
  console.log(JSON.stringify({ status: 'VERIFIED', httpChecks: checks, consistencyChecks, counts, browserAcceptance: 'NOT_RUN' }));
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Local demo verification failed.');
  process.exitCode = 1;
});
