import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, shareReplay, tap } from 'rxjs';
import { normalizeApiError } from '../api/api-error';
import { ApiEnvelope } from '../auth/auth.models';
import { Outlet, Organization, Restaurant, Workspace } from '../api/api.types';
import { TenantContextService, TenantContextOptions } from './tenant-context.service';
import { API_BASE_URL } from '../tokens/api-base-url.token';

interface ContextOptionsResponse extends TenantContextOptions {}
interface RestaurantContextOption {
  id: string;
  createdAt: string;
  updatedAt: string;
  workspaceId: string;
  name: string;
  code: string;
  currency: string;
  timezone: string;
  legalName?: string | null;
}

class NoAuthorizedTenantContextError extends Error {}

@Injectable({ providedIn: 'root' })
export class TenantContextOptionsService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);
  private readonly context = inject(TenantContextService);
  private readonly authorizationDeniedSignal = signal(false);
  private loadRequest: Observable<boolean> | null = null;
  readonly authorizationDenied = this.authorizationDeniedSignal.asReadonly();

  loadAvailable(autoSelectSingleOptions = false): Observable<boolean> {
    if (this.loadRequest) return this.loadRequest;
    const organizationId = this.context.organizationId();
    if (!organizationId) return of(false);

    this.authorizationDeniedSignal.set(false);
    this.context.setOptionsLoading(true);
    this.context.setOptionsError(null);
    this.loadRequest = this.http.get<ApiEnvelope<ContextOptionsResponse>>(
      `${this.apiBaseUrl}/auth/context-options`,
    ).pipe(
      map((response) => validateOptions(response?.data, organizationId)),
      tap((options) => this.context.setContextOptions(options)),
      tap(() => {
        if (autoSelectSingleOptions) this.selectSingleOptions();
      }),
      map(() => true),
      catchError((error: unknown) => {
        const normalized = normalizeApiError(error);
        const authorizationDenied = normalized.status === 403 || error instanceof NoAuthorizedTenantContextError;
        this.authorizationDeniedSignal.set(authorizationDenied);
        const message = authorizationDenied
          ? "You don't have permission to perform this action."
          : normalized.userMessage;
        this.context.clearContextOptions(message);
        return of(false);
      }),
      finalize(() => {
        this.context.setOptionsLoading(false);
        this.loadRequest = null;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.loadRequest;
  }

  private selectSingleOptions(): void {
    if (!this.context.workspaceId() && this.context.workspaces().length === 1) {
      this.context.selectWorkspace(this.context.workspaces()[0].id);
    }
    if (this.context.workspaceId() && !this.context.restaurantId() &&
        this.context.restaurants().length === 1) {
      this.context.selectRestaurant(this.context.restaurants()[0].id);
    }
    if (this.context.restaurantId() && !this.context.outletId() &&
        this.context.outlets().length === 1) {
      this.context.selectOutlet(this.context.outlets()[0].id);
    }
  }
}

function validateOptions(value: unknown, organizationId: string): TenantContextOptions {
  if (!isRecord(value) ||
      !Array.isArray(value['organizations']) ||
      !Array.isArray(value['workspaces']) ||
      !Array.isArray(value['restaurants']) ||
      !Array.isArray(value['outlets']) ||
      !(value['restaurantBoundRestaurantId'] === null ||
        typeof value['restaurantBoundRestaurantId'] === 'string')) {
    throw new Error('The context service returned an invalid option response.');
  }
  const organizations = value['organizations'];
  const workspaces = value['workspaces'];
  const restaurants = value['restaurants'];
  const outlets = value['outlets'];
  if (organizations.length === 0 && workspaces.length === 0 &&
      restaurants.length === 0 && outlets.length === 0) {
    throw new NoAuthorizedTenantContextError();
  }
  if (organizations.length !== 1 ||
      !organizations.every(isOrganization) ||
      organizations[0]?.id !== organizationId ||
      !workspaces.every(isWorkspace) ||
      !restaurants.every(isRestaurantOption) ||
      !outlets.every(isOutlet)) {
    throw new Error('The context service returned an invalid tenant hierarchy.');
  }
  return {
    organizations,
    workspaces,
    restaurants: restaurants.map(toRestaurant),
    outlets,
    restaurantBoundRestaurantId: value['restaurantBoundRestaurantId'],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isActiveEntity(value: unknown): value is Record<string, unknown> {
  return isRecord(value) &&
    typeof value['id'] === 'string' &&
    typeof value['name'] === 'string' &&
    typeof value['createdAt'] === 'string' &&
    typeof value['updatedAt'] === 'string' &&
    value['status'] === 'ACTIVE';
}

function isOrganization(value: unknown): value is Organization {
  return isActiveEntity(value) && typeof value['code'] === 'string';
}

function isWorkspace(value: unknown): value is Workspace {
  return isActiveEntity(value) &&
    typeof value['code'] === 'string' &&
    typeof value['organizationId'] === 'string';
}

function isRestaurantOption(value: unknown): value is RestaurantContextOption {
  return isActiveEntity(value) &&
    typeof value['code'] === 'string' &&
    typeof value['workspaceId'] === 'string' &&
    typeof value['timezone'] === 'string' &&
    typeof value['currency'] === 'string';
}

function isOutlet(value: unknown): value is Outlet {
  return isActiveEntity(value) &&
    typeof value['code'] === 'string' &&
    typeof value['restaurantId'] === 'string' &&
    typeof value['timezone'] === 'string' &&
    typeof value['currency'] === 'string';
}

function toRestaurant(value: RestaurantContextOption): Restaurant {
  return {
    id: value.id,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    workspaceId: value.workspaceId,
    name: value.name,
    code: value.code,
    status: 'ACTIVE',
    currency: value.currency,
    timeZone: value.timezone,
    ...(typeof value.legalName === 'string' ? { legalName: value.legalName } : {}),
  };
}
