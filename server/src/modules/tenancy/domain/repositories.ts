import { Transaction } from 'sequelize';
import { UUID } from './entities';
import {
  Organization,
  OrganizationCreateInput,
  OrganizationListQuery,
  OrganizationUpdateInput,
  Outlet,
  OutletCreateInput,
  OutletListQuery,
  OutletUpdateInput,
  PagedResult,
  Restaurant,
  RestaurantCreateInput,
  RestaurantListQuery,
  RestaurantUpdateInput,
  Workspace,
  WorkspaceCreateInput,
  WorkspaceListQuery,
  WorkspaceUpdateInput,
} from './entities';

export interface OrganizationRepository {
  findById(id: UUID, transaction?: Transaction | null): Promise<Organization | null>;
  findByCode(code: string, transaction?: Transaction | null): Promise<Organization | null>;
  list(query: OrganizationListQuery): Promise<PagedResult<Organization>>;
  create(input: OrganizationCreateInput): Promise<Organization>;
  update(id: UUID, input: OrganizationUpdateInput): Promise<Organization | null>;
}

export interface WorkspaceRepository {
  findById(id: UUID, transaction?: Transaction | null): Promise<Workspace | null>;
  findByCode(organizationId: UUID, code: string, transaction?: Transaction | null): Promise<Workspace | null>;
  list(query: WorkspaceListQuery): Promise<PagedResult<Workspace>>;
  create(input: WorkspaceCreateInput): Promise<Workspace>;
  update(id: UUID, input: WorkspaceUpdateInput): Promise<Workspace | null>;
}

export interface RestaurantRepository {
  findById(id: UUID, transaction?: Transaction | null): Promise<Restaurant | null>;
  findByCode(workspaceId: UUID, code: string, transaction?: Transaction | null): Promise<Restaurant | null>;
  list(query: RestaurantListQuery): Promise<PagedResult<Restaurant>>;
  create(input: RestaurantCreateInput): Promise<Restaurant>;
  update(id: UUID, input: RestaurantUpdateInput): Promise<Restaurant | null>;
}

export interface OutletRepository {
  findById(id: UUID, transaction?: Transaction | null): Promise<Outlet | null>;
  findByCode(restaurantId: UUID, code: string, transaction?: Transaction | null): Promise<Outlet | null>;
  list(query: OutletListQuery): Promise<PagedResult<Outlet>>;
  create(input: OutletCreateInput): Promise<Outlet>;
  update(id: UUID, input: OutletUpdateInput): Promise<Outlet | null>;
}
