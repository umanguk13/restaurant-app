import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../../core/tokens/api-base-url.token';
import { AggregatorApiService } from './aggregator-api.service';

describe('AggregatorApiService', () => {
  const apiBaseUrl = 'https://api.example.test/api/v1';
  let service: AggregatorApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: apiBaseUrl },
      ],
    });
    service = TestBed.inject(AggregatorApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses bounded pagination for mappings and sanitized external events', async () => {
    const mappings = firstValueFrom(service.listMappings(2, 25));
    const mappingRequest = http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/integration/aggregators` &&
      candidate.params.get('page') === '2' &&
      candidate.params.get('pageSize') === '25');
    mappingRequest.flush({ data: [], pagination: { page: 2, pageSize: 25, total: 30, totalPages: 2 } });
    expect((await mappings).pagination.totalPages).toBe(2);

    const events = firstValueFrom(service.listEvents(1, 25));
    const eventRequest = http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/integration/aggregators/events` &&
      candidate.params.get('page') === '1' &&
      candidate.params.get('pageSize') === '25');
    eventRequest.flush({
      data: [{
        id: 'event-1',
        provider: 'ZOMATO',
        externalEventId: 'external-1',
        eventType: 'ORDER_CREATED',
        outletId: 'outlet-1',
        externalAccountReference: 'account-1',
        status: 'RETRYABLE_FAILURE',
        orderId: null,
        attemptCount: 1,
        maxAttempts: 5,
        lastErrorClass: 'TRANSIENT',
        lastErrorCode: 'TEMPORARY',
        receivedAt: '2026-10-16T10:00:00Z',
        updatedAt: '2026-10-16T10:01:00Z',
        lastAttemptAt: null,
        nextAttemptAt: null,
        completedAt: null,
      }],
      pagination: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
    });
    expect((await events).data[0].externalEventId).toBe('external-1');
  });

  it('creates a disabled mapping without sending secrets and uses only supported retry operations', async () => {
    const created = firstValueFrom(service.createMapping({
      provider: 'ZOMATO',
      externalAccountReference: 'account-1',
      outletId: 'outlet-1',
      connectionMode: 'SANDBOX',
    }));
    const createRequest = http.expectOne(`${apiBaseUrl}/integration/aggregators`);
    expect(createRequest.request.method).toBe('POST');
    expect(createRequest.request.body).toEqual({
      provider: 'ZOMATO',
      externalAccountReference: 'account-1',
      outletId: 'outlet-1',
      connectionMode: 'SANDBOX',
    });
    expect(createRequest.request.body).not.toEqual(jasmine.objectContaining({ credentialReference: jasmine.anything() }));
    createRequest.flush({ data: { id: 'mapping-1', enabled: false } });
    expect((await created).data.enabled).toBe(false);

    const retried = firstValueFrom(service.retryEvent('event-1'));
    const retryRequest = http.expectOne(`${apiBaseUrl}/integration/aggregators/events/event-1/retry`);
    expect(retryRequest.request.method).toBe('POST');
    retryRequest.flush({ data: { status: 'SUCCEEDED', orderId: 'order-1' } });
    expect((await retried).data.orderId).toBe('order-1');
  });
});
