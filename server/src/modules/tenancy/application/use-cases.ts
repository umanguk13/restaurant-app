import { AppError } from '../../../shared/errors/app-error';
import { UUID, 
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
} from '../domain/entities';
import { OrganizationRepository, OutletRepository, RestaurantRepository, WorkspaceRepository } from '../domain/repositories';

function notFound(resource: string): AppError {
  return new AppError('NOT_FOUND', `${resource} not found`, 404);
}

export function createOrganizationUseCases(repository: OrganizationRepository) {
  return {
    create: (input: OrganizationCreateInput): Promise<Organization> => repository.create(input),
    get: async (id: UUID): Promise<Organization> => {
      const item = await repository.findById(id);
      if (!item) throw notFound('Organization');
      return item;
    },
    list: (query: OrganizationListQuery): Promise<PagedResult<Organization>> => repository.list(query),
    update: async (id: UUID, input: OrganizationUpdateInput): Promise<Organization> => {
      const updated = await repository.update(id, input);
      if (!updated) throw notFound('Organization');
      return updated;
    },
  };
}

export function createWorkspaceUseCases(repository: WorkspaceRepository, organizations: OrganizationRepository) {
  return {
    create: async (input: WorkspaceCreateInput): Promise<Workspace> => {
      const organization = await organizations.findById(input.organizationId);
      if (!organization) throw new AppError('VALIDATION_ERROR', 'Organization does not exist', 400, { organizationId: ['Invalid organizationId'] });
      return repository.create(input);
    },
    get: async (id: UUID): Promise<Workspace> => {
      const item = await repository.findById(id);
      if (!item) throw notFound('Workspace');
      return item;
    },
    list: (query: WorkspaceListQuery): Promise<PagedResult<Workspace>> => repository.list(query),
    update: async (id: UUID, input: WorkspaceUpdateInput): Promise<Workspace> => {
      const updated = await repository.update(id, input);
      if (!updated) throw notFound('Workspace');
      return updated;
    },
  };
}

export function createRestaurantUseCases(repository: RestaurantRepository, workspaces: WorkspaceRepository) {
  return {
    create: async (input: RestaurantCreateInput): Promise<Restaurant> => {
      const workspace = await workspaces.findById(input.workspaceId);
      if (!workspace) throw new AppError('VALIDATION_ERROR', 'Workspace does not exist', 400, { workspaceId: ['Invalid workspaceId'] });
      return repository.create(input);
    },
    get: async (id: UUID): Promise<Restaurant> => {
      const item = await repository.findById(id);
      if (!item) throw notFound('Restaurant');
      return item;
    },
    list: (query: RestaurantListQuery): Promise<PagedResult<Restaurant>> => repository.list(query),
    update: async (id: UUID, input: RestaurantUpdateInput): Promise<Restaurant> => {
      const updated = await repository.update(id, input);
      if (!updated) throw notFound('Restaurant');
      return updated;
    },
  };
}

export function createOutletUseCases(repository: OutletRepository, restaurants: RestaurantRepository) {
  return {
    create: async (input: OutletCreateInput): Promise<Outlet> => {
      const restaurant = await restaurants.findById(input.restaurantId);
      if (!restaurant) throw new AppError('VALIDATION_ERROR', 'Restaurant does not exist', 400, { restaurantId: ['Invalid restaurantId'] });
      return repository.create(input);
    },
    get: async (id: UUID): Promise<Outlet> => {
      const item = await repository.findById(id);
      if (!item) throw notFound('Outlet');
      return item;
    },
    list: (query: OutletListQuery): Promise<PagedResult<Outlet>> => repository.list(query),
    update: async (id: UUID, input: OutletUpdateInput): Promise<Outlet> => {
      const updated = await repository.update(id, input);
      if (!updated) throw notFound('Outlet');
      return updated;
    },
  };
}
