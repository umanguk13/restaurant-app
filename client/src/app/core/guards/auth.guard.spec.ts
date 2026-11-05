import { ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { isObservable } from 'rxjs';
import { API_BASE_URL } from '../tokens/api-base-url.token';
import { API_LOGGING_ENABLED } from '../api/api-runtime.tokens';
import { authGuard } from './auth.guard';

describe('authGuard', () => {
  beforeEach(() => {
    sessionStorage.removeItem('restaurant-os-refresh-token');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: API_BASE_URL, useValue: 'https://api.example.test/api/v1' },
        { provide: API_LOGGING_ENABLED, useValue: false },
      ],
    });
  });

  afterEach(() => sessionStorage.removeItem('restaurant-os-refresh-token'));

  it('waits for initialization and redirects anonymous users with their return URL', (done) => {
    const result = TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, { url: '/orders' } as RouterStateSnapshot),
    );
    if (!isObservable(result)) {
      fail('Expected the auth guard to wait for initialization.');
      done();
      return;
    }

    result.subscribe((guardResult) => {
      expect(guardResult).toEqual(jasmine.any(UrlTree));
      if (guardResult instanceof UrlTree) {
        expect(guardResult.toString()).toContain('returnUrl=%2Forders');
      }
      done();
    });
  });
});
