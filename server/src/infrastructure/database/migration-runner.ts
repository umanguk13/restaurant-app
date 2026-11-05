import { QueryInterface, QueryTypes, Sequelize } from 'sequelize';
import { up as tenancyUp, down as tenancyDown } from '../../modules/tenancy/infrastructure/migrations/001-create-tenancy';
import { up as accessUp, down as accessDown } from '../../modules/access/infrastructure/migrations/002-create-access';
import { up as authUp, down as authDown } from '../../modules/auth/infrastructure/migrations/003-create-authentication';
import { up as auditUp, down as auditDown } from '../../modules/audit/infrastructure/migrations/004-create-audit-logs';
import { up as restaurantAdminUp, down as restaurantAdminDown } from '../../modules/restaurant-admin/infrastructure/migrations/005-create-restaurant-admin';
import { up as catalogUp, down as catalogDown } from '../../modules/catalog/infrastructure/migrations/006-create-catalog';
import { up as ordersUp, down as ordersDown } from '../../modules/orders/infrastructure/migrations/007-create-orders';
import { up as onlineOrderingUp, down as onlineOrderingDown } from '../../modules/online-ordering/infrastructure/migrations/008-create-online-ordering';
import { up as inventoryUp, down as inventoryDown } from '../../modules/inventory/infrastructure/migrations/009-create-inventory';
import { up as procurementUp, down as procurementDown } from '../../modules/procurement/infrastructure/migrations/010-create-procurement';
import { up as paymentsUp, down as paymentsDown } from '../../modules/payments/infrastructure/migrations/011-create-payments';
import { up as customersUp, down as customersDown } from '../../modules/customers/infrastructure/migrations/012-create-customers';
import { up as loyaltyUp, down as loyaltyDown } from '../../modules/loyalty/infrastructure/migrations/013-create-loyalty';
import { up as reportingUp, down as reportingDown } from '../../modules/reporting/infrastructure/migrations/014-create-reporting';
import { up as notificationsUp, down as notificationsDown } from '../../modules/notifications/infrastructure/migrations/015-create-notifications';
import { up as workforceUp, down as workforceDown } from '../../modules/workforce/infrastructure/migrations/016-create-workforce';
import { up as leaveUp, down as leaveDown } from '../../modules/workforce/infrastructure/migrations/017-create-workforce-leave';
import { up as workforcePerformanceUp, down as workforcePerformanceDown } from '../../modules/workforce/infrastructure/migrations/018-create-workforce-performance';
import { up as workforcePerformanceConcurrencyUp, down as workforcePerformanceConcurrencyDown } from '../../modules/workforce/infrastructure/migrations/019-harden-workforce-performance-concurrency';
import { up as expensesUp, down as expensesDown } from '../../modules/expenses/infrastructure/migrations/020-create-expenses-cash';
import { up as expenseCapabilityFixUp, down as expenseCapabilityFixDown } from '../../modules/expenses/infrastructure/migrations/021-seed-expense-capability-fix';
import { up as feedbackUp, down as feedbackDown } from '../../modules/feedback/infrastructure/migrations/022-create-feedback';
import { up as crmEngagementUp, down as crmEngagementDown } from '../../modules/crm-engagement/infrastructure/migrations/023-create-crm-engagement';
import { up as storedValueUp, down as storedValueDown } from '../../modules/stored-value/infrastructure/migrations/024-create-stored-value';
import { up as walletTenderUp, down as walletTenderDown } from '../../modules/stored-value/infrastructure/migrations/025-add-wallet-order-tender';
import { up as giftCardTenderUp, down as giftCardTenderDown } from '../../modules/stored-value/infrastructure/migrations/026-add-gift-card-order-tender';
import { up as integrationPermissionsUp, down as integrationPermissionsDown } from '../../modules/integration/infrastructure/migrations/027-create-integration-permissions';
import { up as kitchenUp, down as kitchenDown } from '../../modules/kitchen/infrastructure/migrations/028-create-kitchen';
import { up as inventoryReorderUp, down as inventoryReorderDown } from '../../modules/inventory/infrastructure/migrations/029-create-inventory-reorder-config';
import { up as inventoryRecipesUp, down as inventoryRecipesDown } from '../../modules/inventory/infrastructure/migrations/030-create-inventory-recipes';
import { up as inventoryConsumptionsUp, down as inventoryConsumptionsDown } from '../../modules/inventory/infrastructure/migrations/031-create-inventory-consumptions';
import { up as inventoryConsumptionReversalsUp, down as inventoryConsumptionReversalsDown } from '../../modules/inventory/infrastructure/migrations/032-create-inventory-consumption-reversals';
import { up as completedOrderVoidUp, down as completedOrderVoidDown } from '../../modules/orders/infrastructure/migrations/033-add-completed-order-void';
import { up as aggregatorFoundationUp, down as aggregatorFoundationDown } from '../../modules/integration/infrastructure/migrations/034-create-aggregator-foundation';
import { up as orderIdempotencyScopeUp, down as orderIdempotencyScopeDown } from '../../modules/orders/infrastructure/migrations/035-enforce-null-outlet-order-idempotency';
import { up as aggregatorClaimFencingUp, down as aggregatorClaimFencingDown } from '../../modules/integration/infrastructure/migrations/036-fence-aggregator-event-claims';
import { up as catalogCompletionUp, down as catalogCompletionDown } from '../../modules/catalog/infrastructure/migrations/037-complete-catalog-pricing-variants';
import { up as scopedSettingsUp, down as scopedSettingsDown } from '../../modules/settings/infrastructure/migrations/038-create-scoped-settings';

export interface MigrationDefinition {
  name: string;
  up: (queryInterface: QueryInterface) => Promise<void>;
  down: (queryInterface: QueryInterface) => Promise<void>;
}

