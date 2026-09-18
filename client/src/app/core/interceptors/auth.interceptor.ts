import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const token = authService.getToken();
  const activeCompany = authService.activeCompany();

  // Login must be sent without bearer auth to avoid stale token conflicts.
  if (req.url.includes('/auth/login')) {
    return next(req);
  }

  const handleAuthError = (error: unknown) => {
    if (error instanceof HttpErrorResponse && error.status === 401) {
      authService.logout();
      void router.navigateByUrl('/login');
    }

    return throwError(() => error);
  };

  if (!token) {
    return next(req).pipe(catchError(handleAuthError));
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };

  if (activeCompany?.company_id && !req.headers.has('X-Company-Id')) {
    headers['X-Company-Id'] = String(activeCompany.company_id);
  }

  if (req.url.startsWith('http://') || req.url.startsWith('https://')) {
    return next(
      req.clone({
        setHeaders: headers,
      })
    ).pipe(catchError(handleAuthError));
  }

  return next(
    req.clone({
      setHeaders: headers,
    })
  ).pipe(catchError(handleAuthError));
};
