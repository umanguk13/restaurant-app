export type UUID = string;

export type LifecycleStatus = 'ACTIVE' | 'INACTIVE';

export interface BaseTenantEntity {
  id: UUID;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date | null;
}

export interface Organization extends BaseTenantEntity {
  name: string;
  code: string;
  status: LifecycleStatus;
}

export interface Workspace extends BaseTenantEntity {
  organizationId: UUID;
  name: string;
  code: string;
  status: LifecycleStatus;
}

export interface Restaurant extends BaseTenantEntity {
  workspaceId: UUID;
  name: string;
  code: string;
  legalName?: string | null;
  status: LifecycleStatus;
  timezone: string;
  currency: string;
  locale: string;
}

export interface Outlet extends BaseTenantEntity {
  restaurantId: UUID;
  name: string;
  code: string;
  addressLine1: string;
  addressLine2?: string | null;
  city: string;
  state?: string | null;
  country: string;
  postalCode?: string | null;
  phone?: string | null;
  email?: string | null;
  status: LifecycleStatus;
  timezone: string;
  currency: string;
}

export interface PaginationQuery {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  status?: LifecycleStatus;
}

export interface OrganizationListQuery extends PaginationQuery {}

export interface WorkspaceListQuery extends PaginationQuery {
  organizationId?: UUID;
}

export interface RestaurantListQuery extends PaginationQuery {
  organizationId?: UUID;
  workspaceId?: UUID;
}

export interface OutletListQuery extends PaginationQuery {
  organizationId?: UUID;
  workspaceId?: UUID;
  restaurantId?: UUID;
}

export interface OrganizationCreateInput {
  name: string;
  code: string;
  status?: LifecycleStatus;
}

export interface OrganizationUpdateInput {
  name?: string;
  code?: string;
  status?: LifecycleStatus;
}

export interface WorkspaceCreateInput {
  organizationId: UUID;
  name: string;
  code: string;
  status?: LifecycleStatus;
}

export interface WorkspaceUpdateInput {
  name?: string;
  code?: string;
  status?: LifecycleStatus;
}

export interface RestaurantCreateInput {
  workspaceId: UUID;
  name: string;
  code: string;
  legalName?: string | null;
  status?: LifecycleStatus;
  timezone: string;
  currency: string;
  locale: string;
}

export interface RestaurantUpdateInput {
  name?: string;
  code?: string;
  legalName?: string | null;
  status?: LifecycleStatus;
  timezone?: string;
  currency?: string;
  locale?: string;
}

export interface OutletCreateInput {
  restaurantId: UUID;
  name: string;
  code: string;
  addressLine1: string;
  addressLine2?: string | null;
  city: string;
  state?: string | null;
  country: string;
  postalCode?: string | null;
  phone?: string | null;
  email?: string | null;
  status?: LifecycleStatus;
  timezone: string;
  currency: string;
}

export interface OutletUpdateInput {
  name?: string;
  code?: string;
  addressLine1?: string;
  addressLine2?: string | null;
  city?: string;
  state?: string | null;
  country?: string;
  postalCode?: string | null;
  phone?: string | null;
  email?: string | null;
  status?: LifecycleStatus;
  timezone?: string;
  currency?: string;
}

export interface PagedResult<T> {
  data: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}