export const migrations: MigrationDefinition[] = [
  { name: '001-create-tenancy', up: tenancyUp, down: tenancyDown },
  { name: '002-create-access', up: accessUp, down: accessDown },
  { name: '003-create-authentication', up: authUp, down: authDown },
  { name: '004-create-audit-logs', up: auditUp, down: auditDown },
  { name: '005-create-restaurant-admin', up: restaurantAdminUp, down: restaurantAdminDown },
  { name: '006-create-catalog', up: catalogUp, down: catalogDown },
  { name: '007-create-orders', up: ordersUp, down: ordersDown },
  { name: '008-create-online-ordering', up: onlineOrderingUp, down: onlineOrderingDown },
  { name: '009-create-inventory', up: inventoryUp, down: inventoryDown },
  { name: '010-create-procurement', up: procurementUp, down: procurementDown },
  { name: '011-create-payments', up: paymentsUp, down: paymentsDown },
  { name: '012-create-customers', up: customersUp, down: customersDown },
  { name: '013-create-loyalty', up: loyaltyUp, down: loyaltyDown },
  { name: '014-create-reporting', up: reportingUp, down: reportingDown },
  { name: '015-create-notifications', up: notificationsUp, down: notificationsDown },
  { name: '016-create-workforce', up: workforceUp, down: workforceDown },
  { name: '017-create-workforce-leave', up: leaveUp, down: leaveDown },
  { name: '018-create-workforce-performance', up: workforcePerformanceUp, down: workforcePerformanceDown },
  { name: '019-harden-workforce-performance-concurrency', up: workforcePerformanceConcurrencyUp, down: workforcePerformanceConcurrencyDown },
  { name: '020-create-expenses-cash', up: expensesUp, down: expensesDown },
  { name: '021-seed-expense-capability-fix', up: expenseCapabilityFixUp, down: expenseCapabilityFixDown },
  { name: '022-create-feedback', up: feedbackUp, down: feedbackDown },
  { name: '023-create-crm-engagement', up: crmEngagementUp, down: crmEngagementDown },
  { name: '024-create-stored-value', up: storedValueUp, down: storedValueDown },
  { name: '025-add-wallet-order-tender', up: walletTenderUp, down: walletTenderDown },
  { name: '026-add-gift-card-order-tender', up: giftCardTenderUp, down: giftCardTenderDown },
  { name: '027-create-integration-permissions', up: integrationPermissionsUp, down: integrationPermissionsDown },
  { name: '028-create-kitchen', up: kitchenUp, down: kitchenDown },
  { name: '029-create-inventory-reorder-config', up: inventoryReorderUp, down: inventoryReorderDown },
  { name: '030-create-inventory-recipes', up: inventoryRecipesUp, down: inventoryRecipesDown },
  { name: '031-create-inventory-consumptions', up: inventoryConsumptionsUp, down: inventoryConsumptionsDown },
  { name: '032-create-inventory-consumption-reversals', up: inventoryConsumptionReversalsUp, down: inventoryConsumptionReversalsDown },
  { name: '033-add-completed-order-void', up: completedOrderVoidUp, down: completedOrderVoidDown },
  { name: '034-create-aggregator-foundation', up: aggregatorFoundationUp, down: aggregatorFoundationDown },
  { name: '035-enforce-null-outlet-order-idempotency', up: orderIdempotencyScopeUp, down: orderIdempotencyScopeDown },
  { name: '036-fence-aggregator-event-claims', up: aggregatorClaimFencingUp, down: aggregatorClaimFencingDown },
  { name: '037-complete-catalog-pricing-variants', up: catalogCompletionUp, down: catalogCompletionDown },
  { name: '038-create-scoped-settings', up: scopedSettingsUp, down: scopedSettingsDown },
];

export class MigrationRunner {
  constructor(private readonly sequelize: Sequelize) {}

  private async ensureTrackingTable(): Promise<void> {
    await this.sequelize.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name VARCHAR(255) PRIMARY KEY,
        "appliedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
  }

  async status(): Promise<Array<{ name: string; applied: boolean }>> {
    await this.ensureTrackingTable();
    const rows = (await this.sequelize.query('SELECT name FROM schema_migrations ORDER BY name ASC', { type: QueryTypes.SELECT })) as Array<{ name: string }>;
    const applied = new Set(rows.map((row) => row.name));
    return migrations.map((migration) => ({ name: migration.name, applied: applied.has(migration.name) }));
  }

  async up(): Promise<void> {
    await this.ensureTrackingTable();
    const queryInterface = this.sequelize.getQueryInterface();
    const rows = (await this.sequelize.query('SELECT name FROM schema_migrations ORDER BY name ASC', { type: QueryTypes.SELECT })) as Array<{ name: string }>;
    const applied = new Set(rows.map((row) => row.name));

    for (const migration of migrations) {
      if (applied.has(migration.name)) continue;
      await migration.up(queryInterface);
      await queryInterface.bulkInsert('schema_migrations', [{ name: migration.name, appliedAt: new Date() }]);
    }
  }

  async down(): Promise<void> {
    await this.ensureTrackingTable();
    const queryInterface = this.sequelize.getQueryInterface();
    const rows = (await this.sequelize.query('SELECT name FROM schema_migrations ORDER BY name DESC', { type: QueryTypes.SELECT })) as Array<{ name: string }>;
    if (rows.length === 0) return;

    for (const row of rows) {
      const migration = migrations.find((item) => item.name === row.name);
      if (!migration) continue;
      await migration.down(queryInterface);
      await queryInterface.bulkDelete('schema_migrations', { name: migration.name });
    }
  }
}
