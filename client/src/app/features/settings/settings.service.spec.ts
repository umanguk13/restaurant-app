import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../../core/tokens/api-base-url.token';
import { SettingsService } from './settings.service';

describe('SettingsService', () => {
  const apiBaseUrl = 'https://api.example.test/api/v1';
  let service: SettingsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: apiBaseUrl },
      ],
    });
    service = TestBed.inject(SettingsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads settings for the selected scope from the server', async () => {
    const result = firstValueFrom(service.list({ scopeType: 'OUTLET', scopeId: 'outlet-1' }));
    const request = http.expectOne((candidate) =>
      candidate.url === `${apiBaseUrl}/settings` &&
      candidate.params.get('scopeType') === 'OUTLET' &&
      candidate.params.get('scopeId') === 'outlet-1');
    expect(request.request.method).toBe('GET');
    request.flush({ data: [] });
    expect((await result).data).toEqual([]);
  });

  it('updates and resets an override using authenticated settings routes', async () => {
    const scope = { scopeType: 'RESTAURANT' as const, scopeId: 'restaurant-1' };
    const update = firstValueFrom(service.update(scope, 'features.onlineOrderingEnabled', false));
    const updateRequest = http.expectOne(`${apiBaseUrl}/settings/features.onlineOrderingEnabled`);
    expect(updateRequest.request.method).toBe('PUT');
    expect(updateRequest.request.body).toEqual({ ...scope, value: false });
    updateRequest.flush({ data: [] });
    await update;

    const reset = firstValueFrom(service.reset(scope, 'features.onlineOrderingEnabled'));
    const resetRequest = http.expectOne(`${apiBaseUrl}/settings/features.onlineOrderingEnabled/reset`);
    expect(resetRequest.request.method).toBe('POST');
    expect(resetRequest.request.body).toEqual(scope);
    resetRequest.flush({ data: [] });
    await reset;
  });
});
