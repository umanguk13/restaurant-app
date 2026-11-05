import { Op, QueryTypes, Transaction } from 'sequelize';
import { Customer, CustomerAddress, CustomerAddressCreateInput, CustomerAddressUpdateInput, CustomerCreateInput, CustomerListQuery, CustomerUpdateInput, PagedResult, UUID } from '../domain/entities';
import { CustomerAddressRepository, CustomerNumberRepository, CustomerRepository } from '../domain/repositories';
import { mapCustomer, mapCustomerAddress } from './mappers';
import { CustomerAddressModel, CustomerModel } from './models';

function pagination(page = 1, pageSize = 20, total = 0) {
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(1, Math.min(100, pageSize));
  return { page: safePage, pageSize: safePageSize, total, totalPages: Math.max(1, Math.ceil(total / safePageSize)) };
}

function sortField(value: string | undefined): string {
  const allowed: Record<string, string> = { createdAt: 'createdAt', updatedAt: 'updatedAt', firstName: 'firstName', lastName: 'lastName', customerNumber: 'customerNumber' };
  return allowed[value ?? ''] ?? 'createdAt';
}

export class SequelizeCustomerRepository implements CustomerRepository {
  async findById(id: UUID, transaction?: Transaction | null): Promise<Customer | null> { const row = await CustomerModel.findByPk(id, { transaction: transaction ?? undefined }); return row ? mapCustomer(row) : null; }
  async findByNumber(restaurantId: UUID, customerNumber: string, transaction?: Transaction | null): Promise<Customer | null> { const row = await CustomerModel.findOne({ where: { restaurantId, customerNumber }, transaction: transaction ?? undefined }); return row ? mapCustomer(row) : null; }
  async list(restaurantId: UUID, query: CustomerListQuery): Promise<PagedResult<Customer>> {
    const page = query.page ?? 1; const pageSize = query.pageSize ?? 20;
    const where: Record<PropertyKey, unknown> = { restaurantId };
    if (query.phone) where.phone = query.phone.trim();
    if (query.email) where.email = query.email.trim().toLowerCase();
    if (query.status) where.status = query.status;
    if (query.createdFrom || query.createdTo) where.createdAt = { ...(query.createdFrom ? { [Op.gte]: new Date(query.createdFrom) } : {}), ...(query.createdTo ? { [Op.lte]: new Date(query.createdTo) } : {}) };
    if (query.search) {
      const searchTerms = query.search.trim().split(/\s+/).filter(Boolean);
      where[Op.and] = searchTerms.map((term) => {
        const search = `%${term}%`;
        return { [Op.or]: [{ firstName: { [Op.iLike]: search } }, { lastName: { [Op.iLike]: search } }, { displayName: { [Op.iLike]: search } }, { customerNumber: { [Op.iLike]: search } }, { phone: { [Op.iLike]: search } }, { email: { [Op.iLike]: search } }] };
      });
    }
    const result = await CustomerModel.findAndCountAll({ where, limit: Math.min(100, pageSize), offset: (page - 1) * pageSize, order: [[sortField(query.sortBy), query.sortOrder ?? 'desc'], ['id', 'ASC']] });
    return { data: result.rows.map(mapCustomer), pagination: pagination(page, pageSize, result.count) };
  }
  async create(input: CustomerCreateInput & { organizationId: UUID; workspaceId: UUID; restaurantId: UUID; customerNumber: string }, transaction: Transaction): Promise<Customer> {
    const row = await CustomerModel.create({ ...input, displayName: input.displayName ?? null, phone: input.phone ?? null, email: input.email ?? null, dateOfBirth: input.dateOfBirth ?? null, gender: input.gender ?? null, notes: input.notes ?? null, status: input.status ?? 'ACTIVE' } as never, { transaction });
    return mapCustomer(row);
  }
  async update(id: UUID, input: CustomerUpdateInput, transaction: Transaction): Promise<Customer | null> { const row = await CustomerModel.findByPk(id, { transaction }); if (!row) return null; await row.update(input as never, { transaction }); return mapCustomer(row); }
}

export class SequelizeCustomerAddressRepository implements CustomerAddressRepository {
  async findById(id: UUID, transaction?: Transaction | null): Promise<CustomerAddress | null> { const row = await CustomerAddressModel.findByPk(id, { transaction: transaction ?? undefined }); return row ? mapCustomerAddress(row) : null; }
  async listByCustomer(customerId: UUID, transaction?: Transaction | null): Promise<CustomerAddress[]> { const rows = await CustomerAddressModel.findAll({ where: { customerId }, order: [['isDefault', 'DESC'], ['createdAt', 'DESC'], ['id', 'ASC']], transaction: transaction ?? undefined }); return rows.map(mapCustomerAddress); }
  async clearDefault(customerId: UUID, transaction: Transaction): Promise<void> { await CustomerAddressModel.update({ isDefault: false }, { where: { customerId, isDefault: true }, transaction }); }
  async create(customerId: UUID, input: CustomerAddressCreateInput, transaction: Transaction): Promise<CustomerAddress> { const row = await CustomerAddressModel.create({ ...input, customerId, isDefault: input.isDefault ?? false } as never, { transaction }); return mapCustomerAddress(row); }
  async update(id: UUID, input: CustomerAddressUpdateInput, transaction: Transaction): Promise<CustomerAddress | null> { const row = await CustomerAddressModel.findByPk(id, { transaction }); if (!row) return null; await row.update(input as never, { transaction }); return mapCustomerAddress(row); }
  async delete(id: UUID, transaction: Transaction): Promise<void> { await CustomerAddressModel.destroy({ where: { id }, transaction }); }
}

export class SequelizeCustomerNumberRepository implements CustomerNumberRepository {
  async allocateNextNumber(input: { restaurantId: UUID; prefix: string; startingNumber: number }, transaction: Transaction): Promise<string> {
    const result = await CustomerModel.sequelize!.query(`INSERT INTO customer_number_counters (restaurant_id, prefix, starting_number, current_number, created_at, updated_at) VALUES (:restaurantId, :prefix, :startingNumber, :startingNumber, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT (restaurant_id) DO UPDATE SET current_number = customer_number_counters.current_number + 1, prefix = EXCLUDED.prefix, starting_number = EXCLUDED.starting_number, updated_at = CURRENT_TIMESTAMP RETURNING current_number`, { replacements: input, transaction, type: QueryTypes.SELECT }) as Array<{ current_number: number }>;
    return `${input.prefix}${String(Number(result[0].current_number)).padStart(6, '0')}`;
  }
}
