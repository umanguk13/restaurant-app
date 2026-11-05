import {
  createOrganizationUseCases,
  createOutletUseCases,
  createRestaurantUseCases,
  createWorkspaceUseCases,
} from '../../src/modules/tenancy/application/use-cases';
import {
  Organization,
  OrganizationCreateInput,
  Outlet,
  OutletCreateInput,
  Restaurant,
  RestaurantCreateInput,
  Workspace,
  WorkspaceCreateInput,
} from '../../src/modules/tenancy/domain/entities';
import {
  OrganizationRepository,
  OutletRepository,
  RestaurantRepository,
  WorkspaceRepository,
} from '../../src/modules/tenancy/domain/repositories';

function buildEntity<T extends { id: string }>(overrides: T): T {
  return overrides;
}

function createOrganizationRepository(overrides: Partial<OrganizationRepository> = {}): jest.Mocked<OrganizationRepository> {
  return {
    create: jest.fn(),
    findById: jest.fn(),
    findByCode: jest.fn(),
    list: jest.fn(),
    update: jest.fn(),
    ...overrides,
  } as jest.Mocked<OrganizationRepository>;
}

function createWorkspaceRepository(overrides: Partial<WorkspaceRepository> = {}): jest.Mocked<WorkspaceRepository> {
  return {
    create: jest.fn(),
    findById: jest.fn(),
    findByCode: jest.fn(),
    list: jest.fn(),
    update: jest.fn(),
    ...overrides,
  } as jest.Mocked<WorkspaceRepository>;
}

function createRestaurantRepository(overrides: Partial<RestaurantRepository> = {}): jest.Mocked<RestaurantRepository> {
  return {
    create: jest.fn(),
    findById: jest.fn(),
    findByCode: jest.fn(),
    list: jest.fn(),
    update: jest.fn(),
    ...overrides,
  } as jest.Mocked<RestaurantRepository>;
}

function createOutletRepository(overrides: Partial<OutletRepository> = {}): jest.Mocked<OutletRepository> {
  return {
    create: jest.fn(),
    findById: jest.fn(),
    findByCode: jest.fn(),
    list: jest.fn(),
    update: jest.fn(),
    ...overrides,
  } as jest.Mocked<OutletRepository>;
}

