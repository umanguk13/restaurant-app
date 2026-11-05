import { createReportingService } from '../../src/modules/reporting/application/service';
import { ReportDefinitionModel, ReportExecutionModel } from '../../src/modules/reporting/infrastructure/models';
import { OutletSettingsModel, RestaurantSettingsModel } from '../../src/modules/restaurant-admin/infrastructure/models';
import { OutletModel, RestaurantModel } from '../../src/modules/tenancy/infrastructure/models';

jest.mock('../../src/modules/reporting/infrastructure/models', () => ({
  AnalyticsMetricModel: {},
  ReportDefinitionModel: { findOne: jest.fn() },
  ReportExecutionModel: { create: jest.fn() },
}));
jest.mock('../../src/modules/restaurant-admin/infrastructure/models', () => ({
  OutletSettingsModel: { findOne: jest.fn() },
  RestaurantSettingsModel: { findOne: jest.fn() },
}));
jest.mock('../../src/modules/tenancy/infrastructure/models', () => ({
  OutletModel: { findOne: jest.fn() },
  RestaurantModel: { findOne: jest.fn() },
}));

describe('reporting failure injection', () => {
  const environment = {
    nodeEnv: process.env.NODE_ENV,
    runtime: process.env.REPORTING_RUNTIME,
    forceFailure: process.env.REPORTING_FORCE_EXECUTION_FAILURE,
  };
  const actor = {
    organizationId: '80000000-0000-4000-8000-000000000001',
    workspaceId: '80000000-0000-4000-8000-000000000002',
    restaurantId: '80000000-0000-4000-8000-000000000003',
    authenticatedUserId: '80000000-0000-4000-8000-000000000005',
  };
  const parameters = { dateFrom: '2026-01-01', dateTo: '2026-01-01' };
  let execution: Record<string, any>;
  let query: jest.Mock;
  let recordAudit: jest.Mock;
  let service: ReturnType<typeof createReportingService>;

  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    process.env.REPORTING_RUNTIME = '1';
    process.env.REPORTING_FORCE_EXECUTION_FAILURE = '1';
    (RestaurantSettingsModel.findOne as jest.Mock).mockResolvedValue({ timezone: 'UTC' });
    (OutletSettingsModel.findOne as jest.Mock).mockResolvedValue(null);
    (OutletModel.findOne as jest.Mock).mockResolvedValue({ timezone: 'UTC' });
    (RestaurantModel.findOne as jest.Mock).mockResolvedValue({ timezone: 'UTC' });
    execution = {};
    const update = jest.fn(async (values: Record<string, unknown>) => Object.assign(execution, values));
    (ReportDefinitionModel.findOne as jest.Mock).mockResolvedValue({ id: '90000000-0000-4000-8000-000000000001', code: 'SALES_SUMMARY', status: 'ACTIVE' });
    (ReportExecutionModel.create as jest.Mock).mockImplementation(async (values: Record<string, unknown>) => {
      execution = { ...values, update };
      return execution;
    });
    query = jest.fn().mockResolvedValue([{ gross_sales: '10', discounts: '0', taxes: '0', net_sales: '10', order_count: 1, average_order_value: '10' }]);
    recordAudit = jest.fn().mockResolvedValue(undefined);
    service = createReportingService({ sequelize: { query } as never, audit: { record: recordAudit } as never });
  });

  afterEach(() => {
    if (environment.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = environment.nodeEnv;
    if (environment.runtime === undefined) delete process.env.REPORTING_RUNTIME;
    else process.env.REPORTING_RUNTIME = environment.runtime;
    if (environment.forceFailure === undefined) delete process.env.REPORTING_FORCE_EXECUTION_FAILURE;
    else process.env.REPORTING_FORCE_EXECUTION_FAILURE = environment.forceFailure;
    jest.clearAllMocks();
  });

  it('retains a normalized failed execution without result metadata and recovers on the next run', async () => {
    await expect(service.execute('90000000-0000-4000-8000-000000000001', parameters, actor)).rejects.toMatchObject({ code: 'DATABASE_ERROR', status: 503 });
    expect(execution.status).toBe('FAILED');
    expect(execution.startedAt).toEqual(expect.any(Date));
    expect(execution.completedAt).toEqual(expect.any(Date));
    expect(execution.errorCode).toBe('DATABASE_ERROR');
    expect(execution.rowCount).toBe(0);
    expect(execution.executionMetadata).toBeNull();
    expect(execution.update.mock.calls.map(([values]: [Record<string, unknown>]) => values.status)).toEqual(['RUNNING', 'FAILED']);
    expect(query).not.toHaveBeenCalled();
    expect(recordAudit).not.toHaveBeenCalled();

    delete process.env.REPORTING_FORCE_EXECUTION_FAILURE;
    const recovered = await service.execute('90000000-0000-4000-8000-000000000001', parameters, actor);
    expect(recovered.execution.status).toBe('COMPLETED');
    expect(recovered.execution.rowCount).toBe(1);
    expect(recovered.execution.executionMetadata).toEqual({ columns: expect.any(Array), summary: { dateFrom: '2026-01-01', dateTo: '2026-01-01' } });
    expect(query).toHaveBeenCalledTimes(1);
    expect(recordAudit).toHaveBeenCalledTimes(1);
  });

  it('returns Procurement quantities and values from filtered purchase-order items', async () => {
    delete process.env.REPORTING_FORCE_EXECUTION_FAILURE;
    (ReportDefinitionModel.findOne as jest.Mock).mockResolvedValue({ id: '90000000-0000-4000-8000-000000000001', code: 'PROCUREMENT_SUMMARY', status: 'ACTIVE' });
    query.mockResolvedValue([{ purchase_order_count: 1, open_purchase_orders: 1, received_orders: 0, ordered_value: '200', ordered_quantity: '30', ordered_item_value: '200', received_quantity: '26', received_value: '160', outstanding_quantity: '4', outstanding_value: '40' }]);
    const result = await service.execute('90000000-0000-4000-8000-000000000001', { ...parameters, outletId: '80000000-0000-4000-8000-000000000004', supplierId: '80000000-0000-4000-8000-000000000016' }, actor);

    expect(result.rows[0]).toEqual({ purchaseOrderCount: 1, openPurchaseOrders: 1, receivedOrders: 0, orderedValue: 200, orderedQuantity: 30, orderedItemValue: 200, receivedQuantity: 26, receivedValue: 160, outstandingQuantity: 4, outstandingValue: 40 });
    expect(query.mock.calls[0][0]).toContain('FROM purchase_order_items items');
    expect(query.mock.calls[0][0]).toContain('outlet_id = :outletId');
    expect(query.mock.calls[0][0]).toContain('supplier_id = :supplierId');
    expect(query.mock.calls[0][1].replacements).toMatchObject({ outletId: '80000000-0000-4000-8000-000000000004', supplierId: '80000000-0000-4000-8000-000000000016' });
  });

  it('uses the configured outlet timezone for date boundaries', async () => {
    delete process.env.REPORTING_FORCE_EXECUTION_FAILURE;
    (OutletSettingsModel.findOne as jest.Mock).mockResolvedValue({ timezone: 'Asia/Kolkata' });
    query.mockResolvedValue([{ gross_sales: '10', discounts: '0', taxes: '0', net_sales: '10', order_count: 1, average_order_value: '10' }]);
    await service.execute('90000000-0000-4000-8000-000000000001', { ...parameters, outletId: '80000000-0000-4000-8000-000000000004' }, actor);

    expect(OutletModel.findOne).toHaveBeenCalledWith({ where: { id: '80000000-0000-4000-8000-000000000004', restaurantId: actor.restaurantId } });
    expect(OutletSettingsModel.findOne).toHaveBeenCalledWith({ where: { outletId: '80000000-0000-4000-8000-000000000004', status: 'ACTIVE' } });
    expect(query.mock.calls[0][0]).toContain('CAST(:dateFrom AS DATE)::timestamp AT TIME ZONE :businessTimezone');
    expect(query.mock.calls[0][0]).toContain('(CAST(:dateTo AS DATE) + 1)::timestamp AT TIME ZONE :businessTimezone');
    expect(query.mock.calls[0][1].replacements).toMatchObject({ dateFrom: '2026-01-01', dateTo: '2026-01-01', businessTimezone: 'Asia/Kolkata' });
  });

  it('uses the restaurant timezone and falls back to UTC when configuration is absent', async () => {
    delete process.env.REPORTING_FORCE_EXECUTION_FAILURE;
    (RestaurantSettingsModel.findOne as jest.Mock).mockResolvedValue(null);
    (RestaurantModel.findOne as jest.Mock).mockResolvedValue({ timezone: 'Asia/Kolkata' });
    query.mockResolvedValue([{ gross_sales: '10', discounts: '0', taxes: '0', net_sales: '10', order_count: 1, average_order_value: '10' }]);
    await service.execute('90000000-0000-4000-8000-000000000001', parameters, actor);
    expect(query.mock.calls[0][1].replacements.businessTimezone).toBe('Asia/Kolkata');

    query.mockClear();
    (RestaurantModel.findOne as jest.Mock).mockResolvedValue(null);
    await service.execute('90000000-0000-4000-8000-000000000001', parameters, actor);
    expect(query.mock.calls[0][1].replacements.businessTimezone).toBe('UTC');
  });
});
