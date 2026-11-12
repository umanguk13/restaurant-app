# Restaurant Operations & Management Platform

RestaurantOS is a restaurant operations and management platform for POS, orders, menu, inventory, staff access, and multi-outlet management.

## Product positioning

- RestaurantOS is the operating layer for restaurant groups managing multiple restaurants and outlets.
- The current implementation is frontend-focused and intentionally keeps backend integration out of scope.
- Features are delivered through mock data, route-based UX flows, and a multi-context restaurant shell.

## Preview mode

- Run the frontend with: `npm run dev:client`
- Build, test and CI commands, Node/npm requirements, and the local font strategy are documented in [docs/development/BUILD-AND-CI.md](docs/development/BUILD-AND-CI.md). Install with `npm ci --legacy-peer-deps`; run the full validation with `npm run ci:validate`.
- Open the app in the browser and use the existing demo login flow for preview purposes.
- The shell is designed to work without a real backend session while the product is being hardened.

## Active product scope

- Multi-restaurant context and outlet switching
- Orders, POS, kitchen, inventory, procurement, menu, customers, and reports
- Role-based access and permissions UX
- Offline/PWA operational UX and QR ordering foundations

## Backend foundation

The repository now includes a backend foundation under `server/` with Clean Architecture boundaries, Express, Sequelize, PostgreSQL infrastructure, request correlation, structured logging, validation, OpenAPI, and Jest/Supertest support.

### Backend scripts

- Before starting the backend, create `.env` from `.env.example` (or update your existing `.env`). Set `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` to two different random values of at least 32 characters each. For example, run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` twice and put one result in each setting. Keep `.env` private; the backend loads it automatically from the project root.
- `npm run server:dev`
- `npm run server:build`
- `npm run server:start`
- `npm run server:test`
- `npm run server:test:watch`

When PostgreSQL is enabled, backend startup creates the configured database if it is missing, then applies pending schema migrations before serving requests. The configured database role must be able to connect to the `postgres` maintenance database and have `CREATEDB` privilege when the target database does not exist. Migrations serialize across application instances.

To create the first login on a fresh database, set all six `INITIAL_ADMIN_*` values in the private `.env`: email, password (12-72 UTF-8 bytes), first name, last name, organization name, and organization code. Restart the backend; it creates the administrator and organization only when the users table is empty. The password is hashed, never reset by later startups, and the completion is recorded in the database. Remove the bootstrap values from `.env` after successful creation. No default credentials are provided. The initial role receives active platform permissions except delivery-aggregator permissions.

### Fresh installation and first login

1. Install and start PostgreSQL. The application can create its database, but does not install or start the PostgreSQL service.
2. Configure the connection in your private `.env` using `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD`, or `DATABASE_URL`. If `DATABASE_URL` is set, it takes precedence over the individual connection settings. Use a database role with the privileges described above.
3. Set all six bootstrap values before starting:

   ```dotenv
   INITIAL_ADMIN_EMAIL=admin@your-company.example
   INITIAL_ADMIN_PASSWORD=<your-private-password>
   INITIAL_ADMIN_FIRST_NAME=Admin
   INITIAL_ADMIN_LAST_NAME=User
   INITIAL_ADMIN_ORGANIZATION_NAME=Your Restaurant Group
   INITIAL_ADMIN_ORGANIZATION_CODE=YOUR-GROUP
   ```

   Replace the email, organization details, and password placeholder with your own values. Use at least 12 characters and no more than 72 UTF-8 bytes for the password. Configure the two JWT secrets described above as well.
4. Run `npm run dev` from the project root to start the API and Angular frontend. Alternatively, run `npm run server:dev` and `npm run dev:client` in separate terminals.
5. Wait for the API startup log `INITIAL_ADMIN_BOOTSTRAPPED`, then open `http://localhost:4200` and sign in with your configured email and password.
6. Remove all six `INITIAL_ADMIN_*` values from `.env` after successful creation. Future startups preserve the account and password. Configure these values again before starting with a new empty database.

The initial seed creates an organization, one user, its administrator role/grants, and one default workspace, restaurant, and outlet (`Main Workspace`, the organization name as the restaurant name, and `Main Outlet`; Asia/Kolkata, INR, en-IN) so the portal has a selectable location after login. Update the placeholder outlet address in the Admin area. No demo operational records are created. Existing databases are never dropped or reset by startup. If users already exist, the seed is skipped rather than adding an extra administrator.

Initial administrators and platform super administrators with organization-level restaurant read access can open **Restaurants** without selecting a workspace, restaurant, or outlet. The directory lists all restaurants authorized within the authenticated organization, across its workspaces; it does not grant cross-organization access. Administrators with restaurant creation access across the organization can open **Create restaurant** and choose an authorized parent workspace in the form without changing the application location. Workspace-scoped creators remain limited to their selected authorized workspace. The backend checks creation authority on the chosen workspace; operational modules retain their location requirements.

### Explicit disposable local demo reset

Only after explicitly approving deletion of your own disposable local data, run:

```powershell
npx tsx scripts\reset-local-demo.ts --confirm-reset=resturant-app
```

This separate, destructive development utility accepts only the database `resturant-app`, a loopback PostgreSQL server, `NODE_ENV=development`, and a connection user that owns the database. It locks and replaces business data in one transaction, preserves migrations and reference catalogs, and refuses to run if aggregator records exist. It does not migrate schemas, drop databases, change application authorization, or run during startup.

The fixture creates 1 organization, 2 workspaces, 6 restaurants, 18 outlets, and 7 real role-scoped login accounts: Initial Administrator, Platform Super Admin, Restaurant Manager, Outlet Manager, Cashier, Inventory Manager, and Delivery Operations Lead. Organization administrators can select all locations; restaurant roles are restricted to Royal Spice West and outlet roles to its Main Outlet. Operational samples include catalog, customers, loyalty, stored value, inventory/recipes, suppliers/procurement, orders/KOT, pending payments, expenses/petty cash, workforce/leave, draft CRM campaigns, feedback, and notifications. Samples are synthetic: no provider settlement or messages are sent. Technical histories/counters are not populated with fabricated runtime activity.

Unique generated passwords and context IDs are saved only in the Git-ignored `.env.demo-logins.json`; passwords are hashed in PostgreSQL and never printed by the utility. Keep that file private. The utility refuses to overwrite an existing credential file; move it aside explicitly before another approved reset. The Users/Roles and other documented mock screens remain frontend previews and may not display database fixtures.

Run `npx tsx scripts\verify-local-demo.ts` to check all seven logins, location visibility, exact sample-list counts, and selected scope/permission denials against the real local PostgreSQL database through the Express HTTP application. It also initializes the standard lazy reporting catalogs and logs out its verification sessions. This is HTTP/database verification, not authenticated browser acceptance.
