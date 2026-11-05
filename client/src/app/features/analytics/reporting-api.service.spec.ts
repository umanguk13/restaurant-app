import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '../../core/tokens/api-base-url.token';
import { ReportingApiService } from './reporting-api.service';

describe('ReportingApiService', () => {
  let service: ReportingApiService;
  let http: HttpTestingController;
  const baseUrl = 'https://api.example.test/api/v1';

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: baseUrl },
      ],
    });
    service = TestBed.inject(ReportingApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('requests active controlled definitions with bounded pagination', () => {
    service.getDefinitions().subscribe();
    const request = http.expectOne(`${baseUrl}/reporting/definitions?status=ACTIVE&pageSize=100`);
    expect(request.request.method).toBe('GET');
    request.flush({ data: [], pagination: { page: 1, pageSize: 100, total: 0, totalPages: 1 } });
  });

  it('sends restaurant business dates and an optional selected outlet to KPIs', () => {
    service.getKpis('2026-02-01', '2026-02-07', 'outlet-1').subscribe();
    const request = http.expectOne(
      `${baseUrl}/reporting/kpis?dateFrom=2026-02-01&dateTo=2026-02-07&outletId=outlet-1`,
    );
    expect(request.request.method).toBe('GET');
    request.flush({ period: { from: '2026-02-01', to: '2026-02-07' }, metrics: [] });
  });

  it('executes a controlled definition with only contracted parameters', () => {
    service.executeReport('definition/1', '2026-02-01', '2026-02-07', null).subscribe();
    const request = http.expectOne(`${baseUrl}/reporting/definitions/definition%2F1/execute`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      parameters: { dateFrom: '2026-02-01', dateTo: '2026-02-07' },
    });
    request.flush({
      execution: { id: 'execution-1', status: 'COMPLETED', rowCount: 0 },
      columns: [],
      rows: [],
      summary: {},
      pagination: { page: 1, pageSize: 50, total: 0, totalPages: 1 },
    });
  });
});
