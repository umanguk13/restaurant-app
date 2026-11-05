import {
  Organization,
  Outlet,
  Restaurant,
  Workspace,
} from '../domain/entities';
import { OrganizationModel, OutletModel, RestaurantModel, WorkspaceModel } from './models';

function toDate(value: Date | string | null | undefined): Date {
  return value instanceof Date ? value : new Date(value ?? Date.now());
}

export function mapOrganization(model: OrganizationModel): Organization {
  return {
    id: model.id,
    name: model.name,
    code: model.code,
    status: model.status,
    createdAt: toDate(model.createdAt),
    updatedAt: toDate(model.updatedAt),
    deletedAt: model.deletedAt ? toDate(model.deletedAt) : null,
  };
}

export function mapWorkspace(model: WorkspaceModel): Workspace {
  return {
    id: model.id,
    organizationId: model.organizationId,
    name: model.name,
    code: model.code,
    status: model.status,
    createdAt: toDate(model.createdAt),
    updatedAt: toDate(model.updatedAt),
    deletedAt: model.deletedAt ? toDate(model.deletedAt) : null,
  };
}

export function mapRestaurant(model: RestaurantModel): Restaurant {
  return {
    id: model.id,
    workspaceId: model.workspaceId,
    name: model.name,
    code: model.code,
    legalName: model.legalName,
    status: model.status,
    timezone: model.timezone,
    currency: model.currency,
    locale: model.locale,
    createdAt: toDate(model.createdAt),
    updatedAt: toDate(model.updatedAt),
    deletedAt: model.deletedAt ? toDate(model.deletedAt) : null,
  };
}

export function mapOutlet(model: OutletModel): Outlet {
  return {
    id: model.id,
    restaurantId: model.restaurantId,
    name: model.name,
    code: model.code,
    addressLine1: model.addressLine1,
    addressLine2: model.addressLine2,
    city: model.city,
    state: model.state,
    country: model.country,
    postalCode: model.postalCode,
    phone: model.phone,
    email: model.email,
    status: model.status,
    timezone: model.timezone,
    currency: model.currency,
    createdAt: toDate(model.createdAt),
    updatedAt: toDate(model.updatedAt),
    deletedAt: model.deletedAt ? toDate(model.deletedAt) : null,
  };
}
