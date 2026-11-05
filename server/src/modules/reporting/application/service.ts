import { QueryTypes, Sequelize } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { ErrorCode } from '../../../shared/errors/error-codes';
import { AuditService } from '../../audit/application/audit-service';
import { OutletSettingsModel, RestaurantSettingsModel } from '../../restaurant-admin/infrastructure/models';
import { OutletModel, RestaurantModel } from '../../tenancy/infrastructure/models';
import { AnalyticsMetricModel, ReportDefinitionModel, ReportExecutionModel } from '../infrastructure/models';
import { AnalyticsMetric, ReportDefinition, ReportingActor } from '../domain/entities';

const REPORTS: Array<{ code: string; name: string; category: string; reportType: string; description: string }> = [
  ['SALES_SUMMARY', 'Sales Summary', 'SALES', 'SUMMARY', 'Completed-order sales totals.'], ['ORDER_SUMMARY', 'Order Summary', 'ORDERS', 'SUMMARY', 'Order counts and type breakdown.'], ['PAYMENT_SUMMARY', 'Payment Summary', 'PAYMENTS', 'SUMMARY', 'Captured and refunded payment totals.'], ['INVENTORY_SUMMARY', 'Inventory Summary', 'INVENTORY', 'TABULAR', 'Current stock balances and values.'], ['PROCUREMENT_SUMMARY', 'Procurement Summary', 'PROCUREMENT', 'SUMMARY', 'Purchase order status and value totals.'], ['CUSTOMER_SUMMARY', 'Customer Summary', 'CUSTOMERS', 'SUMMARY', 'Customer counts and customer order association.'], ['LOYALTY_SUMMARY', 'Loyalty Summary', 'LOYALTY', 'SUMMARY', 'Loyalty ledger totals and outstanding points.'],
].map(([code, name, category, reportType, description]) => ({ code, name, category, reportType, description }));
const METRICS: Array<[string, string, string, string, string, string]> = [
  ['TOTAL_SALES', 'Total Sales', 'SALES', 'CURRENCY', 'SUM', 'USD'], ['NET_SALES', 'Net Sales', 'SALES', 'CURRENCY', 'SUM', 'USD'], ['TOTAL_ORDERS', 'Total Orders', 'ORDERS', 'INTEGER', 'COUNT', 'count'], ['COMPLETED_ORDERS', 'Completed Orders', 'ORDERS', 'INTEGER', 'COUNT', 'count'], ['CANCELLED_ORDERS', 'Cancelled Orders', 'ORDERS', 'INTEGER', 'COUNT', 'count'], ['AVERAGE_ORDER_VALUE', 'Average Order Value', 'SALES', 'CURRENCY', 'AVG', 'USD'], ['TOTAL_DISCOUNTS', 'Total Discounts', 'SALES', 'CURRENCY', 'SUM', 'USD'], ['TOTAL_TAX', 'Total Tax', 'SALES', 'CURRENCY', 'SUM', 'USD'], ['CAPTURED_PAYMENTS', 'Captured Payments', 'PAYMENTS', 'CURRENCY', 'SUM', 'USD'], ['REFUNDED_PAYMENTS', 'Refunded Payments', 'PAYMENTS', 'CURRENCY', 'SUM', 'USD'], ['ACTIVE_CUSTOMERS', 'Active Customers', 'CUSTOMERS', 'INTEGER', 'COUNT', 'count'], ['NEW_CUSTOMERS', 'New Customers', 'CUSTOMERS', 'INTEGER', 'COUNT', 'count'], ['LOW_STOCK_ITEMS', 'Low Stock Items', 'INVENTORY', 'INTEGER', 'COUNT', 'count'], ['OPEN_PURCHASE_ORDERS', 'Open Purchase Orders', 'PROCUREMENT', 'INTEGER', 'COUNT', 'count'], ['POINTS_EARNED', 'Points Earned', 'LOYALTY', 'INTEGER', 'SUM', 'points'], ['POINTS_REDEEMED', 'Points Redeemed', 'LOYALTY', 'INTEGER', 'SUM', 'points'],
];
function fail(message: string, code: ErrorCode = 'VALIDATION_ERROR', status = 400): never { throw new AppError(code, message, status); }
function page(pageNumber = 1, pageSize = 50, total = 0) { const size = Math.min(100, Math.max(1, pageSize)); const pageValue = Math.max(1, pageNumber); return { page: pageValue, pageSize: size, total, totalPages: Math.max(1, Math.ceil(total / size)) }; }
function dateParams(parameters: Record<string, unknown>): { dateFrom: string; dateTo: string; outletId?: string } { const dateFrom = String(parameters.dateFrom ?? ''); const dateTo = String(parameters.dateTo ?? ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(dateFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(dateTo)) fail('dateFrom and dateTo must use YYYY-MM-DD.'); if (dateFrom > dateTo) fail('dateFrom cannot be after dateTo.'); return { dateFrom, dateTo, outletId: parameters.outletId ? String(parameters.outletId) : undefined }; }
function scopeClause(outletId?: string): string { return outletId ? ' AND outlet_id = :outletId' : ''; }
function numeric(value: unknown): number { return Number(value ?? 0); }

async function resolveBusinessTimezone(restaurantId: string, outletId?: string): Promise<string> {
  const restaurantSettings = await RestaurantSettingsModel.findOne({ where: { restaurantId, status: 'ACTIVE' } });
  if (outletId) {
    const outlet = await OutletModel.findOne({ where: { id: outletId, restaurantId } });
    if (outlet) {
      const outletSettings = await OutletSettingsModel.findOne({ where: { outletId, status: 'ACTIVE' } });
      if (outletSettings?.timezone) return outletSettings.timezone;
    }
  }
  if (restaurantSettings?.timezone) return restaurantSettings.timezone;
  const restaurant = await RestaurantModel.findOne({ where: { id: restaurantId } });
  return restaurant?.timezone ?? 'UTC';
}

export interface ReportingDependencies { sequelize: Sequelize; audit: AuditService; }
export function createReportingService(dependencies: ReportingDependencies) {
  async function audit(actor: ReportingActor, action: 'CREATE' | 'UPDATE' | 'DELETE', resourceType: string, resourceId: string, metadata?: Record<string, unknown>, outletId: string | null = null): Promise<void> { await dependencies.audit.record({ organizationId: actor.organizationId, workspaceId: actor.workspaceId, restaurantId: actor.restaurantId, outletId, actorType: 'USER', actorUserId: actor.authenticatedUserId, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action, domain: 'REPORTING' as never, resourceType, resourceId, scopeType: 'RESTAURANT', scopeId: actor.restaurantId, status: 'SUCCESS', ipAddress: actor.ipAddress ?? null, userAgent: actor.userAgent ?? null, metadata: metadata ?? null }); }
  async function ensureCatalog(actor: ReportingActor): Promise<void> { for (const item of REPORTS) { await ReportDefinitionModel.findOrCreate({ where: { restaurantId: actor.restaurantId, code: item.code }, defaults: { organizationId: actor.organizationId, workspaceId: actor.workspaceId, restaurantId: actor.restaurantId, name: item.name, code: item.code, description: item.description, category: item.category, reportType: item.reportType, status: 'ACTIVE', supportedScopes: ['RESTAURANT', 'OUTLET'], parameterSchema: { dateFrom: 'YYYY-MM-DD', dateTo: 'YYYY-MM-DD', outletId: 'uuid?' }, outputSchema: { type: 'object' }, queryDefinition: { controlled: true, code: item.code }, version: 1, createdBy: actor.authenticatedUserId, updatedBy: actor.authenticatedUserId } as never }); } for (const item of METRICS) { await AnalyticsMetricModel.findOrCreate({ where: { restaurantId: actor.restaurantId, code: item[0] }, defaults: { organizationId: actor.organizationId, workspaceId: actor.workspaceId, restaurantId: actor.restaurantId, code: item[0], name: item[1], category: item[2], dataType: item[3], aggregation: item[4], unit: item[5], active: true, metadata: { controlled: true }, } as never }); } }
  async function definition(id: string, actor: ReportingActor): Promise<ReportDefinitionModel> { const row = await ReportDefinitionModel.findOne({ where: { id, restaurantId: actor.restaurantId } }); if (!row) fail('Report definition not found.', 'NOT_FOUND', 404); return row; }
  async function executeCode(code: string, actor: ReportingActor, parameters: Record<string, unknown>, allowFailureInjection = false): Promise<{ columns: Array<Record<string, string>>; rows: Array<Record<string, unknown>>; summary: Record<string, unknown> }> {
    if (allowFailureInjection && process.env.NODE_ENV === 'test' && process.env.REPORTING_RUNTIME === '1' && process.env.REPORTING_FORCE_EXECUTION_FAILURE === '1') throw new AppError('DATABASE_ERROR', 'Forced reporting execution failure.', 503);
    const dates = dateParams(parameters); const businessTimezone = await resolveBusinessTimezone(actor.restaurantId, dates.outletId); const replacements: Record<string, unknown> = { restaurantId: actor.restaurantId, dateFrom: dates.dateFrom, dateTo: dates.dateTo, businessTimezone, outletId: dates.outletId ?? null }; const localStart = '(CAST(:dateFrom AS DATE)::timestamp AT TIME ZONE :businessTimezone)'; const localEnd = '((CAST(:dateTo AS DATE) + 1)::timestamp AT TIME ZONE :businessTimezone)'; const period = `"createdAt" >= ${localStart} AND "createdAt" < ${localEnd}`; const orderPeriod = `COALESCE(completed_at, "createdAt") >= ${localStart} AND COALESCE(completed_at, "createdAt") < ${localEnd}`; const outlet = scopeClause(dates.outletId);
    if (code === 'SALES_SUMMARY') { const rows = await dependencies.sequelize.query(`SELECT COALESCE(SUM(subtotal),0) AS gross_sales, COALESCE(SUM(discount_total),0) AS discounts, COALESCE(SUM(tax_total),0) AS taxes, COALESCE(SUM(grand_total),0) AS net_sales, COUNT(*)::int AS order_count, COALESCE(AVG(grand_total),0) AS average_order_value FROM orders WHERE restaurant_id = :restaurantId AND status = 'COMPLETED' AND ${orderPeriod}${outlet}`, { replacements, type: QueryTypes.SELECT }) as Array<Record<string, unknown>>; return { columns: [{ key: 'grossSales', label: 'Gross Sales', dataType: 'CURRENCY' }, { key: 'discounts', label: 'Discounts', dataType: 'CURRENCY' }, { key: 'taxes', label: 'Taxes', dataType: 'CURRENCY' }, { key: 'netSales', label: 'Net Sales', dataType: 'CURRENCY' }, { key: 'orderCount', label: 'Order Count', dataType: 'INTEGER' }, { key: 'averageOrderValue', label: 'Average Order Value', dataType: 'CURRENCY' }], rows: rows.map((row) => ({ grossSales: numeric(row['gross_sales']), discounts: numeric(row['discounts']), taxes: numeric(row['taxes']), netSales: numeric(row['net_sales']), orderCount: numeric(row['order_count']), averageOrderValue: numeric(row['average_order_value']) })), summary: { dateFrom: dates.dateFrom, dateTo: dates.dateTo } }; }
    if (code === 'ORDER_SUMMARY') { const orderType = parameters.orderType ? ' AND order_type = :orderType' : ''; replacements.orderType = parameters.orderType ?? null; const rows = await dependencies.sequelize.query(`SELECT order_type, COUNT(*)::int AS total_orders, COUNT(*) FILTER (WHERE status = 'COMPLETED')::int AS completed_orders, COUNT(*) FILTER (WHERE status = 'CANCELLED')::int AS cancelled_orders, COALESCE(AVG(grand_total) FILTER (WHERE status = 'COMPLETED'),0) AS average_order_value FROM orders WHERE restaurant_id = :restaurantId AND ${orderPeriod}${outlet}${orderType} GROUP BY order_type ORDER BY order_type`, { replacements, type: QueryTypes.SELECT }) as Array<Record<string, unknown>>; return { columns: [{ key: 'orderType', label: 'Order Type', dataType: 'STRING' }, { key: 'totalOrders', label: 'Total Orders', dataType: 'INTEGER' }, { key: 'completedOrders', label: 'Completed Orders', dataType: 'INTEGER' }, { key: 'cancelledOrders', label: 'Cancelled Orders', dataType: 'INTEGER' }, { key: 'averageOrderValue', label: 'Average Order Value', dataType: 'CURRENCY' }], rows: rows.map((row) => ({ orderType: row['order_type'], totalOrders: numeric(row['total_orders']), completedOrders: numeric(row['completed_orders']), cancelledOrders: numeric(row['cancelled_orders']), averageOrderValue: numeric(row['average_order_value']) })), summary: {} }; }
    if (code === 'PAYMENT_SUMMARY') {
      const method = parameters.paymentMethod ? ' AND payment_method = :paymentMethod' : '';
      replacements.paymentMethod = parameters.paymentMethod ?? null;
      const rows = await dependencies.sequelize.query(`WITH payment_totals AS (
        SELECT payment_method, COUNT(*)::int AS payment_count,
          COALESCE(SUM(total_amount) FILTER (WHERE status IN ('CAPTURED','PARTIALLY_REFUNDED','REFUNDED')),0) AS captured_amount
        FROM payments
        WHERE restaurant_id = :restaurantId AND ${period}${outlet}${method}
        GROUP BY payment_method
      ), refund_totals AS (
        SELECT p.payment_method, COALESCE(SUM(r.amount),0) AS refunded_amount
        FROM refunds r
        INNER JOIN payments p ON p.id = r.payment_id
        WHERE r.restaurant_id = :restaurantId AND r.status = 'PROCESSED'
          AND r.processed_at >= ${localStart} AND r.processed_at < ${localEnd}
          ${dates.outletId ? ' AND r.outlet_id = :outletId' : ''}${method}
        GROUP BY p.payment_method
      )
      SELECT COALESCE(payment_totals.payment_method, refund_totals.payment_method) AS payment_method,
        COALESCE(payment_totals.payment_count, 0)::int AS payment_count,
        COALESCE(payment_totals.captured_amount, 0) AS captured_amount,
        COALESCE(refund_totals.refunded_amount, 0) AS refunded_amount
      FROM payment_totals
      FULL OUTER JOIN refund_totals USING (payment_method)
      ORDER BY payment_method`, { replacements, type: QueryTypes.SELECT }) as Array<Record<string, unknown>>;
      return { columns: [{ key: 'paymentMethod', label: 'Payment Method', dataType: 'STRING' }, { key: 'paymentCount', label: 'Payment Count', dataType: 'INTEGER' }, { key: 'capturedAmount', label: 'Captured Amount', dataType: 'CURRENCY' }, { key: 'refundedAmount', label: 'Refunded Amount', dataType: 'CURRENCY' }], rows: rows.map((row) => ({ paymentMethod: row['payment_method'], paymentCount: numeric(row['payment_count']), capturedAmount: numeric(row['captured_amount']), refundedAmount: numeric(row['refunded_amount']), netCollectedAmount: numeric(row['captured_amount']) - numeric(row['refunded_amount']) })), summary: {} };
    }
    if (code === 'CUSTOMER_SUMMARY') { const rows = await dependencies.sequelize.query(`SELECT COUNT(*)::int AS total_customers, COUNT(*) FILTER (WHERE status = 'ACTIVE')::int AS active_customers, COUNT(*) FILTER (WHERE status = 'INACTIVE')::int AS inactive_customers, COUNT(*) FILTER (WHERE created_at >= ${localStart} AND created_at < ${localEnd})::int AS new_customers FROM customers WHERE restaurant_id = :restaurantId`, { replacements, type: QueryTypes.SELECT }) as Array<Record<string, unknown>>; const orders = await dependencies.sequelize.query(`SELECT COUNT(*)::int AS customer_orders, COALESCE(SUM(grand_total),0) AS customer_sales FROM orders WHERE restaurant_id = :restaurantId AND customer_id IS NOT NULL AND status = 'COMPLETED' AND ${orderPeriod}${outlet}`, { replacements, type: QueryTypes.SELECT }) as Array<Record<string, unknown>>; const row = rows[0] ?? {}; return { columns: [], rows: [{ totalCustomers: numeric(row['total_customers']), activeCustomers: numeric(row['active_customers']), inactiveCustomers: numeric(row['inactive_customers']), newCustomers: numeric(row['new_customers']), customerOrders: numeric(orders[0]?.['customer_orders']), customerSales: numeric(orders[0]?.['customer_sales']) }], summary: {} }; }
    if (code === 'LOYALTY_SUMMARY') { const rows = await dependencies.sequelize.query(`SELECT COUNT(DISTINCT loyalty_account_id)::int AS active_accounts, COALESCE(SUM(points) FILTER (WHERE type IN ('EARN','ADJUSTMENT_CREDIT') AND created_at >= ${localStart} AND created_at < ${localEnd}),0) AS points_earned, COALESCE(SUM(ABS(points)) FILTER (WHERE type = 'REDEEM' AND created_at >= ${localStart} AND created_at < ${localEnd}),0) AS points_redeemed, COALESCE(SUM(points) FILTER (WHERE type IN ('ADJUSTMENT_CREDIT','ADJUSTMENT_DEBIT') AND created_at >= ${localStart} AND created_at < ${localEnd}),0) AS points_adjusted, COALESCE(SUM(points),0) AS current_outstanding_points FROM loyalty_transactions WHERE restaurant_id = :restaurantId`, { replacements, type: QueryTypes.SELECT }) as Array<Record<string, unknown>>; const row = rows[0] ?? {}; return { columns: [], rows: [{ activeAccounts: numeric(row['active_accounts']), pointsEarned: numeric(row['points_earned']), pointsRedeemed: numeric(row['points_redeemed']), pointsAdjusted: numeric(row['points_adjusted']), currentOutstandingPoints: numeric(row['current_outstanding_points']) }], summary: {} }; }
    if (code === 'INVENTORY_SUMMARY') { const rows = await dependencies.sequelize.query(`SELECT i.id AS inventory_item_id, i.name, sb.outlet_id, sb.quantity_on_hand, sb.quantity_reserved, sb.quantity_available, sb.average_cost, (sb.quantity_available * sb.average_cost) AS stock_value, (sb.quantity_available <= i.minimum_stock_level) AS low_stock FROM inventory_items i JOIN stock_balances sb ON sb.inventory_item_id = i.id WHERE i.restaurant_id = :restaurantId${dates.outletId ? ' AND sb.outlet_id = :outletId' : ''}${parameters.inventoryItemId ? ' AND i.id = :inventoryItemId' : ''} ORDER BY i.name`, { replacements: { ...replacements, inventoryItemId: parameters.inventoryItemId ?? null }, type: QueryTypes.SELECT }) as Array<Record<string, unknown>>; return { columns: [], rows: rows.map((row) => ({ inventoryItemId: row['inventory_item_id'], name: row['name'], outletId: row['outlet_id'], quantityOnHand: numeric(row['quantity_on_hand']), quantityReserved: numeric(row['quantity_reserved']), quantityAvailable: numeric(row['quantity_available']), averageCost: numeric(row['average_cost']), stockValue: numeric(row['stock_value']), lowStock: row['low_stock'] })), summary: {} }; }
    if (code === 'PROCUREMENT_SUMMARY') {
      const rows = await dependencies.sequelize.query(`WITH filtered_orders AS (
        SELECT id, status, total_amount
        FROM purchase_orders
        WHERE restaurant_id = :restaurantId AND ${period}${outlet}${parameters.supplierId ? ' AND supplier_id = :supplierId' : ''}
      ), item_totals AS (
        SELECT
          COALESCE(SUM(items.ordered_quantity), 0) AS ordered_quantity,
          COALESCE(SUM(items.ordered_quantity * items.unit_cost), 0) AS ordered_item_value,
          COALESCE(SUM(items.received_quantity), 0) AS received_quantity,
          COALESCE(SUM(items.received_quantity * items.unit_cost), 0) AS received_value,
          COALESCE(SUM(items.ordered_quantity - items.received_quantity), 0) AS outstanding_quantity,
          COALESCE(SUM((items.ordered_quantity - items.received_quantity) * items.unit_cost), 0) AS outstanding_value
        FROM purchase_order_items items
        INNER JOIN filtered_orders orders ON orders.id = items.purchase_order_id
      )
      SELECT
        COUNT(*)::int AS purchase_order_count,
        COUNT(*) FILTER (WHERE status IN ('SUBMITTED','APPROVED','PARTIALLY_RECEIVED'))::int AS open_purchase_orders,
        COUNT(*) FILTER (WHERE status = 'RECEIVED')::int AS received_orders,
        COALESCE(SUM(total_amount), 0) AS ordered_value,
        item_totals.ordered_quantity,
        item_totals.ordered_item_value,
        item_totals.received_quantity,
        item_totals.received_value,
        item_totals.outstanding_quantity,
        item_totals.outstanding_value
      FROM filtered_orders CROSS JOIN item_totals
      GROUP BY item_totals.ordered_quantity, item_totals.ordered_item_value, item_totals.received_quantity, item_totals.received_value, item_totals.outstanding_quantity, item_totals.outstanding_value`, { replacements: { ...replacements, supplierId: parameters.supplierId ?? null }, type: QueryTypes.SELECT }) as Array<Record<string, unknown>>;
      const row = rows[0] ?? {};
      return { columns: [], rows: [{ purchaseOrderCount: numeric(row['purchase_order_count']), openPurchaseOrders: numeric(row['open_purchase_orders']), receivedOrders: numeric(row['received_orders']), orderedValue: numeric(row['ordered_value']), orderedQuantity: numeric(row['ordered_quantity']), orderedItemValue: numeric(row['ordered_item_value']), receivedQuantity: numeric(row['received_quantity']), receivedValue: numeric(row['received_value']), outstandingQuantity: numeric(row['outstanding_quantity']), outstandingValue: numeric(row['outstanding_value']) }], summary: {} };
    }
    fail(`Unsupported report code: ${code}`, 'NOT_FOUND', 404);
  }
  async function listDefinitions(actor: ReportingActor, query: Record<string, unknown>) { await ensureCatalog(actor); const where: Record<string, unknown> = { restaurantId: actor.restaurantId }; if (query.category) where.category = query.category; if (query.status) where.status = query.status; if (query.reportType) where.reportType = query.reportType; if (query.code) where.code = query.code; const pageValue = Number(query.page ?? 1); const pageSize = Number(query.pageSize ?? 50); const result = await ReportDefinitionModel.findAndCountAll({ where, limit: Math.min(100, pageSize), offset: (pageValue - 1) * Math.min(100, pageSize), order: [['code', 'ASC']] }); return { data: result.rows, pagination: page(pageValue, pageSize, result.count) }; }
  async function createDefinition(input: Record<string, unknown>, actor: ReportingActor): Promise<ReportDefinitionModel> { const code = String(input.code ?? '').toUpperCase(); if (!REPORTS.some((item) => item.code === code)) fail('Only controlled report catalog codes may be created.'); if (input.queryDefinition || input.sql || input.query) fail('Executable query definitions are not accepted.'); const existing = await ReportDefinitionModel.findOne({ where: { restaurantId: actor.restaurantId, code } }); if (existing) fail('Report code already exists for this restaurant.', 'RESOURCE_CONFLICT', 409); const catalog = REPORTS.find((item) => item.code === code)!; const row = await ReportDefinitionModel.create({ organizationId: actor.organizationId, workspaceId: actor.workspaceId, restaurantId: actor.restaurantId, name: String(input.name ?? catalog.name), code, description: input.description ? String(input.description) : catalog.description, category: catalog.category, reportType: catalog.reportType, status: 'ACTIVE', supportedScopes: ['RESTAURANT', 'OUTLET'], parameterSchema: { dateFrom: 'YYYY-MM-DD', dateTo: 'YYYY-MM-DD', outletId: 'uuid?' }, outputSchema: { type: 'object' }, queryDefinition: { controlled: true, code }, version: 1, createdBy: actor.authenticatedUserId, updatedBy: actor.authenticatedUserId } as never); await audit(actor, 'CREATE', 'REPORT_DEFINITION', row.id, { code }); return row; }
  async function updateDefinition(id: string, input: Record<string, unknown>, actor: ReportingActor): Promise<ReportDefinitionModel> { const row = await definition(id, actor); if (input.queryDefinition || input.sql || input.query) fail('Executable query definitions are not accepted.'); const deactivating = row.status === 'ACTIVE' && input.status === 'INACTIVE'; await row.update({ name: typeof input.name === 'string' ? input.name : row.name, description: typeof input.description === 'string' ? input.description : row.description, status: input.status === 'ACTIVE' || input.status === 'INACTIVE' ? input.status : row.status, updatedBy: actor.authenticatedUserId, version: row.version + 1 }); await audit(actor, deactivating ? 'DELETE' : 'UPDATE', 'REPORT_DEFINITION', row.id, { fields: Object.keys(input) }); return row; }
  async function execute(id: string, parameters: Record<string, unknown>, actor: ReportingActor) { const row = await definition(id, actor); if (row.status !== 'ACTIVE') fail('Report definition is inactive.'); const execution = await ReportExecutionModel.create({ reportDefinitionId: row.id, organizationId: actor.organizationId, workspaceId: actor.workspaceId, restaurantId: actor.restaurantId, outletId: parameters.outletId ? String(parameters.outletId) : null, requestedBy: actor.authenticatedUserId, parameters, status: 'PENDING', startedAt: null, completedAt: null, rowCount: 0, executionMetadata: null, errorCode: null }); try { await execution.update({ status: 'RUNNING', startedAt: new Date() }); const result = await executeCode(row.code, actor, parameters, true); await execution.update({ status: 'COMPLETED', completedAt: new Date(), rowCount: result.rows.length, executionMetadata: { columns: result.columns, summary: result.summary } }); await audit(actor, 'CREATE', 'REPORT_EXECUTION', execution.id, { reportCode: row.code, rowCount: result.rows.length }, execution.outletId); return { execution, ...result, pagination: page(1, 50, result.rows.length) }; } catch (error) { await execution.update({ status: 'FAILED', completedAt: new Date(), errorCode: error instanceof AppError ? error.code : 'REPORT_EXECUTION_FAILED', executionMetadata: null }); throw error; } }
  async function listExecutions(actor: ReportingActor, query: Record<string, unknown>) { const pageValue = Number(query.page ?? 1); const pageSize = Math.min(100, Number(query.pageSize ?? 50)); const result = await ReportExecutionModel.findAndCountAll({ where: { restaurantId: actor.restaurantId, ...(query.status ? { status: query.status } : {}), ...(query.reportDefinitionId ? { reportDefinitionId: query.reportDefinitionId } : {}) }, limit: pageSize, offset: (pageValue - 1) * pageSize, order: [['createdAt', 'DESC']] }); return { data: result.rows, pagination: page(pageValue, pageSize, result.count) }; }
  async function getExecution(id: string, actor: ReportingActor) { const row = await ReportExecutionModel.findOne({ where: { id, restaurantId: actor.restaurantId } }); if (!row) fail('Report execution not found.', 'NOT_FOUND', 404); return row; }
  async function listMetrics(actor: ReportingActor) { await ensureCatalog(actor); return AnalyticsMetricModel.findAll({ where: { restaurantId: actor.restaurantId, active: true }, order: [['code', 'ASC']] }); }
  async function getMetric(code: string, actor: ReportingActor) { await ensureCatalog(actor); const row = await AnalyticsMetricModel.findOne({ where: { restaurantId: actor.restaurantId, code, active: true } }); if (!row) fail('Analytics metric not found.', 'NOT_FOUND', 404); return row; }
  async function kpis(actor: ReportingActor, parameters: Record<string, unknown>) {
    const [sales, orders, payment, customers, inventory, procurement, loyalty] = await Promise.all([
      executeCode('SALES_SUMMARY', actor, parameters),
      executeCode('ORDER_SUMMARY', actor, parameters),
      executeCode('PAYMENT_SUMMARY', actor, parameters),
      executeCode('CUSTOMER_SUMMARY', actor, parameters),
      executeCode('INVENTORY_SUMMARY', actor, parameters),
      executeCode('PROCUREMENT_SUMMARY', actor, parameters),
      executeCode('LOYALTY_SUMMARY', actor, parameters),
    ]);
    const salesRow = sales.rows[0] ?? {};
    const orderRows = orders.rows;
    const paymentRows = payment.rows;
    const customerRow = customers.rows[0] ?? {};
    const inventoryRows = inventory.rows;
    const procurementRow = procurement.rows[0] ?? {};
    const loyaltyRow = loyalty.rows[0] ?? {};
    const total = (rows: Array<Record<string, unknown>>, key: string): number => rows.reduce((sum, row) => sum + numeric(row[key]), 0);
    return {
      period: { from: parameters.dateFrom, to: parameters.dateTo },
      metrics: [
        { code: 'TOTAL_SALES', value: salesRow['grossSales'] ?? 0, unit: 'CURRENCY' },
        { code: 'NET_SALES', value: salesRow['netSales'] ?? 0, unit: 'CURRENCY' },
        { code: 'TOTAL_ORDERS', value: total(orderRows, 'totalOrders'), unit: 'count' },
        { code: 'COMPLETED_ORDERS', value: total(orderRows, 'completedOrders'), unit: 'count' },
        { code: 'CANCELLED_ORDERS', value: total(orderRows, 'cancelledOrders'), unit: 'count' },
        { code: 'AVERAGE_ORDER_VALUE', value: salesRow['averageOrderValue'] ?? 0, unit: 'CURRENCY' },
        { code: 'TOTAL_DISCOUNTS', value: salesRow['discounts'] ?? 0, unit: 'CURRENCY' },
        { code: 'TOTAL_TAX', value: salesRow['taxes'] ?? 0, unit: 'CURRENCY' },
        { code: 'CAPTURED_PAYMENTS', value: total(paymentRows, 'capturedAmount'), unit: 'CURRENCY' },
        { code: 'REFUNDED_PAYMENTS', value: total(paymentRows, 'refundedAmount'), unit: 'CURRENCY' },
        { code: 'ACTIVE_CUSTOMERS', value: customerRow['activeCustomers'] ?? 0, unit: 'count' },
        { code: 'NEW_CUSTOMERS', value: customerRow['newCustomers'] ?? 0, unit: 'count' },
        { code: 'LOW_STOCK_ITEMS', value: inventoryRows.filter((row) => row['lowStock'] === true).length, unit: 'count' },
        { code: 'OPEN_PURCHASE_ORDERS', value: procurementRow['openPurchaseOrders'] ?? 0, unit: 'count' },
        { code: 'POINTS_EARNED', value: loyaltyRow['pointsEarned'] ?? 0, unit: 'points' },
        { code: 'POINTS_REDEEMED', value: loyaltyRow['pointsRedeemed'] ?? 0, unit: 'points' },
      ],
    };
  }
  return { listDefinitions, createDefinition, updateDefinition, execute, listExecutions, getExecution, listMetrics, getMetric, kpis };
}
