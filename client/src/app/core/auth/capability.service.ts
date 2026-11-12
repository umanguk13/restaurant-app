import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, shareReplay, tap } from 'rxjs';
import { normalizeApiError } from '../api/api-error';
import { ApiEnvelope, Capability } from './auth.models';
import { TenantContextService } from '../services/tenant-context.service';
import { API_BASE_URL } from '../tokens/api-base-url.token';

const CAPABILITY_CACHE_TTL_MS = 30_000;

interface ScopeCapabilities {
  capabilities: readonly Capability[];
  loadedAt: number;
  error: boolean;
  authorizationDenied: boolean;
}

@Injectable({ providedIn: 'root' })
export class CapabilityService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);
  private readonly tenant = inject(TenantContextService);
  private readonly capabilitiesSignal = signal<readonly Capability[]>([]);
  private readonly loadingSignal = signal(false);
  private readonly errorSignal = signal(false);
  private readonly authorizationDeniedSignal = signal(false);
  private readonly scopeCapabilitiesSignal = signal<ReadonlyMap<string, ScopeCapabilities>>(new Map());
  private readonly scopeCache = new Map<string, ScopeCapabilities>();
  private readonly loadingRequests = new Map<string, Observable<boolean>>();
  private readonly scopeGenerations = new Map<string, number>();
  private readonly scheduledRefreshes = new Set<string>();
  private contextGeneration = 0;
  readonly capabilities = this.capabilitiesSignal.asReadonly();
  readonly loading = this.loadingSignal.asReadonly();
  readonly hasError = this.errorSignal.asReadonly();
  readonly authorizationDenied = this.authorizationDeniedSignal.asReadonly();

  constructor() {
    this.tenant.contextChanged$.subscribe(() => this.clear());
  }

  loadForCurrentContext(): Observable<boolean> {
    const context = this.tenant.context();
    const target: { scopeType: Capability['scope']; scopeId: string } | null = context.outletId
      ? { scopeType: 'OUTLET', scopeId: context.outletId }
      : context.restaurantId
        ? { scopeType: 'RESTAURANT', scopeId: context.restaurantId }
        : context.workspaceId
          ? { scopeType: 'WORKSPACE', scopeId: context.workspaceId }
          : context.organizationId
            ? { scopeType: 'ORGANIZATION', scopeId: context.organizationId }
            : null;
    if (!target) return of(false);

    return this.loadForScope(target.scopeType, target.scopeId);
  }

  loadForScope(scopeType: Capability['scope'], scopeId: string): Observable<boolean> {
    if (!this.contextContainsScope(scopeType, scopeId)) return of(false);
    const target = { scopeType, scopeId };
    const key = scopeKey(target.scopeType, target.scopeId);
    const cached = this.scopeCache.get(key);
    if (cached && Date.now() - cached.loadedAt < CAPABILITY_CACHE_TTL_MS) return of(!cached.error);
    const inFlight = this.loadingRequests.get(key);
    if (inFlight) return inFlight;

    const contextGeneration = this.contextGeneration;
    const scopeGeneration = (this.scopeGenerations.get(key) ?? 0) + 1;
    this.scopeGenerations.set(key, scopeGeneration);
    const params = new HttpParams()
      .set('scopeType', target.scopeType)
      .set('scopeId', target.scopeId);
    this.syncCurrentScopeState();
    const request = this.http.get<ApiEnvelope<{
      scopeType: string;
      scopeId: string;
      capabilities: Capability[];
    }>>(
      `${this.apiBaseUrl}/auth/capabilities`,
      { params },
    ).pipe(
      map((response) => {
        const payload = response?.data;
        if (payload?.scopeType !== target.scopeType || payload.scopeId !== target.scopeId) {
          throw new Error('The authorization service returned capabilities for a different scope.');
        }
        const capabilities: unknown = payload.capabilities;
        if (!Array.isArray(capabilities) || !capabilities.every(isCapability)) {
          throw new Error('The authorization service returned an invalid capability response.');
        }
        return capabilities;
      }),
      tap((capabilities) => {
        if (this.isCurrentRequest(key, scopeType, scopeId, contextGeneration, scopeGeneration)) {
          this.setScopeCapabilities(key, {
            capabilities,
            loadedAt: Date.now(),
            error: false,
            authorizationDenied: false,
          });
        }
      }),
      map(() => this.isCurrentRequest(key, scopeType, scopeId, contextGeneration, scopeGeneration)),
      catchError((error: unknown) => {
        if (this.isCurrentRequest(key, scopeType, scopeId, contextGeneration, scopeGeneration)) {
          this.setScopeCapabilities(key, {
            capabilities: [],
            loadedAt: Date.now(),
            error: true,
            authorizationDenied: normalizeApiError(error).status === 403,
          });
        }
        return of(false);
      }),
      finalize(() => {
        if (this.loadingRequests.get(key) === request) {
          this.loadingRequests.delete(key);
          this.syncCurrentScopeState();
        }
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.loadingRequests.set(key, request);
    this.syncCurrentScopeState();
    return request;
  }

  loadCapabilities(): Observable<boolean> {
    return this.loadForCurrentContext();
  }

  clear(): void {
    this.contextGeneration += 1;
    this.scopeCache.clear();
    this.scopeGenerations.clear();
    this.loadingRequests.clear();
    this.scheduledRefreshes.clear();
    this.scopeCapabilitiesSignal.set(new Map());
    this.capabilitiesSignal.set([]);
    this.loadingSignal.set(false);
    this.errorSignal.set(false);
    this.authorizationDeniedSignal.set(false);
  }

  refresh(): Observable<boolean> {
    this.clear();
    return this.loadForCurrentContext();
  }

  refreshForScope(scopeType: Capability['scope'], scopeId: string): Observable<boolean> {
    if (!this.contextContainsScope(scopeType, scopeId)) return of(false);
    const key = scopeKey(scopeType, scopeId);
    this.scopeCache.delete(key);
    this.scopeCapabilitiesSignal.set(new Map(this.scopeCache));
    this.scopeGenerations.set(key, (this.scopeGenerations.get(key) ?? 0) + 1);
    this.loadingRequests.delete(key);
    this.syncCurrentScopeState();
    return this.loadForScope(scopeType, scopeId);
  }

  refreshCapabilities(): Observable<boolean> {
    return this.refresh();
  }

  hasCapability(required: Capability): boolean {
    return this.can(required);
  }

  hasAnyCapability(required: readonly Capability[]): boolean {
    return required.length > 0 && required.some((capability) => this.can(capability));
  }

  hasAllCapabilities(required: readonly Capability[]): boolean {
    return required.length > 0 && required.every((capability) => this.can(capability));
  }

  can(required: Capability): boolean {
    const scope = this.currentScope();
    return scope ? this.hasCapabilityInScope(required, scope.scopeType, scope.scopeId) : false;
  }

  canForScope(required: Capability, scopeId: string): boolean {
    return this.canAtScope(required, required.scope, scopeId);
  }

  canAtScope(required: Capability, scopeType: Capability['scope'], scopeId: string): boolean {
    return this.hasCapabilityInScope(required, scopeType, scopeId);
  }

  private hasCapabilityInScope(
    required: Capability,
    requestedScope: Capability['scope'],
    requestedScopeId: string,
  ): boolean {
    if (!this.contextContainsScope(requestedScope, requestedScopeId)) return false;
    const key = scopeKey(requestedScope, requestedScopeId);
    const cached = this.scopeCapabilitiesSignal().get(key);
    if (!cached) return false;
    if (cached.error) return false;
    if (Date.now() - cached.loadedAt >= CAPABILITY_CACHE_TTL_MS) {
      this.scheduleRefresh(requestedScope, requestedScopeId);
      return false;
    }
    return cached.capabilities.some((granted) =>
      granted.domain === required.domain &&
      granted.action.toUpperCase() === required.action.toUpperCase() &&
      scopeRank[granted.scope] <= scopeRank[required.scope]
    );
  }

  isScopeLoaded(scopeType: Capability['scope'], scopeId: string): boolean {
    const cached = this.scopeCapabilitiesSignal().get(scopeKey(scopeType, scopeId));
    return !!cached && !cached.error && Date.now() - cached.loadedAt < CAPABILITY_CACHE_TTL_MS;
  }

  hasErrorForScope(scopeType: Capability['scope'], scopeId: string): boolean {
    return this.scopeCapabilitiesSignal().get(scopeKey(scopeType, scopeId))?.error ?? false;
  }

  authorizationDeniedForScope(scopeType: Capability['scope'], scopeId: string): boolean {
    return this.scopeCapabilitiesSignal().get(scopeKey(scopeType, scopeId))?.authorizationDenied ?? false;
  }

  private setScopeCapabilities(key: string, capabilities: ScopeCapabilities): void {
    this.scopeCache.set(key, capabilities);
    this.scopeCapabilitiesSignal.set(new Map(this.scopeCache));
    this.syncCurrentScopeState();
  }

  private syncCurrentScopeState(): void {
    const scope = this.currentScope();
    const key = scope ? scopeKey(scope.scopeType, scope.scopeId) : null;
    const cached = key ? this.scopeCache.get(key) : undefined;
    this.capabilitiesSignal.set(cached && Date.now() - cached.loadedAt < CAPABILITY_CACHE_TTL_MS
      ? cached.capabilities
      : []);
    this.loadingSignal.set(key ? this.loadingRequests.has(key) : false);
    this.errorSignal.set(cached?.error ?? false);
    this.authorizationDeniedSignal.set(cached?.authorizationDenied ?? false);
  }

  private currentScope(): { scopeType: Capability['scope']; scopeId: string } | null {
    const context = this.tenant.context();
    if (context.outletId) return { scopeType: 'OUTLET', scopeId: context.outletId };
    if (context.restaurantId) return { scopeType: 'RESTAURANT', scopeId: context.restaurantId };
    if (context.workspaceId) return { scopeType: 'WORKSPACE', scopeId: context.workspaceId };
    if (context.organizationId) return { scopeType: 'ORGANIZATION', scopeId: context.organizationId };
    return null;
  }

  private isCurrentRequest(
    key: string,
    scopeType: Capability['scope'],
    scopeId: string,
    contextGeneration: number,
    scopeGeneration: number,
  ): boolean {
    return contextGeneration === this.contextGeneration &&
      this.scopeGenerations.get(key) === scopeGeneration &&
      this.contextContainsScope(scopeType, scopeId);
  }

  private scheduleRefresh(scopeType: Capability['scope'], scopeId: string): void {
    const key = scopeKey(scopeType, scopeId);
    if (this.scheduledRefreshes.has(key) || this.loadingRequests.has(key)) return;
    this.scheduledRefreshes.add(key);
    queueMicrotask(() => {
      this.scheduledRefreshes.delete(key);
      const cached = this.scopeCache.get(key);
      if (cached && !cached.error && cached.loadedAt !== 0) {
        this.scopeCache.set(key, { ...cached, loadedAt: 0 });
        this.scopeCapabilitiesSignal.set(new Map(this.scopeCache));
        this.syncCurrentScopeState();
      }
      this.loadForScope(scopeType, scopeId).subscribe();
    });
  }

  private contextContainsScope(scopeType: Capability['scope'], scopeId: string): boolean {
    const context = this.tenant.context();
    switch (scopeType) {
      case 'ORGANIZATION': return context.organizationId === scopeId;
      case 'WORKSPACE': return context.workspaceId === scopeId;
      case 'RESTAURANT': return context.restaurantId === scopeId;
      case 'OUTLET': return context.outletId === scopeId;
    }
  }
}

const scopeRank = { ORGANIZATION: 0, WORKSPACE: 1, RESTAURANT: 2, OUTLET: 3 } as const;

function scopeKey(scopeType: Capability['scope'], scopeId: string): string {
  return `${scopeType}:${scopeId}`;
}

function isCapability(value: unknown): value is Capability {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate['domain'] === 'string' &&
    typeof candidate['action'] === 'string' &&
    ['ORGANIZATION', 'WORKSPACE', 'RESTAURANT', 'OUTLET'].includes(String(candidate['scope']));
}
