const { test, expect } = require('@playwright/test');
const { Client } = require('pg');

let fixture;
test.beforeAll(() => {
  fixture = JSON.parse(require('node:fs').readFileSync(process.env.PROMPT100_FIXTURE_FILE, 'utf8'));
});

async function login(page, user) {
  await page.goto('/login');
  try {
    await page.getByLabel('Email').fill(user.email);
    await page.getByLabel('Password').fill(fixture.password);
  } catch {
    throw new Error('Synthetic login fields could not be filled; input values withheld.');
  }
  const loginResponse = page.waitForResponse((response) =>
    response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/v1/auth/login',
  );
  await page.getByRole('button', { name: 'Login' }).click();
  const response = await loginResponse;
  if (response.status() !== 200) {
    throw new Error(`Login API returned ${response.status()}; response body withheld.`);
  }
  await expect(page).not.toHaveURL(/\/login(?:\?|$)/);
  return (await response.json()).data.accessToken;
}

async function openList(page, kind) {
  await page.getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: kind === 'restaurant' ? 'Restaurants' : 'Outlets', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${kind}$`));
  await expect(page.locator('#admin-record-form')).toHaveCount(0);
  await expect(page.locator('.admin-page table, .admin-page .empty-state, .admin-page [role="alert"]').first()).toBeVisible();
  await expect(page.locator('.loading-panel')).toHaveCount(0);
}

async function navigate(page, url) {
  const [, kind, id, mode] = url.split('/');
  await openList(page, kind);
  if (!id) return;
  if (id === 'new') {
    await page.getByRole('button', { name: kind === 'restaurant' ? 'Create restaurant' : 'Create outlet', exact: true }).click();
    return;
  }
  const record = await dbQuery(`SELECT name FROM ${kind === 'restaurant' ? 'restaurants' : 'outlets'} WHERE id = $1`, [id]);
  expect(record.rowCount).toBe(1);
  const row = page.getByRole('row').filter({ has: page.getByText(record.rows[0].name, { exact: true }) });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (await row.count()) break;
    await page.locator('.pagination').getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.locator('.loading-panel')).toHaveCount(0);
  }
  await row.getByRole('button', { name: mode === 'edit' ? 'Edit' : 'View', exact: true }).click();
}

async function reloadAndRestore(page, restaurantId) {
  await page.reload();
  // Tenant context is intentionally memory-only; a fresh document must reselect it.
  await expect(page).toHaveURL(/\/forbidden$/);
  await page.goto('/context');
  await selectWorkspace(page, fixture.workspaceA.id);
  if (restaurantId) await selectRestaurant(page, restaurantId);
}

async function selectWorkspace(page, workspaceId) {
  const selector = page.getByLabel('Workspace');
  await expect(selector).toBeVisible();
  const alreadySelected = await selector.inputValue() === workspaceId;
  const refreshed = alreadySelected ? Promise.resolve(null) : page.waitForResponse((response) =>
    response.request().method() === 'GET' && new URL(response.url()).pathname === '/api/v1/auth/context-options' &&
    response.status() === 200,
  );
  await selector.selectOption(workspaceId);
  await refreshed;
  await expect(selector).toHaveValue(workspaceId);
  await expect(selector).toBeEnabled();
}

async function selectRestaurant(page, restaurantId) {
  const selector = page.getByLabel('Restaurant', { exact: true });
  await expect(selector).toBeVisible();
  await expect(selector.locator(`option[value="${restaurantId}"]`)).toHaveCount(1);
  const alreadySelected = await selector.inputValue() === restaurantId;
  const refreshed = alreadySelected ? Promise.resolve(null) : page.waitForResponse((response) =>
    response.request().method() === 'GET' && new URL(response.url()).pathname === '/api/v1/auth/context-options' &&
    response.status() === 200,
  );
  await selector.selectOption(restaurantId);
  await refreshed;
  await expect(selector).toHaveValue(restaurantId);
  await expect(selector).toBeEnabled();
}

async function fillRestaurant(page, name, code) {
  await page.getByLabel('Restaurant name').fill(name);
  await page.getByLabel('Code', { exact: true }).fill(code);
  await page.getByLabel('Timezone').fill('Asia/Kolkata');
  await page.getByLabel('Currency').fill('INR');
  await page.getByLabel('Locale').fill('en-IN');
}

async function fillOutlet(page, name, code) {
  await page.getByLabel('Outlet name').fill(name);
  await page.getByLabel('Code', { exact: true }).fill(code);
  await page.getByLabel('Address line 1').fill('100 Browser Acceptance Road');
  await page.getByLabel('City').fill('Bengaluru');
  await page.getByLabel('Country').fill('India');
  await page.getByLabel('Timezone').fill('Asia/Kolkata');
  await page.getByLabel('Currency').fill('INR');
}

async function captureEvidence(page, name) {
  await page.screenshot({
    path: `/tmp/prompt100-evidence/${name}`,
    fullPage: true,
    mask: [page.locator('.profile-copy small'), page.locator('.profile-summary small')],
  });
}

async function dbQuery(text, values = []) {
  const client = new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  });
  await client.connect();
  try {
    return await client.query(text, values);
  } finally {
    await client.end();
  }
}

test('01 authorized administrator logs in and opens restaurant administration', async ({ page }) => {
  await login(page, fixture.adminA);
  await selectWorkspace(page, fixture.workspaceA.id);
  await navigate(page, '/restaurant');
  await expect(page.getByRole('heading', { name: 'Restaurants', exact: true })).toBeVisible();
  await expect(page.getByRole('row', { name: new RegExp(fixture.restaurantA.name) })).toBeVisible();
  await captureEvidence(page, '01-authenticated-restaurant-list.png');
});

test('02 restaurant and outlet lists contain API-backed tenant records', async ({ page }) => {
  await login(page, fixture.adminA);
  await selectWorkspace(page, fixture.workspaceA.id);
  const restaurantResponse = page.waitForResponse((response) =>
    response.request().method() === 'GET' && new URL(response.url()).pathname === '/api/v1/restaurants' &&
    response.status() === 200,
  );
  await navigate(page, '/restaurant');
  expect((await restaurantResponse).ok()).toBe(true);
  await expect(page.getByRole('row', { name: new RegExp(fixture.restaurantA.name) })).toBeVisible();

  await selectRestaurant(page, fixture.restaurantA.id);
  const outletResponse = page.waitForResponse((response) =>
    response.request().method() === 'GET' && new URL(response.url()).pathname === '/api/v1/outlets' &&
    response.status() === 200,
  );
  await navigate(page, '/outlets');
  expect((await outletResponse).ok()).toBe(true);
  await expect(page.getByRole('row', { name: new RegExp(fixture.outletA1.name) })).toBeVisible();
  await expect(page.getByRole('row', { name: new RegExp(fixture.outletB.name) })).toHaveCount(0);
});

test('03 restaurant and outlet detail forms show persisted API values', async ({ page }) => {
  await login(page, fixture.adminA);
  await selectWorkspace(page, fixture.workspaceA.id);
  await navigate(page, `/restaurant/${fixture.restaurantA.id}`);
  await expect(page.locator('input[name="restaurantName"]')).toHaveValue(fixture.restaurantA.name);

  await selectRestaurant(page, fixture.restaurantA.id);
  await navigate(page, `/outlets/${fixture.outletA1.id}`);
  await expect(page.locator('input[name="outletName"]')).toHaveValue(fixture.outletA1.name);
  await expect(page.locator('input[name="outletCode"]')).toHaveValue(fixture.outletA1.code);
});

test('04 creation of restaurant and outlet survives navigation and reload', async ({ page }) => {
  await login(page, fixture.adminA);
  await selectWorkspace(page, fixture.workspaceA.id);
  await navigate(page, '/restaurant/new');
  await fillRestaurant(page, fixture.createdRestaurantName, fixture.createdRestaurantCode);
  const restaurantCreated = page.waitForResponse((response) =>
    response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/v1/restaurants',
  );
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  const restaurantResponse = await restaurantCreated;
  expect(restaurantResponse.status()).toBe(201);
  const restaurantId = (await restaurantResponse.json()).data.id;
  await expect(page).toHaveURL(new RegExp(`/restaurant/${restaurantId}$`));
  await expect(page.locator('input[name="restaurantName"]')).toHaveValue(fixture.createdRestaurantName);
  await reloadAndRestore(page);
  await navigate(page, `/restaurant/${restaurantId}`);
  await expect(page.locator('input[name="restaurantName"]')).toHaveValue(fixture.createdRestaurantName);
  await captureEvidence(page, '04-created-restaurant-detail.png');

  await selectWorkspace(page, fixture.workspaceA.id);
  await selectRestaurant(page, restaurantId);
  await navigate(page, '/outlets/new');
  await fillOutlet(page, fixture.createdOutletName, fixture.createdOutletCode);
  const outletCreated = page.waitForResponse((response) =>
    response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/v1/outlets',
  );
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  const outletResponse = await outletCreated;
  expect(outletResponse.status()).toBe(201);
  const outletId = (await outletResponse.json()).data.id;
  await expect(page).toHaveURL(new RegExp(`/outlets/${outletId}$`));
  await expect(page.locator('input[name="outletName"]')).toHaveValue(fixture.createdOutletName);
  await reloadAndRestore(page, restaurantId);
  await navigate(page, `/outlets/${outletId}`);
  await expect(page.locator('input[name="outletName"]')).toHaveValue(fixture.createdOutletName);
});

test('05 restaurant and outlet updates persist after navigation and reload', async ({ page }) => {
  const restaurant = await dbQuery('SELECT id FROM restaurants WHERE code = $1', [fixture.createdRestaurantCode]);
  expect(restaurant.rowCount).toBe(1);
  const restaurantId = restaurant.rows[0].id;

  await login(page, fixture.adminA);
  await selectWorkspace(page, fixture.workspaceA.id);
  await navigate(page, `/restaurant/${restaurantId}/edit`);
  await page.locator('input[name="restaurantName"]').fill(fixture.updatedRestaurantName);
  const restaurantUpdated = page.waitForResponse((response) =>
    response.request().method() === 'PATCH' && new URL(response.url()).pathname === `/api/v1/restaurants/${restaurantId}`,
  );
  await page.getByRole('button', { name: 'Save changes' }).click();
  expect((await restaurantUpdated).status()).toBe(200);
  await expect(page.locator('input[name="restaurantName"]')).toHaveValue(fixture.updatedRestaurantName);
  await reloadAndRestore(page);
  await navigate(page, `/restaurant/${restaurantId}`);
  await expect(page.locator('input[name="restaurantName"]')).toHaveValue(fixture.updatedRestaurantName);

  const outlet = await dbQuery('SELECT id FROM outlets WHERE code = $1', [fixture.createdOutletCode]);
  expect(outlet.rowCount).toBe(1);
  const outletId = outlet.rows[0].id;
  await selectWorkspace(page, fixture.workspaceA.id);
  await selectRestaurant(page, restaurantId);
  await navigate(page, `/outlets/${outletId}/edit`);
  await page.locator('input[name="outletName"]').fill(fixture.updatedOutletName);
  const outletUpdated = page.waitForResponse((response) =>
    response.request().method() === 'PATCH' && new URL(response.url()).pathname === `/api/v1/outlets/${outletId}`,
  );
  await page.getByRole('button', { name: 'Save changes' }).click();
  expect((await outletUpdated).status()).toBe(200);
  await expect(page.locator('input[name="outletName"]')).toHaveValue(fixture.updatedOutletName);
  await reloadAndRestore(page, restaurantId);
  await navigate(page, `/outlets/${outletId}`);
  await expect(page.locator('input[name="outletName"]')).toHaveValue(fixture.updatedOutletName);
});

test('06 restaurant and outlet pagination show correct page contents and totals', async ({ page }) => {
  await login(page, fixture.adminA);
  await selectWorkspace(page, fixture.workspaceA.id);
  await navigate(page, '/restaurant');
  await expect(page.getByRole('navigation', { name: 'Restaurant pages' })).toContainText('Page 1 of 2 · 22 restaurants');
  await expect(page.getByRole('row', { name: new RegExp(fixture.restaurantA.name) })).toBeVisible();
  await expect(page.getByRole('row', { name: new RegExp(fixture.restaurantA21.name) })).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Restaurant pages' }).getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('navigation', { name: 'Restaurant pages' })).toContainText('Page 2 of 2 · 22 restaurants');
  await expect(page.getByRole('row', { name: new RegExp(fixture.restaurantA21.name) })).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await selectRestaurant(page, fixture.restaurantA.id);
  await navigate(page, '/outlets');
  const pages = page.getByRole('navigation', { name: 'Outlet pages' });
  await expect(pages).toContainText('Page 1 of 2 · 21 outlets');
  await expect(page.locator('tbody tr')).toHaveCount(20);
  await expect(page.getByRole('row', { name: new RegExp(fixture.lastPagedOutlet.name) })).toHaveCount(0);
  await pages.getByRole('button', { name: 'Next' }).click();
  await expect(pages).toContainText('Page 2 of 2 · 21 outlets');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.getByRole('row', { name: new RegExp(fixture.lastPagedOutlet.name) })).toBeVisible();
});

test('07 empty successful API response shows the authorized empty state', async ({ page }) => {
  await login(page, fixture.adminA);
  await selectWorkspace(page, fixture.workspaceEmpty.id);
  await navigate(page, '/restaurant');
  await expect(page.getByText('No restaurants are available in this authorized scope.')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await selectWorkspace(page, fixture.workspaceA.id);
  await selectRestaurant(page, fixture.restaurantA21.id);
  await navigate(page, '/outlets');
  await expect(page.getByText('No outlets are available for the selected authorized restaurant.')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('08 API failure shows an error without a misleading empty state', async ({ page }) => {
  await login(page, fixture.adminA);
  await selectWorkspace(page, fixture.workspaceA.id);
  await page.route('**/api/v1/restaurants?**', async (route) => {
    if (route.request().method() === 'GET') await route.abort('failed');
    else await route.continue();
  });
  await navigate(page, '/restaurant');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByText('No restaurants are available in this authorized scope.')).toHaveCount(0);
  await page.unrouteAll({ behavior: 'wait' });
  await selectRestaurant(page, fixture.restaurantA.id);
  await page.route('**/api/v1/outlets?**', (route) => route.abort('failed'));
  await navigate(page, '/outlets');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByText('No outlets are available for the selected authorized restaurant.')).toHaveCount(0);
});

test('09 invalid restaurant and outlet input is visibly rejected', async ({ page }) => {
  await login(page, fixture.adminA);
  await selectWorkspace(page, fixture.workspaceA.id);
  await navigate(page, '/restaurant/new');
  await fillRestaurant(page, 'x', 'x');
  const nameInput = page.locator('input[name="restaurantName"]');
  const rejectedRestaurant = page.waitForResponse((response) =>
    response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/v1/restaurants');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  expect((await rejectedRestaurant).status()).toBe(400);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(nameInput).toHaveValue('x');
  await selectRestaurant(page, fixture.restaurantA.id);
  await navigate(page, '/outlets/new');
  await fillOutlet(page, 'x', 'x');
  const rejectedOutlet = page.waitForResponse((response) =>
    response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/v1/outlets');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  expect((await rejectedOutlet).status()).toBe(400);
  await expect(page.getByRole('alert')).toBeVisible();
  const invalidRecords = await dbQuery(
    "SELECT (SELECT count(*) FROM restaurants WHERE code = 'x') + (SELECT count(*) FROM outlets WHERE code = 'x') AS total");
  expect(Number(invalidRecords.rows[0].total)).toBe(0);
});

test('10 restricted outlet-scoped user is denied outlet creation', async ({ page }) => {
  const token = await login(page, fixture.restrictedA);
  await expect(page.getByLabel('Outlet', { exact: true })).toHaveValue(fixture.outletA1.id);
  await page.goto('/outlets/new');
  await expect(page.getByRole('heading', { name: 'Permission required' })).toBeVisible();
  const status = await page.evaluate(async ({ accessToken, restaurantId }) => {
    const response = await fetch('/api/v1/outlets', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        restaurantId, name: 'Restricted Create Attempt', code: 'NOAUTH',
        addressLine1: '100 Test Street', city: 'Test City', country: 'IN',
        timezone: 'Asia/Kolkata', currency: 'INR',
      }),
    });
    return response.status;
  }, { accessToken: token, restaurantId: fixture.restaurantA.id }).catch(() => {
    throw new Error('Restricted-user request failed; authorization details withheld.');
  });
  expect(status).toBe(403);
  const deniedRecords = await dbQuery("SELECT count(*) AS total FROM outlets WHERE name = 'Restricted Create Attempt'");
  expect(Number(deniedRecords.rows[0].total)).toBe(0);
});

test('11 permitted context switching stays scoped and foreign tenant access is denied', async ({ page, context }) => {
  await login(page, fixture.adminA);
  await selectWorkspace(page, fixture.workspaceA.id);
  await selectRestaurant(page, fixture.restaurantA.id);
  await navigate(page, '/outlets');
  await expect(page.getByRole('row', { name: new RegExp(fixture.outletA1.name) })).toBeVisible();
  await selectRestaurant(page, fixture.restaurantA2.id);
  await navigate(page, '/outlets');
  await expect(page.getByRole('row', { name: new RegExp(fixture.outletA2.name) })).toBeVisible();
  await expect(page.getByRole('row', { name: new RegExp(fixture.outletA1.name) })).toHaveCount(0);

  const foreignPage = await context.newPage();
  const foreignToken = await login(foreignPage, fixture.adminB);
  await selectWorkspace(foreignPage, fixture.workspaceB.id);
  await navigate(foreignPage, '/restaurant');
  await expect(foreignPage.getByRole('row', { name: new RegExp(fixture.restaurantB.name) })).toBeVisible();
  await expect(foreignPage.getByRole('row', { name: new RegExp(fixture.restaurantA.name) })).toHaveCount(0);
  await foreignPage.route(`**/api/v1/restaurants/${fixture.restaurantB.id}`, (route) =>
    route.continue({ url: route.request().url().replace(fixture.restaurantB.id, fixture.restaurantA.id) }));
  const foreignRead = foreignPage.waitForResponse((response) =>
    response.request().method() === 'GET' && /\/api\/v1\/restaurants\/[^/]+$/.test(new URL(response.url()).pathname));
  await navigate(foreignPage, `/restaurant/${fixture.restaurantB.id}`);
  expect((await foreignRead).status()).toBe(403);
  await expect(foreignPage.locator('.admin-page [role="alert"]')).toBeVisible();
  await expect(foreignPage.locator('input[name="restaurantName"]')).not.toHaveValue(fixture.restaurantA.name);
  await foreignPage.unrouteAll({ behavior: 'wait' });
  await selectRestaurant(foreignPage, fixture.restaurantB.id);
  await navigate(foreignPage, '/outlets');
  await expect(foreignPage.getByRole('row', { name: new RegExp(fixture.outletB.name) })).toBeVisible();
  await foreignPage.route(`**/api/v1/outlets/${fixture.outletB.id}`, (route) =>
    route.continue({ url: route.request().url().replace(fixture.outletB.id, fixture.outletA1.id) }));
  const foreignOutletRead = foreignPage.waitForResponse((response) =>
    response.request().method() === 'GET' && /\/api\/v1\/outlets\/[^/]+$/.test(new URL(response.url()).pathname));
  await navigate(foreignPage, `/outlets/${fixture.outletB.id}`);
  expect((await foreignOutletRead).status()).toBe(403);
  await expect(foreignPage.getByRole('alert')).toBeVisible();
  await expect(foreignPage.locator('input[name="outletName"]')).not.toHaveValue(fixture.outletA1.name);
  await foreignPage.unrouteAll({ behavior: 'wait' });

  const deniedResponses = await foreignPage.evaluate(async (data) => {
    const headers = {
      Authorization: `Bearer ${data.token}`,
      'Content-Type': 'application/json',
      'X-Organization-Id': data.organizationB,
      'X-Workspace-Id': data.workspaceB,
      'X-Restaurant-Id': data.restaurantB,
    };
    const requests = [
      ['POST', '/api/v1/restaurants', {
        workspaceId: data.workspaceA, name: 'Denied Foreign Restaurant', code: 'P100-DENIED-R',
        timezone: 'Asia/Kolkata', currency: 'INR', locale: 'en-IN',
      }],
      ['POST', '/api/v1/outlets', {
        restaurantId: data.restaurantA, name: 'Denied Foreign Outlet', code: 'P100-DENIED-O',
        addressLine1: '100 Test Street', city: 'Test City', country: 'IN',
        timezone: 'Asia/Kolkata', currency: 'INR',
      }],
      ['PATCH', `/api/v1/restaurants/${data.restaurantA}`, { name: 'Denied Foreign Restaurant Update' }],
      ['PATCH', `/api/v1/outlets/${data.outletA}`, { name: 'Denied Foreign Outlet Update' }],
      ['PATCH', `/api/v1/restaurants/${data.restaurantB}`, {
        workspaceId: data.workspaceA, name: 'Denied Restaurant Reparent',
      }],
      ['PATCH', `/api/v1/outlets/${data.outletB}`, {
        restaurantId: data.restaurantA, name: 'Denied Outlet Reparent',
      }],
    ];
    const responses = [];
    for (const [method, url, body] of requests) {
      const response = await fetch(url, { method, headers, body: JSON.stringify(body) });
      responses.push({ path: new URL(response.url).pathname, status: response.status });
    }
    return responses;
  }, {
    token: foreignToken,
    organizationB: fixture.organizationB.id,
    workspaceA: fixture.workspaceA.id,
    workspaceB: fixture.workspaceB.id,
    restaurantA: fixture.restaurantA.id,
    restaurantB: fixture.restaurantB.id,
    outletA: fixture.outletA1.id,
    outletB: fixture.outletB.id,
  }).catch(() => {
    throw new Error('Foreign-scope requests failed; authorization details withheld.');
  });
  expect(deniedResponses).toEqual([
    { path: '/api/v1/restaurants', status: 403 },
    { path: '/api/v1/outlets', status: 403 },
    { path: `/api/v1/restaurants/${fixture.restaurantA.id}`, status: 403 },
    { path: `/api/v1/outlets/${fixture.outletA1.id}`, status: 403 },
    { path: `/api/v1/restaurants/${fixture.restaurantB.id}`, status: 400 },
    { path: `/api/v1/outlets/${fixture.outletB.id}`, status: 400 },
  ]);
  const restaurantA = await dbQuery('SELECT workspace_id, name FROM restaurants WHERE id = $1', [fixture.restaurantA.id]);
  const restaurantB = await dbQuery('SELECT workspace_id, name FROM restaurants WHERE id = $1', [fixture.restaurantB.id]);
  const outletA = await dbQuery('SELECT restaurant_id, name FROM outlets WHERE id = $1', [fixture.outletA1.id]);
  const outletB = await dbQuery('SELECT restaurant_id, name FROM outlets WHERE id = $1', [fixture.outletB.id]);
  expect(restaurantA.rows).toEqual([{ workspace_id: fixture.workspaceA.id, name: fixture.restaurantA.name }]);
  expect(restaurantB.rows).toEqual([{ workspace_id: fixture.workspaceB.id, name: fixture.restaurantB.name }]);
  expect(outletA.rows).toEqual([{ restaurant_id: fixture.restaurantA.id, name: fixture.outletA1.name }]);
  expect(outletB.rows).toEqual([{ restaurant_id: fixture.restaurantB.id, name: fixture.outletB.name }]);
  const deniedCreates = await dbQuery(
    "SELECT (SELECT count(*) FROM restaurants WHERE code = 'P100-DENIED-R') + (SELECT count(*) FROM outlets WHERE code = 'P100-DENIED-O') AS total",
  );
  expect(Number(deniedCreates.rows[0].total)).toBe(0);
});

test('12 created records retain parent relationships and required create/update audit events', async ({ page }) => {
  const restaurant = await dbQuery('SELECT id, workspace_id, name FROM restaurants WHERE code = $1', [fixture.createdRestaurantCode]);
  const outlet = await dbQuery('SELECT id, restaurant_id, name FROM outlets WHERE code = $1', [fixture.createdOutletCode]);
  expect(restaurant.rowCount).toBe(1);
  expect(outlet.rowCount).toBe(1);
  const restaurantId = restaurant.rows[0].id;
  const outletId = outlet.rows[0].id;
  expect(restaurant.rows[0].workspace_id).toBe(fixture.workspaceA.id);
  expect(restaurant.rows[0].name).toBe(fixture.updatedRestaurantName);
  expect(outlet.rows[0].restaurant_id).toBe(restaurantId);
  expect(outlet.rows[0].name).toBe(fixture.updatedOutletName);

  for (const [resourceType, resourceId, parentColumn, expectedParent] of [
    ['RESTAURANT', restaurantId, 'workspace_id', fixture.workspaceA.id],
    ['OUTLET', outletId, 'restaurant_id', restaurantId],
  ]) {
    const audit = await dbQuery(
      `SELECT action, status, actor_user_id, organization_id, workspace_id, restaurant_id, outlet_id
       FROM audit_logs WHERE resource_type = $1 AND resource_id = $2 ORDER BY action`,
      [resourceType, resourceId],
    );
    expect(audit.rows.map((row) => row.action).sort()).toEqual(['CREATE', 'UPDATE']);
    expect(audit.rows.every((row) => row.status === 'SUCCESS' && row.actor_user_id === fixture.adminA.id &&
      row.organization_id === fixture.organizationA.id)).toBe(true);
    if (parentColumn === 'workspace_id') {
      expect(audit.rows.every((row) => row.workspace_id === expectedParent && row.restaurant_id === restaurantId)).toBe(true);
    } else {
      expect(audit.rows.every((row) => row.restaurant_id === expectedParent && row.outlet_id === outletId)).toBe(true);
    }
  }

  await login(page, fixture.adminA);
  await selectWorkspace(page, fixture.workspaceA.id);
  await navigate(page, `/restaurant/${restaurantId}`);
  await expect(page.locator('input[name="restaurantName"]')).toHaveValue(fixture.updatedRestaurantName);
});
