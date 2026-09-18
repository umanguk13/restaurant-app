import { Injectable, signal, computed } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Inject } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { ApiResponse, AppUser, LoginPayload } from '../models/api.models';
import { API_BASE_URL } from '../tokens/api-base-url.token';

type ActiveCompanyContext = {
  company_id: number;
  company_name: string;
};

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly tokenKey = 'infra_erp_token';
  private readonly userKey = 'infra_erp_user';
  private readonly activeCompanyKey = 'infra_erp_active_company';

  private readonly userSignal = signal<AppUser | null>(this.readUser());
  private readonly tokenSignal = signal<string | null>(this.readToken());
  private readonly activeCompanySignal = signal<ActiveCompanyContext | null>(this.readActiveCompany());
  private expiryTimer: ReturnType<typeof setTimeout> | undefined;
  public readonly user = computed(() => this.userSignal());
  public readonly activeCompany = computed(() => this.activeCompanySignal());
  public readonly isAuthenticated = computed(() => {
    const token = this.tokenSignal();
    return !!this.userSignal() && !!token && !this.isTokenExpired(token);
  });

  constructor(
    private readonly http: HttpClient,
    @Inject(API_BASE_URL) private readonly apiBaseUrl: string,
    private readonly router: Router,
  ) {
    this.scheduleTokenExpiry(this.tokenSignal());
  }

  login(payload: LoginPayload): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(`${this.apiBaseUrl}/auth/login`, payload).pipe(
      tap((res) => {
        const token =
          (res as ApiResponse<unknown> & { access_token?: string }).token ||
          (res as ApiResponse<unknown> & { access_token?: string }).access_token ||
          (res.data as { token?: string; access_token?: string } | undefined)?.token ||
          (res.data as { token?: string; access_token?: string } | undefined)?.access_token ||
          null;

        const user =
          (res.user as AppUser | undefined) ||
          (res.data as { user?: AppUser } | undefined)?.user ||
          null;

        if (token && user) {
          // Reset any previous portal scope so a fresh login starts in global mode.
          localStorage.removeItem(this.activeCompanyKey);
          localStorage.setItem(this.tokenKey, token);
          localStorage.setItem(this.userKey, JSON.stringify(user));
          this.tokenSignal.set(token);
          this.userSignal.set(user);
          this.activeCompanySignal.set(null);
          this.scheduleTokenExpiry(token);
        }
      })
    );
  }

  logout(): void {
    if (this.expiryTimer) {
      clearTimeout(this.expiryTimer);
      this.expiryTimer = undefined;
    }
    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.userKey);
    localStorage.removeItem(this.activeCompanyKey);
    this.tokenSignal.set(null);
    this.userSignal.set(null);
    this.activeCompanySignal.set(null);
  }

  private scheduleTokenExpiry(token: string | null): void {
    if (this.expiryTimer) {
      clearTimeout(this.expiryTimer);
      this.expiryTimer = undefined;
    }

    const expiresAt = token ? this.getTokenExpiry(token) : null;
    if (!expiresAt) {
      return;
    }

    const delay = expiresAt - Date.now();
    if (delay <= 0) {
      this.logoutAndRedirect();
      return;
    }

    this.expiryTimer = setTimeout(() => this.logoutAndRedirect(), delay);
  }

  private logoutAndRedirect(): void {
    this.logout();
    if (this.router.url !== '/login') {
      void this.router.navigateByUrl('/login');
    }
  }

  private isTokenExpired(token: string): boolean {
    const expiresAt = this.getTokenExpiry(token);
    return expiresAt !== null && expiresAt <= Date.now();
  }

  private getTokenExpiry(token: string): number | null {
    try {
      const encodedPayload = token.split('.')[1]
        ?.replace(/-/g, '+')
        .replace(/_/g, '/');
      if (!encodedPayload) {
        return null;
      }

      const paddedPayload = encodedPayload.padEnd(encodedPayload.length + ((4 - encodedPayload.length % 4) % 4), '=');
      const payload = JSON.parse(atob(paddedPayload)) as { exp?: number };
      return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
    } catch {
      return null;
    }
  }

  setActiveCompany(company: ActiveCompanyContext | null): void {
    if (company) {
      localStorage.setItem(this.activeCompanyKey, JSON.stringify(company));
    } else {
      localStorage.removeItem(this.activeCompanyKey);
    }

    this.activeCompanySignal.set(company);
  }

  getToken(): string | null {
    return this.tokenSignal();
  }

  updateUser(user: AppUser): void {
    localStorage.setItem(this.userKey, JSON.stringify(user));
    this.userSignal.set(user);
  }

  private readUser(): AppUser | null {
    try {
      const value = localStorage.getItem(this.userKey);
      return value ? (JSON.parse(value) as AppUser) : null;
    } catch {
      return null;
    }
  }

  private readToken(): string | null {
    return localStorage.getItem(this.tokenKey);
  }

  private readActiveCompany(): ActiveCompanyContext | null {
    try {
      const value = localStorage.getItem(this.activeCompanyKey);
      return value ? (JSON.parse(value) as ActiveCompanyContext) : null;
    } catch {
      return null;
    }
  }
}
