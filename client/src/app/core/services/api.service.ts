import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { HttpParams } from '@angular/common/http';
import { Inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AgentPayload,
  ApiResponse,
  CommissionPayPayload,
  CompanyAdminPayload,
  CompanyPayload,
  ConvertInquiryPayload,
  CustomerPayload,
  DashboardStats,
  DocumentPayload,
  FollowupPayload,
  InquiryPayload,
  MilestonePayload,
  PaymentPayload,
  PortalPayload,
  ProjectPayload,
  ProfileUpdatePayload,
  RolePayload,
  SalePayload,
  SaleFromInquiryPayload,
  SaleStatusPayload,
  UnitDetailsPayload,
  UnitPayload,
  UserPayload,
  VerifyPaymentPayload,
} from '../models/api.models';
import { API_BASE_URL } from '../tokens/api-base-url.token';

@Injectable({ providedIn: 'root' })
export class ApiService {
  constructor(
    private readonly http: HttpClient,
    @Inject(API_BASE_URL) private readonly apiBaseUrl: string,
  ) {}

  private url(path: string): string {
    return `${this.apiBaseUrl}${path}`;
  }

  getMe(): Observable<ApiResponse<unknown>> {
    return this.http.get<ApiResponse<unknown>>(this.url('/auth/me'));
  }

  updateMe(payload: ProfileUpdatePayload): Observable<ApiResponse<unknown>> {
    return this.http.put<ApiResponse<unknown>>(this.url('/auth/me'), payload);
  }

