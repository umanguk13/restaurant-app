import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, map, of, startWith, switchMap } from 'rxjs';
import { normalizeApiError } from '../../core/api/api-error';
import { AuthService } from '../../core/services/auth.service';
import { TenantContextService } from '../../core/services/tenant-context.service';
import { ReportDefinition, ReportExecutionResult, ReportingApiService, ReportingKpi } from './reporting-api.service';

type RequestState = 'idle' | 'loading' | 'loaded' | 'error' | 'unauthorized';
type ReportSelection = { definition: ReportDefinition; dateFrom: string; dateTo: string; outletId: string | null } | null;

@Component({
  selector: 'app-analytics',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './analytics.component.html',
  styleUrl: './analytics.component.scss',
})
export class AnalyticsComponent {
  private readonly reporting = inject(ReportingApiService);
  private readonly auth = inject(AuthService);
  private readonly tenant = inject(TenantContextService);
  private readonly definitionRefresh = new Subject<void>();
  private readonly kpiRequests = new Subject<{ dateFrom: string; dateTo: string; outletId: string | null } | null>();
  private readonly reportRequests = new Subject<ReportSelection>();

  readonly dateFrom = signal('');
  readonly dateTo = signal('');
  readonly definitions = signal<ReportDefinition[]>([]);
  readonly metrics = signal<ReportingKpi[]>([]);
  readonly reportResult = signal<ReportExecutionResult | null>(null);
  readonly definitionState = signal<RequestState>('idle');
  readonly kpiState = signal<RequestState>('idle');
  readonly reportState = signal<RequestState>('idle');
  readonly definitionError = signal('');
  readonly kpiError = signal('');
  readonly reportError = signal('');
  readonly selectedReportCode = signal('SALES_SUMMARY');
  readonly currentOutletId = signal<string | null>(null);
  readonly restaurantName = computed(() => this.tenant.restaurants().find(
    (restaurant) => restaurant.id === this.tenant.restaurantId(),
  )?.name ?? 'Selected restaurant');
  readonly outletName = computed(() => {
    const outletId = this.currentOutletId();
    return outletId
      ? this.tenant.outlets().find((outlet) => outlet.id === outletId)?.name ?? 'Selected outlet'
      : 'All outlets';
  });
  readonly selectedDefinition = computed(() =>
    this.definitions().find((definition) => definition.code === this.selectedReportCode()) ?? null,
  );
  readonly displayedColumns = computed(() => {
    const result = this.reportResult();
    if (!result) return [];
    if (result.columns.length) return result.columns.map((column) => ({ key: column.key, label: column.label }));
    const row = result.rows[0];
    return row ? Object.keys(row).map((key) => ({ key, label: this.humanize(key) })) : [];
  });
  readonly dateRangeValid = computed(() =>
    /^\d{4}-\d{2}-\d{2}$/.test(this.dateFrom()) &&
    /^\d{4}-\d{2}-\d{2}$/.test(this.dateTo()) &&
    this.dateFrom() <= this.dateTo(),
  );

  setDateFrom(value: string): void {
    this.dateFrom.set(value);
    this.invalidateDateResults();
  }

  setDateTo(value: string): void {
    this.dateTo.set(value);
    this.invalidateDateResults();
  }

