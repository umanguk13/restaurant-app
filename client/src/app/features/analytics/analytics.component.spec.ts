import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { ApiError } from '../../core/api/api-error';
import { AuthService } from '../../core/services/auth.service';
import { TenantContext, TenantContextService } from '../../core/services/tenant-context.service';
import { ReportDefinition, ReportExecutionResult, ReportingApiService, ReportingKpiResponse } from './reporting-api.service';
import { AnalyticsComponent } from './analytics.component';

describe('AnalyticsComponent', () => {
  let fixture: ComponentFixture<AnalyticsComponent>;
  let tenant: {
    contextChanged$: Subject<TenantContext>;
    context: () => TenantContext;
    restaurantId: () => string;
    restaurants: () => Array<{ id: string; name: string; currency: string }>;
    outlets: () => Array<{ id: string; restaurantId: string; name: string }>;
    setContext: (next: TenantContext) => void;
  };
  let reporting: jasmine.SpyObj<ReportingApiService>;
  let sessionChanges: Subject<'authenticated' | 'loggedOut'>;
  const definition: ReportDefinition = {
    id: 'definition-1',
    code: 'SALES_SUMMARY',
    name: 'Sales Summary',
    description: 'Completed-order sales totals.',
    category: 'SALES',
    reportType: 'SUMMARY',
    status: 'ACTIVE',
  };

  beforeEach(() => {
    let context: TenantContext = {
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: null,
    };
    tenant = {
      contextChanged$: new Subject<TenantContext>(),
      context: () => context,
      restaurantId: () => context.restaurantId!,
      restaurants: () => [{ id: 'restaurant-1', name: 'Test Restaurant', currency: 'INR' }],
      outlets: () => [{ id: 'outlet-1', restaurantId: 'restaurant-1', name: 'Test Outlet' }],
      setContext: (next: TenantContext) => { context = next; },
    };
    sessionChanges = new Subject<'authenticated' | 'loggedOut'>();
    reporting = jasmine.createSpyObj<ReportingApiService>(
      'ReportingApiService',
      ['getDefinitions', 'getKpis', 'executeReport'],
    );
    reporting.getDefinitions.and.returnValue(of({ data: [definition] }));
    reporting.getKpis.and.returnValue(of({
      period: { from: '2026-02-01', to: '2026-02-02' },
      metrics: [{ code: 'TOTAL_ORDERS', value: 2, unit: 'count' }],
    } satisfies ReportingKpiResponse));
    reporting.executeReport.and.returnValue(of({
      execution: { id: 'execution-1', status: 'COMPLETED', rowCount: 1 },
      columns: [{ key: 'orderCount', label: 'Order Count', dataType: 'INTEGER' }],
      rows: [{ orderCount: 2 }],
      summary: {},
      pagination: { page: 1, pageSize: 50, total: 1, totalPages: 1 },
    } satisfies ReportExecutionResult));

    TestBed.configureTestingModule({
      imports: [AnalyticsComponent],
      providers: [
        { provide: ReportingApiService, useValue: reporting },
        { provide: TenantContextService, useValue: tenant },
        { provide: AuthService, useValue: { sessionChanges$: sessionChanges } },
      ],
    });
    fixture = TestBed.createComponent(AnalyticsComponent);
    fixture.detectChanges();

  });

  it('loads authoritative metrics and report details for the selected date range', () => {
    fixture.componentInstance.setDateFrom('2026-02-01');
    fixture.componentInstance.setDateTo('2026-02-02');
    fixture.componentInstance.runDateRange();
    expect(reporting.getKpis).toHaveBeenCalledWith('2026-02-01', '2026-02-02', null);
    expect(fixture.componentInstance.metrics()[0].value).toBe(2);

    fixture.componentInstance.runSelectedReport();
    expect(reporting.executeReport).toHaveBeenCalledWith(
      'definition-1',
      '2026-02-01',
      '2026-02-02',
      null,
    );
    expect(fixture.componentInstance.reportResult()?.rows[0]['orderCount']).toBe(2);
  });

  it('clears scoped data and reloads after an outlet switch', () => {
    fixture.componentInstance.setDateFrom('2026-02-01');
    fixture.componentInstance.setDateTo('2026-02-02');
    fixture.componentInstance.runDateRange();

    const context = {
      organizationId: 'organization-1',
      workspaceId: 'workspace-1',
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
    };
    tenant.setContext(context);
    tenant.contextChanged$.next(context);

    expect(fixture.componentInstance.currentOutletId()).toBe('outlet-1');
    expect(fixture.componentInstance.reportResult()).toBeNull();
    expect(reporting.getKpis).toHaveBeenCalledWith('2026-02-01', '2026-02-02', 'outlet-1');
  });

  it('shows explicit unauthorized state rather than a success-shaped empty report', () => {
    reporting.getKpis.and.returnValue(
      throwError(() => new ApiError(403, 'FORBIDDEN', 'Reporting access denied.')),
    );
    fixture.componentInstance.setDateFrom('2026-02-01');
    fixture.componentInstance.setDateTo('2026-02-02');
    fixture.componentInstance.runDateRange();
    fixture.detectChanges();

    expect(fixture.componentInstance.kpiState()).toBe('unauthorized');
    expect(fixture.nativeElement.textContent).toContain("You don't have permission");
  });
});