  logout(): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url('/auth/logout'), {});
  }

  getCompanies(): Observable<ApiResponse<unknown[]>> {
    return this.http.get<ApiResponse<unknown[]>>(this.url('/super-admin/companies'));
  }

  getCompany(id: number): Observable<ApiResponse<unknown>> {
    return this.http.get<ApiResponse<unknown>>(this.url(`/super-admin/companies/${id}`));
  }

  createCompany(payload: CompanyPayload): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url('/super-admin/companies'), payload);
  }

  updateCompany(id: number, payload: Partial<CompanyPayload>): Observable<ApiResponse<unknown>> {
    return this.http.put<ApiResponse<unknown>>(this.url(`/super-admin/companies/${id}`), payload);
  }

  updateCompanyStatus(id: number, status: string): Observable<ApiResponse<unknown>> {
    return this.http.patch<ApiResponse<unknown>>(this.url(`/super-admin/companies/${id}/status`), {
      status,
    });
  }

  getCompanyAccess(id: number): Observable<ApiResponse<number[]>> {
    return this.http.get<ApiResponse<number[]>>(this.url(`/super-admin/companies/${id}/access`));
  }

  replaceCompanyAccess(id: number, permissionIds: number[]): Observable<ApiResponse<number[]>> {
    return this.http.put<ApiResponse<number[]>>(this.url(`/super-admin/companies/${id}/access`), { permission_ids: permissionIds });
  }

  getPortals(): Observable<ApiResponse<unknown[]>> {
    return this.http.get<ApiResponse<unknown[]>>(this.url('/portals'));
  }

  getPortal(id: number): Observable<ApiResponse<unknown>> {
    return this.http.get<ApiResponse<unknown>>(this.url(`/portals/${id}`));
  }

  createPortal(payload: PortalPayload): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url('/portals'), payload);
  }

  updatePortal(id: number, payload: Partial<PortalPayload>): Observable<ApiResponse<unknown>> {
    return this.http.patch<ApiResponse<unknown>>(this.url(`/portals/${id}`), payload);
  }

  deletePortal(id: number): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(this.url(`/portals/${id}`));
  }

  updatePortalStatus(id: number, status: 'ACTIVE' | 'INACTIVE'): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url(`/portals/${id}/${status === 'ACTIVE' ? 'activate' : 'deactivate'}`), {});
  }

  getPortalSettings(id: number): Observable<ApiResponse<unknown>> {
    return this.http.get<ApiResponse<unknown>>(this.url(`/portals/${id}/settings`));
  }

  updatePortalSettings(id: number, settings: Record<string, unknown>): Observable<ApiResponse<unknown>> {
    return this.http.patch<ApiResponse<unknown>>(this.url(`/portals/${id}/settings`), settings);
  }

  getPortalUsers(id: number): Observable<ApiResponse<unknown[]>> {
    return this.http.get<ApiResponse<unknown[]>>(this.url(`/portals/${id}/users`));
  }

  assignPortalUser(id: number, userId: number): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url(`/portals/${id}/users`), { user_id: userId });
  }

  removePortalUser(id: number, userId: number): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(this.url(`/portals/${id}/users/${userId}`));
  }

  getRoles(): Observable<ApiResponse<unknown[]>> {
    return this.http.get<ApiResponse<unknown[]>>(this.url('/roles'));
  }

  getRole(id: number): Observable<ApiResponse<unknown>> {
    return this.http.get<ApiResponse<unknown>>(this.url(`/roles/${id}`));
  }

  createRole(payload: RolePayload): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url('/roles'), payload);
  }

  updateRole(id: number, payload: Partial<RolePayload>): Observable<ApiResponse<unknown>> {
    return this.http.patch<ApiResponse<unknown>>(this.url(`/roles/${id}`), payload);
  }

  deleteRole(id: number): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(this.url(`/roles/${id}`));
  }

  getPermissions(): Observable<ApiResponse<unknown[]>> {
    return this.http.get<ApiResponse<unknown[]>>(this.url('/permissions'));
  }

  getUserRoles(userId: number): Observable<ApiResponse<unknown[]>> {
    return this.http.get<ApiResponse<unknown[]>>(this.url(`/users/${userId}/roles`));
  }

  replaceUserRoles(userId: number, roleIds: number[]): Observable<ApiResponse<unknown>> {
    return this.http.put<ApiResponse<unknown>>(this.url(`/users/${userId}/roles`), { role_ids: roleIds });
  }

  createCompanyAdmin(payload: CompanyAdminPayload): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url('/super-admin/company-admin'), payload);
  }

  getCompanyUsers(companyId: number): Observable<ApiResponse<unknown[]>> {
    return this.http.get<ApiResponse<unknown[]>>(this.url(`/super-admin/company/${companyId}/users`));
  }

  createUser(payload: UserPayload): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url('/users'), payload);
  }

  getUser(userId: number): Observable<ApiResponse<unknown>> {
    return this.http.get<ApiResponse<unknown>>(this.url(`/users/${userId}`));
  }

  updateUser(userId: number, payload: Partial<UserPayload>): Observable<ApiResponse<unknown>> {
    return this.http.put<ApiResponse<unknown>>(this.url(`/users/${userId}`), payload);
  }

  deleteUser(userId: number): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(this.url(`/users/${userId}`));
  }

  getUsers(companyId?: number): Observable<ApiResponse<unknown[]>> {
    const params = companyId !== undefined ? new HttpParams().set('company_id', companyId) : undefined;
    return this.http.get<ApiResponse<unknown[]>>(this.url('/users'), { params });
  }

  getDashboard(): Observable<ApiResponse<DashboardStats>> {
    return this.http.get<ApiResponse<DashboardStats>>(this.url('/reports/dashboard'));
  }

  getCustomers(): Observable<ApiResponse<unknown[]>> {
    return this.http.get<ApiResponse<unknown[]>>(this.url('/customers'));
  }

  getCustomer(id: number): Observable<ApiResponse<unknown>> {
    return this.http.get<ApiResponse<unknown>>(this.url(`/customers/${id}`));
  }

  createCustomer(payload: CustomerPayload, companyId?: number): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url('/customers'), payload, {
      headers: companyId ? { 'X-Company-Id': String(companyId) } : undefined,
    });
  }

  updateCustomer(id: number, payload: Partial<CustomerPayload>): Observable<ApiResponse<unknown>> {
    return this.http.put<ApiResponse<unknown>>(this.url(`/customers/${id}`), payload);
  }

  deleteCustomer(id: number): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(this.url(`/customers/${id}`));
  }

  getProjects(companyId?: number): Observable<ApiResponse<unknown[]>> {
    const params = companyId ? new HttpParams().set('company_id', companyId) : undefined;
    return this.http.get<ApiResponse<unknown[]>>(this.url('/projects'), { params });
  }

  getProject(id: number): Observable<ApiResponse<unknown>> {
    return this.http.get<ApiResponse<unknown>>(this.url(`/projects/${id}`));
  }

  createProject(payload: ProjectPayload, companyId?: number | null): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url('/projects'), payload, {
      headers: companyId ? { 'X-Company-Id': String(companyId) } : undefined,
    });
  }

  updateProject(id: number, payload: Partial<ProjectPayload>, companyId?: number | null): Observable<ApiResponse<unknown>> {
    return this.http.put<ApiResponse<unknown>>(this.url(`/projects/${id}`), payload, {
      headers: companyId ? { 'X-Company-Id': String(companyId) } : undefined,
    });
  }

  deleteProject(id: number): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(this.url(`/projects/${id}`));
  }

  getInquiries(companyId?: number): Observable<ApiResponse<unknown[]>> {
    const params = companyId ? new HttpParams().set('company_id', companyId) : undefined;
    return this.http.get<ApiResponse<unknown[]>>(this.url('/inquiries'), { params });
  }

  createInquiry(payload: InquiryPayload, companyId?: number): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url('/inquiries'), payload, {
      headers: companyId ? { 'X-Company-Id': String(companyId) } : undefined,
    });
  }

  addInquiryFollowup(id: number, payload: FollowupPayload): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url(`/inquiries/${id}/followups`), payload);
  }

  convertInquiry(id: number, payload: ConvertInquiryPayload): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url(`/inquiries/${id}/convert`), payload);
  }

  getSales(): Observable<ApiResponse<unknown[]>> {
    return this.http.get<ApiResponse<unknown[]>>(this.url('/sales'));
  }

  createSale(payload: SalePayload): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url('/sales'), payload);
  }

  createSaleFromInquiry(payload: SaleFromInquiryPayload): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url('/sales/from-inquiry'), payload);
  }

  updateSaleStatus(id: number, payload: SaleStatusPayload): Observable<ApiResponse<unknown>> {
    return this.http.patch<ApiResponse<unknown>>(this.url(`/sales/${id}/status`), payload);
  }

  addSaleMilestone(id: number, payload: MilestonePayload): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url(`/sales/${id}/milestones`), payload);
  }

  getPayments(): Observable<ApiResponse<unknown[]>> {
    return this.http.get<ApiResponse<unknown[]>>(this.url('/payments'));
  }

  createPayment(payload: PaymentPayload): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url('/payments'), payload);
  }

  verifyPayment(id: number, payload: VerifyPaymentPayload): Observable<ApiResponse<unknown>> {
    return this.http.patch<ApiResponse<unknown>>(this.url(`/payments/${id}/verify`), payload);
  }

  getAgents(companyId?: number): Observable<ApiResponse<unknown[]>> {
    const params = companyId ? new HttpParams().set('company_id', companyId) : undefined;
    return this.http.get<ApiResponse<unknown[]>>(this.url('/agents'), { params });
  }

  createAgent(payload: AgentPayload): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url('/agents'), payload);
  }

  getUnits(companyId?: number): Observable<ApiResponse<unknown[]>> {
    const params = companyId ? new HttpParams().set('company_id', companyId) : undefined;
    return this.http.get<ApiResponse<unknown[]>>(this.url('/units'), { params });
  }

  createUnit(payload: UnitPayload): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url('/units'), payload);
  }

  updateUnitStatus(id: number, status: string): Observable<ApiResponse<unknown>> {
    return this.http.patch<ApiResponse<unknown>>(this.url(`/units/${id}/status`), { status });
  }

  updateUnitDetails(id: number, payload: { unit_number: string; area_sqft?: number; size_sqft: number; base_price: number; sale_price: number }): Observable<ApiResponse<unknown>> {
    return this.http.put<ApiResponse<unknown>>(this.url(`/units/${id}`), payload);
  }

  addUnitDetails(id: number, payload: UnitDetailsPayload): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url(`/units/${id}/details`), payload);
  }

  getCommissions(): Observable<ApiResponse<unknown[]>> {
    return this.http.get<ApiResponse<unknown[]>>(this.url('/commissions'));
  }

  payCommission(id: number, payload: CommissionPayPayload): Observable<ApiResponse<unknown>> {
    return this.http.patch<ApiResponse<unknown>>(this.url(`/commissions/${id}/pay`), payload);
  }

  getDocuments(): Observable<ApiResponse<unknown[]>> {
    return this.http.get<ApiResponse<unknown[]>>(this.url('/documents'));
  }

  createDocument(payload: DocumentPayload): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(this.url('/documents'), payload);
  }

  getSalesReport(params: { from_date?: string; to_date?: string; project_id?: number }): Observable<ApiResponse<unknown[]>> {
    return this.http.get<ApiResponse<unknown[]>>(this.url('/reports/sales'), { params: params as Record<string, string | number> });
  }

  getPaymentsReport(params: {
    from_date?: string;
    to_date?: string;
    payment_method?: string;
  }): Observable<ApiResponse<unknown[]>> {
    return this.http.get<ApiResponse<unknown[]>>(this.url('/reports/payments'), {
      params: params as Record<string, string | number>,
    });
  }

  getAgentsReport(params: { from_date?: string; to_date?: string; agent_id?: number }): Observable<ApiResponse<unknown[]>> {
    return this.http.get<ApiResponse<unknown[]>>(this.url('/reports/agents'), { params: params as Record<string, string | number> });
  }
}