describe('tenancy use cases', () => {
  it('creates organizations and retrieves them', async () => {
    const organization = buildEntity<Organization>({
      id: 'org-1',
      name: 'Northwind',
      code: 'northwind',
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const repository = createOrganizationRepository({
      create: jest.fn().mockResolvedValue(organization),
      findById: jest.fn().mockResolvedValue(organization),
      list: jest.fn().mockResolvedValue({ data: [organization], pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 } }),
      update: jest.fn().mockResolvedValue(organization),
    });
    const useCases = createOrganizationUseCases(repository);

    const created = await useCases.create({ name: 'Northwind', code: 'northwind' } satisfies OrganizationCreateInput);
    const fetched = await useCases.get('org-1');

    expect(created).toEqual(organization);
    expect(fetched).toEqual(organization);
    expect(repository.create).toHaveBeenCalledWith({ name: 'Northwind', code: 'northwind' });
  });

  it('throws not found when updating a missing organization', async () => {
    const repository = createOrganizationRepository({ update: jest.fn().mockResolvedValue(null) });
    const useCases = createOrganizationUseCases(repository);

    await expect(useCases.update('missing', { name: 'Updated' })).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
  });

  it('rejects workspace creation when the organization is missing', async () => {
    const workspaceRepository = createWorkspaceRepository();
    const organizationRepository = createOrganizationRepository({ findById: jest.fn().mockResolvedValue(null) });
    const useCases = createWorkspaceUseCases(workspaceRepository, organizationRepository);

    await expect(
      useCases.create({ organizationId: 'org-1', name: 'Kitchen', code: 'kitchen' } satisfies WorkspaceCreateInput),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
    expect(workspaceRepository.create).not.toHaveBeenCalled();
  });

  it('creates workspaces when the parent organization exists', async () => {
    const workspace = buildEntity<Workspace>({
      id: 'ws-1',
      organizationId: 'org-1',
      name: 'Kitchen',
      code: 'kitchen',
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const workspaceRepository = createWorkspaceRepository({ create: jest.fn().mockResolvedValue(workspace) });
    const organizationRepository = createOrganizationRepository({ findById: jest.fn().mockResolvedValue(buildEntity<Organization>({ id: 'org-1', name: 'Northwind', code: 'northwind', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() })) });
    const useCases = createWorkspaceUseCases(workspaceRepository, organizationRepository);

    const created = await useCases.create({ organizationId: 'org-1', name: 'Kitchen', code: 'kitchen' } satisfies WorkspaceCreateInput);

    expect(created).toEqual(workspace);
    expect(workspaceRepository.create).toHaveBeenCalledWith({ organizationId: 'org-1', name: 'Kitchen', code: 'kitchen' });
  });

  it('rejects restaurant creation when the workspace is missing', async () => {
    const restaurantRepository = createRestaurantRepository();
    const workspaceRepository = createWorkspaceRepository({ findById: jest.fn().mockResolvedValue(null) });
    const useCases = createRestaurantUseCases(restaurantRepository, workspaceRepository);

    await expect(
      useCases.create({ workspaceId: 'ws-1', name: 'Main Dining', code: 'main', timezone: 'Asia/Kolkata', currency: 'INR', locale: 'en-IN' } satisfies RestaurantCreateInput),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
    expect(restaurantRepository.create).not.toHaveBeenCalled();
  });

  it('creates restaurants when the parent workspace exists', async () => {
    const restaurant = buildEntity<Restaurant>({
      id: 'rest-1',
      workspaceId: 'ws-1',
      name: 'Main Dining',
      code: 'main',
      legalName: null,
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      locale: 'en-IN',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const restaurantRepository = createRestaurantRepository({ create: jest.fn().mockResolvedValue(restaurant) });
    const workspaceRepository = createWorkspaceRepository({ findById: jest.fn().mockResolvedValue(buildEntity<Workspace>({ id: 'ws-1', organizationId: 'org-1', name: 'Kitchen', code: 'kitchen', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date() })) });
    const useCases = createRestaurantUseCases(restaurantRepository, workspaceRepository);

    const created = await useCases.create({ workspaceId: 'ws-1', name: 'Main Dining', code: 'main', timezone: 'Asia/Kolkata', currency: 'INR', locale: 'en-IN' } satisfies RestaurantCreateInput);

    expect(created).toEqual(restaurant);
    expect(restaurantRepository.create).toHaveBeenCalledWith({ workspaceId: 'ws-1', name: 'Main Dining', code: 'main', timezone: 'Asia/Kolkata', currency: 'INR', locale: 'en-IN' });
  });

  it('rejects outlet creation when the restaurant is missing', async () => {
    const outletRepository = createOutletRepository();
    const restaurantRepository = createRestaurantRepository({ findById: jest.fn().mockResolvedValue(null) });
    const useCases = createOutletUseCases(outletRepository, restaurantRepository);

    await expect(
      useCases.create({
        restaurantId: 'rest-1',
        name: 'Bar Counter',
        code: 'bar',
        addressLine1: '1 Main St',
        city: 'Bengaluru',
        country: 'IN',
        timezone: 'Asia/Kolkata',
        currency: 'INR',
      } satisfies OutletCreateInput),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
    expect(outletRepository.create).not.toHaveBeenCalled();
  });

  it('creates outlets when the parent restaurant exists', async () => {
    const outlet = buildEntity<Outlet>({
      id: 'out-1',
      restaurantId: 'rest-1',
      name: 'Bar Counter',
      code: 'bar',
      addressLine1: '1 Main St',
      addressLine2: null,
      city: 'Bengaluru',
      state: null,
      country: 'IN',
      postalCode: null,
      phone: null,
      email: null,
      status: 'ACTIVE',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const outletRepository = createOutletRepository({ create: jest.fn().mockResolvedValue(outlet) });
    const restaurantRepository = createRestaurantRepository({ findById: jest.fn().mockResolvedValue(buildEntity<Restaurant>({ id: 'rest-1', workspaceId: 'ws-1', name: 'Main Dining', code: 'main', status: 'ACTIVE', timezone: 'Asia/Kolkata', currency: 'INR', locale: 'en-IN', createdAt: new Date(), updatedAt: new Date() })) });
    const useCases = createOutletUseCases(outletRepository, restaurantRepository);

    const created = await useCases.create({
      restaurantId: 'rest-1',
      name: 'Bar Counter',
      code: 'bar',
      addressLine1: '1 Main St',
      city: 'Bengaluru',
      country: 'IN',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
    } satisfies OutletCreateInput);

    expect(created).toEqual(outlet);
    expect(outletRepository.create).toHaveBeenCalledWith({
      restaurantId: 'rest-1',
      name: 'Bar Counter',
      code: 'bar',
      addressLine1: '1 Main St',
      city: 'Bengaluru',
      country: 'IN',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
    });
  });
});
