export type UUID = string;
export type CustomerStatus = 'ACTIVE' | 'INACTIVE';

export interface Customer {
  id: UUID;
  organizationId: UUID;
  workspaceId: UUID;
  restaurantId: UUID;
  customerNumber: string;
  firstName: string;
  lastName: string;
  displayName?: string | null;
  phone?: string | null;
  email?: string | null;
  dateOfBirth?: Date | null;
  gender?: string | null;
  notes?: string | null;
  status: CustomerStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface CustomerAddress {
  id: UUID;
  customerId: UUID;
  label?: string | null;
  recipientName?: string | null;
  phone?: string | null;
  addressLine1: string;
  addressLine2?: string | null;
  landmark?: string | null;
  city: string;
  state?: string | null;
  postalCode?: string | null;
  country: string;
  latitude?: string | null;
  longitude?: string | null;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CustomerCreateInput {
  firstName: string;
  lastName: string;
  displayName?: string | null;
  phone?: string | null;
  email?: string | null;
  dateOfBirth?: Date | null;
  gender?: string | null;
  notes?: string | null;
  status?: CustomerStatus;
}

export interface CustomerUpdateInput extends Partial<CustomerCreateInput> {}

export interface CustomerAddressCreateInput {
  label?: string | null;
  recipientName?: string | null;
  phone?: string | null;
  addressLine1: string;
  addressLine2?: string | null;
  landmark?: string | null;
  city: string;
  state?: string | null;
  postalCode?: string | null;
  country: string;
  latitude?: string | null;
  longitude?: string | null;
  isDefault?: boolean;
}

export interface CustomerAddressUpdateInput extends Partial<CustomerAddressCreateInput> {}

export interface CustomerListQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  phone?: string;
  email?: string;
  status?: CustomerStatus | string;
  createdFrom?: string;
  createdTo?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PagedResult<T> {
  data: T[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}
