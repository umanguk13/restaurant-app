import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import { ApiResponse, PagedResponse } from '../../core/api/api.types';
import { TenantContextService } from '../../core/services/tenant-context.service';

export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'TEMPORARY' | 'INTERN' | 'CASUAL';
export type EmploymentStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'TERMINATED';

export interface WorkforceStaff {
  id: string;
  userId: string;
  organizationId: string;
  workspaceId: string;
  restaurantId: string;
  primaryOutletId: string | null;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  displayName: string | null;
  phone: string | null;
  email: string | null;
  joiningDate: string;
  employmentType: EmploymentType;
  employmentStatus: EmploymentStatus;
  departmentId: string | null;
  jobTitleId: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkforcePage {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface WorkforceStaffQuery {
  page: number;
  pageSize: number;
  search?: string;
  outletId?: string;
  employmentStatus?: EmploymentStatus;
  employmentType?: EmploymentType;
  departmentId?: string;
  jobTitleId?: string;
}

export interface WorkforceStaffInput {
  userId: string;
  primaryOutletId: string;
  firstName: string;
  lastName: string;
  displayName?: string | null;
  phone?: string | null;
  email?: string | null;
  joiningDate: string;
  employmentType: EmploymentType;
  departmentId?: string | null;
  jobTitleId?: string | null;
  notes?: string | null;
}

export interface WorkforceStaffUpdate extends Partial<Omit<WorkforceStaffInput, 'userId' | 'primaryOutletId' | 'joiningDate'>> {
  employmentStatus?: EmploymentStatus;
}

export interface WorkforceCatalogItem {
  id: string;
  restaurantId: string;
  code: string;
  name: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface WorkforceOutletAssignment {
  id: string;
  staffProfileId: string;
  restaurantId: string;
  outletId: string;
  isPrimary: boolean;
  startDate: string;
  endDate: string | null;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface WorkforceOutletInput {
  outletId: string;
  startDate: string;
  endDate?: string | null;
  isPrimary?: boolean;
}

export interface WorkforceOutletAssignmentUpdate {
  endDate?: string | null;
  status?: 'ACTIVE' | 'INACTIVE';
}

export interface WorkforceEligibleUser {
  id: string;
  organizationId: string;
  email: string;
  firstName: string;
  lastName: string;
  displayName: string | null;
  status: 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'INACTIVE';
}

@Injectable({ providedIn: 'root' })
export class WorkforceApiService {
  private readonly api = inject(ApiClientService);
  private readonly tenant = inject(TenantContextService);

  listStaff(query: WorkforceStaffQuery): Observable<PagedResponse<WorkforceStaff>> {
    this.requireRestaurantContext();
    return this.api.getPage<WorkforceStaff>('workforce/staff', { ...query });
  }

  getStaff(id: string): Observable<ApiResponse<WorkforceStaff>> {
    this.requireRestaurantContext();
    return this.api.get<WorkforceStaff>(`workforce/staff/${encodeURIComponent(id)}`);
  }

  createStaff(input: WorkforceStaffInput): Observable<ApiResponse<WorkforceStaff>> {
    this.requireRestaurantContext();
    return this.api.post<WorkforceStaff>('workforce/staff', input);
  }

  updateStaff(id: string, input: WorkforceStaffUpdate): Observable<ApiResponse<WorkforceStaff>> {
    this.requireRestaurantContext();
    return this.api.patch<WorkforceStaff>(`workforce/staff/${encodeURIComponent(id)}`, input);
  }

  deactivateStaff(id: string): Observable<ApiResponse<WorkforceStaff>> {
    this.requireRestaurantContext();
    return this.api.post<WorkforceStaff>(`workforce/staff/${encodeURIComponent(id)}/deactivate`, {});
  }

  reactivateStaff(id: string): Observable<ApiResponse<WorkforceStaff>> {
    this.requireRestaurantContext();
    return this.api.post<WorkforceStaff>(`workforce/staff/${encodeURIComponent(id)}/reactivate`, {});
  }

  listCatalog(kind: 'departments' | 'job-titles'): Observable<ApiResponse<WorkforceCatalogItem[]>> {
    this.requireRestaurantContext();
    return this.api.get<WorkforceCatalogItem[]>(`workforce/${kind}`);
  }

  listOutletAssignments(staffId: string): Observable<ApiResponse<WorkforceOutletAssignment[]>> {
    this.requireRestaurantContext();
    return this.api.get<WorkforceOutletAssignment[]>(`workforce/staff/${encodeURIComponent(staffId)}/outlets`);
  }

  addOutletAssignment(staffId: string, input: WorkforceOutletInput): Observable<ApiResponse<WorkforceOutletAssignment>> {
    this.requireRestaurantContext();
    return this.api.post<WorkforceOutletAssignment>(`workforce/staff/${encodeURIComponent(staffId)}/outlets`, input);
  }

  updateOutletAssignment(staffId: string, assignmentId: string, input: WorkforceOutletAssignmentUpdate): Observable<ApiResponse<WorkforceOutletAssignment>> {
    this.requireRestaurantContext();
    return this.api.patch<WorkforceOutletAssignment>(
      `workforce/staff/${encodeURIComponent(staffId)}/outlets/${encodeURIComponent(assignmentId)}`,
      input,
    );
  }

  removeOutletAssignment(staffId: string, assignmentId: string): Observable<ApiResponse<WorkforceOutletAssignment>> {
    this.requireRestaurantContext();
    return this.api.delete<WorkforceOutletAssignment>(
      `workforce/staff/${encodeURIComponent(staffId)}/outlets/${encodeURIComponent(assignmentId)}`,
    );
  }

  listEligibleUsers(): Observable<PagedResponse<WorkforceEligibleUser>> {
    if (!this.tenant.organizationId()) throw new Error('An organization context is required to select an existing user.');
    return this.api.getPage<WorkforceEligibleUser>('users', { page: 1, pageSize: 100, status: 'ACTIVE' });
  }

  private requireRestaurantContext(): void {
    if (!this.tenant.restaurantId()) throw new Error('A restaurant context is required for Workforce operations.');
  }
}
