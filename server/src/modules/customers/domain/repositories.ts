import { Transaction } from 'sequelize';
import { Customer, CustomerAddress, CustomerAddressCreateInput, CustomerAddressUpdateInput, CustomerCreateInput, CustomerListQuery, CustomerUpdateInput, PagedResult, UUID } from './entities';

export interface CustomerRepository {
  findById(id: UUID, transaction?: Transaction | null): Promise<Customer | null>;
  findByNumber(restaurantId: UUID, customerNumber: string, transaction?: Transaction | null): Promise<Customer | null>;
  list(restaurantId: UUID, query: CustomerListQuery): Promise<PagedResult<Customer>>;
  create(input: CustomerCreateInput & { organizationId: UUID; workspaceId: UUID; restaurantId: UUID; customerNumber: string }, transaction: Transaction): Promise<Customer>;
  update(id: UUID, input: CustomerUpdateInput, transaction: Transaction): Promise<Customer | null>;
}

export interface CustomerAddressRepository {
  findById(id: UUID, transaction?: Transaction | null): Promise<CustomerAddress | null>;
  listByCustomer(customerId: UUID, transaction?: Transaction | null): Promise<CustomerAddress[]>;
  create(customerId: UUID, input: CustomerAddressCreateInput, transaction: Transaction): Promise<CustomerAddress>;
  update(id: UUID, input: CustomerAddressUpdateInput, transaction: Transaction): Promise<CustomerAddress | null>;
  delete(id: UUID, transaction: Transaction): Promise<void>;
  clearDefault(customerId: UUID, transaction: Transaction): Promise<void>;
}

export interface CustomerNumberRepository {
  allocateNextNumber(input: { restaurantId: UUID; prefix: string; startingNumber: number }, transaction: Transaction): Promise<string>;
}