  constructor() {
    this.tenant.contextChanged$.pipe(
      startWith(this.tenant.context()),
      takeUntilDestroyed(),
    ).subscribe(() => {
      this.clearScopeData();
      const context = this.tenant.context();
      this.currentOutletId.set(context.outletId);
      this.definitionRefresh.next();
      if (this.dateRangeValid()) this.loadKpis();
    });

    this.auth.sessionChanges$.pipe(takeUntilDestroyed()).subscribe((change) => {
      if (change === 'loggedOut') this.clearScopeData();
    });

    this.definitionRefresh.pipe(
      startWith(undefined),
      switchMap(() => {
        if (!this.tenant.restaurantId()) {
          this.definitionState.set('idle');
          return of({ definitions: [], error: null });
        }
        this.definitionState.set('loading');
        this.definitionError.set('');
        return this.reporting.getDefinitions().pipe(
          map((response) => ({ definitions: response.data, error: null })),
          catchError((error: unknown) => of({ definitions: [], error: normalizeApiError(error) })),
        );
      }),
      takeUntilDestroyed(),
    ).subscribe(({ definitions, error }) => {
      if (error) {
        this.definitions.set([]);
        this.definitionState.set(error.status === 403 ? 'unauthorized' : 'error');
        this.definitionError.set(error.userMessage);
        return;
      }
      this.definitions.set(definitions);
      this.definitionState.set('loaded');
      if (!definitions.some((definition) => definition.code === this.selectedReportCode())) {
        this.selectedReportCode.set(definitions[0]?.code ?? '');
      }
    });

    this.kpiRequests.pipe(
      switchMap((request) => {
        if (!request) return of({ response: null, error: null });
        this.kpiState.set('loading');
        this.kpiError.set('');
        return this.reporting.getKpis(request.dateFrom, request.dateTo, request.outletId).pipe(
          map((response) => ({ response, error: null })),
          catchError((error: unknown) => of({ response: null, error: normalizeApiError(error) })),
        );
      }),
      takeUntilDestroyed(),
    ).subscribe(({ response, error }) => {
      if (error) {
        this.metrics.set([]);
        this.kpiState.set(error.status === 403 ? 'unauthorized' : 'error');
        this.kpiError.set(error.userMessage);
        return;
      }
      if (response) {
        this.metrics.set(response.metrics);
        this.kpiState.set('loaded');
      }
    });

    this.reportRequests.pipe(
      switchMap((request) => {
        if (!request) return of({ response: null, error: null });
        this.reportState.set('loading');
        this.reportError.set('');
        return this.reporting.executeReport(
          request.definition.id,
          request.dateFrom,
          request.dateTo,
          request.outletId,
        ).pipe(
          map((response) => ({ response, error: null })),
          catchError((error: unknown) => of({ response: null, error: normalizeApiError(error) })),
        );
      }),
      takeUntilDestroyed(),
    ).subscribe(({ response, error }) => {
      if (error) {
        this.reportResult.set(null);
        this.reportState.set(error.status === 403 ? 'unauthorized' : 'error');
        this.reportError.set(error.userMessage);
        return;
      }
      if (response) {
        this.reportResult.set(response);
        this.reportState.set('loaded');
      }
    });
  }

  runDateRange(): void {
    if (!this.dateRangeValid()) {
      this.metrics.set([]);
      this.kpiState.set('error');
      this.kpiError.set('Enter a valid inclusive date range using restaurant business dates.');
      this.reportRequests.next(null);
      this.reportResult.set(null);
      this.reportState.set('idle');
      return;
    }
    this.loadKpis();
    this.reportResult.set(null);
    this.reportState.set('idle');
  }

  runSelectedReport(): void {
    const definition = this.selectedDefinition();
    if (!definition || !this.dateRangeValid()) return;
    this.reportRequests.next({
      definition,
      dateFrom: this.dateFrom(),
      dateTo: this.dateTo(),
      outletId: this.currentOutletId(),
    });
  }

  formatMetric(metric: ReportingKpi): string {
    const value = Number(metric.value);
    const currency = this.tenant.restaurants().find(
      (restaurant) => restaurant.id === this.tenant.restaurantId(),
    )?.currency;
    if (metric.unit === 'CURRENCY' && currency) {
      try {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(value);
      } catch {
        return `${currency} ${value.toLocaleString()}`;
      }
    }
    return value.toLocaleString();
  }

  cellValue(row: Record<string, unknown>, key: string): string {
    const value = row[key];
    return value === null || value === undefined || value === '' ? '—' : String(value);
  }

  humanize(value: string): string {
    return value.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ')
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  private loadKpis(): void {
    if (!this.dateRangeValid() || !this.tenant.restaurantId()) return;
    this.kpiRequests.next({
      dateFrom: this.dateFrom(),
      dateTo: this.dateTo(),
      outletId: this.currentOutletId(),
    });
  }

  private invalidateDateResults(): void {
    this.kpiRequests.next(null);
    this.reportRequests.next(null);
    this.metrics.set([]);
    this.reportResult.set(null);
    this.kpiState.set('idle');
    this.reportState.set('idle');
    this.kpiError.set('');
    this.reportError.set('');
  }

  private clearScopeData(): void {
    this.definitions.set([]);
    this.metrics.set([]);
    this.reportResult.set(null);
    this.definitionState.set('idle');
    this.kpiState.set('idle');
    this.reportState.set('idle');
    this.definitionError.set('');
    this.kpiError.set('');
    this.reportError.set('');
    this.reportRequests.next(null);
    this.kpiRequests.next(null);
  }
}
