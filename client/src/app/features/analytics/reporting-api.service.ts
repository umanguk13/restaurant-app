import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../../core/tokens/api-base-url.token';

export interface ReportDefinition {
  id: string;
  code: string;
  name: string;
  description: string | null;
  category: string;
  reportType: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface ReportingKpi {
  code: string;
  value: number;
  unit: string;
}

export interface ReportingKpiResponse {
  period: { from: string; to: string };
  metrics: ReportingKpi[];
}

export interface ReportExecutionResult {
  execution: {
    id: string;
    status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';
    rowCount: number;
  };
  columns: Array<{ key: string; label: string; dataType: string }>;
  rows: Array<Record<string, unknown>>;
  summary: Record<string, unknown>;
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

interface ListResponse<T> {
  data: T[];
}

@Injectable({ providedIn: 'root' })
export class ReportingApiService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);

  getDefinitions(): Observable<ListResponse<ReportDefinition>> {
    return this.http.get<ListResponse<ReportDefinition>>(
      `${this.apiBaseUrl}/reporting/definitions`,
      { params: new HttpParams().set('status', 'ACTIVE').set('pageSize', 100) },
    );
  }

  getKpis(dateFrom: string, dateTo: string, outletId: string | null): Observable<ReportingKpiResponse> {
    let params = new HttpParams().set('dateFrom', dateFrom).set('dateTo', dateTo);
    if (outletId) params = params.set('outletId', outletId);
    return this.http.get<ReportingKpiResponse>(`${this.apiBaseUrl}/reporting/kpis`, { params });
  }

  executeReport(
    definitionId: string,
    dateFrom: string,
    dateTo: string,
    outletId: string | null,
  ): Observable<ReportExecutionResult> {
    return this.http.post<ReportExecutionResult>(
      `${this.apiBaseUrl}/reporting/definitions/${encodeURIComponent(definitionId)}/execute`,
      {
        parameters: {
          dateFrom,
          dateTo,
          ...(outletId ? { outletId } : {}),
        },
      },
    );
  }
}
