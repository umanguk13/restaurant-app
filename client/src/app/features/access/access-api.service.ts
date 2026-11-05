import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map, of, switchMap } from 'rxjs';
import { ApiEnvelope } from '../../core/auth/auth.models';
import { API_BASE_URL } from '../../core/tokens/api-base-url.token';

export type AccessScope = 'ORGANIZATION' | 'WORKSPACE' | 'RESTAURANT' | 'OUTLET';
export type AccountStatus = 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'INACTIVE';
export type RoleStatus = 'ACTIVE' | 'INACTIVE';

export interface AccessUser {
  id: string;
  organizationId: string;
  email: string;
  firstName: string;
  lastName: string;
  displayName: string | null;
  phone: string | null;
  status: AccountStatus;
  createdAt: string;
  updatedAt: string;
  roleAssignments?: UserRoleAssignmentView[];
  effectivePermissions?: EffectivePermissionScope[];
}

export interface AccessRole {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  description: string | null;
  status: RoleStatus;
}

export interface AccessPermission {
  id: string;
  code: string;
  name: string;
  description: string | null;
  domain: string;
  action: string;
  scope: AccessScope;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface UserRoleAssignmentView {
  assignment: {
    id: string;
    userId: string;
    roleId: string;
    scopeType: AccessScope;
    scopeId: string;
  };
  role: AccessRole;
}

export interface EffectivePermissionScope {
  scopeType: AccessScope;
  scopeId: string;
  capabilities: Array<{ domain: string; action: string; scope: AccessScope }>;
}

export interface PagedResult<T> {
  data: T[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface RolePermissionView {
  assignment: { id: string; roleId: string; permissionId: string };
  permission: AccessPermission;
}

@Injectable({ providedIn: 'root' })
export class AccessApiService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = inject(API_BASE_URL);
  private readonly url = (path: string): string => `${this.apiBaseUrl}${path}`;

  listUsers(query: { page: number; pageSize: number; search?: string; status?: AccountStatus | ''; restaurantId?: string }): Observable<PagedResult<AccessUser>> {
    let params = new HttpParams().set('page', query.page).set('pageSize', query.pageSize);
    if (query.search?.trim()) params = params.set('search', query.search.trim());
    if (query.status) params = params.set('status', query.status);
    if (query.restaurantId) params = params.set('restaurantId', query.restaurantId);
    return this.http.get<PagedResult<AccessUser>>(this.url('/users'), { params });
  }

  getUser(id: string): Observable<AccessUser> {
    return this.http.get<ApiEnvelope<AccessUser>>(this.url(`/users/${encodeURIComponent(id)}`)).pipe(map(({ data }) => data));
  }

  createUser(input: {
    organizationId: string;
    email: string;
    firstName: string;
    lastName: string;
    displayName?: string | null;
    phone?: string | null;
    password?: string;
    status?: AccountStatus;
  }): Observable<AccessUser> {
    return this.http.post<ApiEnvelope<AccessUser>>(this.url('/users'), input).pipe(map(({ data }) => data));
  }

  updateUser(id: string, input: Partial<Pick<AccessUser, 'email' | 'firstName' | 'lastName' | 'displayName' | 'phone' | 'status'>>): Observable<AccessUser> {
    return this.http.patch<ApiEnvelope<AccessUser>>(this.url(`/users/${encodeURIComponent(id)}`), input).pipe(map(({ data }) => data));
  }

  listRoles(query: { page?: number; pageSize?: number; search?: string; status?: RoleStatus | '' } = {}): Observable<PagedResult<AccessRole>> {
    let params = new HttpParams().set('page', query.page ?? 1).set('pageSize', query.pageSize ?? 100);
    if (query.search?.trim()) params = params.set('search', query.search.trim());
    if (query.status) params = params.set('status', query.status);
    return this.http.get<PagedResult<AccessRole>>(this.url('/roles'), { params });
  }

  getRole(id: string): Observable<AccessRole> {
    return this.http.get<ApiEnvelope<AccessRole>>(this.url(`/roles/${encodeURIComponent(id)}`)).pipe(map(({ data }) => data));
  }

  createRole(input: Pick<AccessRole, 'organizationId' | 'name' | 'code' | 'description'>): Observable<AccessRole> {
    return this.http.post<ApiEnvelope<AccessRole>>(this.url('/roles'), input).pipe(map(({ data }) => data));
  }

  updateRole(id: string, input: Partial<Pick<AccessRole, 'name' | 'code' | 'description' | 'status'>>): Observable<AccessRole> {
    return this.http.patch<ApiEnvelope<AccessRole>>(this.url(`/roles/${encodeURIComponent(id)}`), input).pipe(map(({ data }) => data));
  }

  listPermissions(): Observable<AccessPermission[]> {
    const loadPage = (page: number): Observable<PagedResult<AccessPermission>> => this.http
      .get<PagedResult<AccessPermission>>(this.url('/permissions'), {
        params: new HttpParams().set('page', page).set('pageSize', 100),
      });

    return loadPage(1).pipe(
      switchMap((firstPage) => {
        if (firstPage.pagination.totalPages <= 1) return of(firstPage.data);
        const remaining = Array.from({ length: firstPage.pagination.totalPages - 1 }, (_, index) => loadPage(index + 2));
        return forkJoin(remaining).pipe(map((pages) => [firstPage.data, ...pages.map((page) => page.data)].flat()));
      }),
    );
  }

  listRolePermissions(roleId: string): Observable<RolePermissionView[]> {
    return this.http.get<PagedResult<RolePermissionView>>(this.url(`/roles/${encodeURIComponent(roleId)}/permissions`))
      .pipe(map(({ data }) => data));
  }

  assignRolePermission(roleId: string, permissionId: string): Observable<void> {
    return this.http.post<ApiEnvelope<unknown>>(this.url(`/roles/${encodeURIComponent(roleId)}/permissions`), { permissionId })
      .pipe(map(() => undefined));
  }

  removeRolePermission(roleId: string, permissionId: string): Observable<void> {
    return this.http.delete<ApiEnvelope<unknown>>(
      this.url(`/roles/${encodeURIComponent(roleId)}/permissions/${encodeURIComponent(permissionId)}`),
    ).pipe(map(() => undefined));
  }

  assignUserRole(userId: string, roleId: string, scope: { scopeType: AccessScope; scopeId: string }): Observable<void> {
    return this.http.post<ApiEnvelope<unknown>>(this.url(`/users/${encodeURIComponent(userId)}/roles`), {
      roleId,
      ...scope,
    }).pipe(map(() => undefined));
  }

  removeUserRole(userId: string, roleId: string, scope: { scopeType: AccessScope; scopeId: string }): Observable<void> {
    const params = new HttpParams().set('scopeType', scope.scopeType).set('scopeId', scope.scopeId);
    return this.http.delete<ApiEnvelope<unknown>>(
      this.url(`/users/${encodeURIComponent(userId)}/roles/${encodeURIComponent(roleId)}`),
      { params },
    ).pipe(map(() => undefined));
  }
}
