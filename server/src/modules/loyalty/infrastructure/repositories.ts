import { Op, QueryTypes, Transaction } from 'sequelize';
import { LoyaltyAccount, LoyaltyListQuery, LoyaltyProgram, LoyaltyReward, LoyaltyTransaction, ProgramInput, RewardInput, UUID } from '../domain/entities';
import { LoyaltyAccountNumberRepository, LoyaltyAccountRepository, LoyaltyProgramRepository, LoyaltyRewardRepository, LoyaltyTransactionRepository } from '../domain/repositories';
import { LoyaltyAccountModel, LoyaltyProgramModel, LoyaltyRewardModel, LoyaltyTransactionModel } from './models';
import { mapAccount, mapProgram, mapReward, mapTransaction } from './mappers';

function page(page = 1, pageSize = 20, total = 0) { const safePage = Math.max(1, page); const safeSize = Math.min(100, Math.max(1, pageSize)); return { page: safePage, pageSize: safeSize, total, totalPages: Math.max(1, Math.ceil(total / safeSize)) }; }
function sort(value?: string): string { return ({ createdAt: 'createdAt', updatedAt: 'updatedAt', name: 'name', status: 'status', accountNumber: 'accountNumber', pointsBalance: 'pointsBalance' } as Record<string, string>)[value ?? ''] ?? 'createdAt'; }
function whereBase(restaurantId: UUID, query: LoyaltyListQuery): Record<PropertyKey, unknown> { const where: Record<PropertyKey, unknown> = { restaurantId }; if (query.status) where.status = query.status; if (query.customerId) where.customerId = query.customerId; if (query.accountNumber) where.accountNumber = query.accountNumber; if (query.search) where[Op.or] = [{ name: { [Op.iLike]: `%${query.search}%` } }, { accountNumber: { [Op.iLike]: `%${query.search}%` } }]; return where; }

export class SequelizeLoyaltyProgramRepository implements LoyaltyProgramRepository {
  async findById(id: UUID, transaction?: Transaction | null) { const row = await LoyaltyProgramModel.findByPk(id, { transaction: transaction ?? undefined }); return row ? mapProgram(row) : null; }
  async findActiveByRestaurant(restaurantId: UUID, transaction?: Transaction | null) { const row = await LoyaltyProgramModel.findOne({ where: { restaurantId, status: 'ACTIVE' }, transaction: transaction ?? undefined }); return row ? mapProgram(row) : null; }
  async list(restaurantId: UUID, query: LoyaltyListQuery) { const p = query.page ?? 1; const s = query.pageSize ?? 20; const result = await LoyaltyProgramModel.findAndCountAll({ where: whereBase(restaurantId, query), limit: s, offset: (p - 1) * s, order: [[sort(query.sortBy), query.sortOrder ?? 'desc']] }); return { data: result.rows.map(mapProgram), pagination: page(p, s, result.count) }; }
  async create(input: ProgramInput & { organizationId: UUID; workspaceId: UUID; restaurantId: UUID }, transaction: Transaction) { const row = await LoyaltyProgramModel.create(input as never, { transaction }); return mapProgram(row); }
  async update(id: UUID, input: Partial<ProgramInput>, transaction: Transaction) { const row = await LoyaltyProgramModel.findByPk(id, { transaction }); if (!row) return null; await row.update(input as never, { transaction }); return mapProgram(row); }
}

export class SequelizeLoyaltyAccountRepository implements LoyaltyAccountRepository {
  async findById(id: UUID, transaction?: Transaction | null) { const row = await LoyaltyAccountModel.findByPk(id, { transaction: transaction ?? undefined, lock: transaction ? transaction.LOCK.UPDATE : undefined }); return row ? mapAccount(row) : null; }
  async findByCustomerAndProgram(customerId: UUID, loyaltyProgramId: UUID, transaction?: Transaction | null) { const row = await LoyaltyAccountModel.findOne({ where: { customerId, loyaltyProgramId }, transaction: transaction ?? undefined }); return row ? mapAccount(row) : null; }
  async list(restaurantId: UUID, query: LoyaltyListQuery) { const p = query.page ?? 1; const s = query.pageSize ?? 20; const result = await LoyaltyAccountModel.findAndCountAll({ where: whereBase(restaurantId, query), limit: s, offset: (p - 1) * s, order: [[sort(query.sortBy), query.sortOrder ?? 'desc']] }); return { data: result.rows.map(mapAccount), pagination: page(p, s, result.count) }; }
  async create(input: { organizationId: UUID; workspaceId: UUID; restaurantId: UUID; customerId: UUID; loyaltyProgramId: UUID; accountNumber: string }, transaction: Transaction) { const row = await LoyaltyAccountModel.create(input as never, { transaction }); return mapAccount(row); }
  async update(id: UUID, input: Partial<Pick<LoyaltyAccount, 'status' | 'pointsBalance' | 'lifetimeEarnedPoints' | 'lifetimeRedeemedPoints'>>, transaction: Transaction) { const row = await LoyaltyAccountModel.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE }); if (!row) return null; await row.update(input as never, { transaction }); return mapAccount(row); }
}

export class SequelizeLoyaltyTransactionRepository implements LoyaltyTransactionRepository {
  async create(input: Omit<LoyaltyTransaction, 'id' | 'createdAt'>, transaction: Transaction) { const row = await LoyaltyTransactionModel.create(input as never, { transaction }); return mapTransaction(row); }
  async findById(id: UUID, transaction?: Transaction | null) { const row = await LoyaltyTransactionModel.findByPk(id, { transaction: transaction ?? undefined }); return row ? mapTransaction(row) : null; }
  async findReversal(originalId: UUID, transaction?: Transaction | null) { const row = await LoyaltyTransactionModel.findOne({ where: { type: 'REVERSAL', referenceId: originalId }, transaction: transaction ?? undefined }); return row ? mapTransaction(row) : null; }
  async findOrderEarn(loyaltyAccountId: UUID, orderId: UUID, transaction?: Transaction | null) { const row = await LoyaltyTransactionModel.findOne({ where: { loyaltyAccountId, referenceType: 'ORDER', referenceId: orderId, type: 'EARN' }, transaction: transaction ?? undefined }); return row ? mapTransaction(row) : null; }
  async listByAccount(accountId: UUID, query: LoyaltyListQuery) { const p = query.page ?? 1; const s = query.pageSize ?? 20; const where: any = { loyaltyAccountId: accountId }; const raw = query as LoyaltyListQuery & { type?: string; referenceType?: string; referenceId?: string }; if (raw.type) where.type = raw.type; if (raw.referenceType) where.referenceType = raw.referenceType; if (raw.referenceId) where.referenceId = raw.referenceId; const result = await LoyaltyTransactionModel.findAndCountAll({ where, limit: s, offset: (p - 1) * s, order: [['createdAt', query.sortOrder ?? 'desc']] }); return { data: result.rows.map(mapTransaction), pagination: page(p, s, result.count) }; }
}

export class SequelizeLoyaltyRewardRepository implements LoyaltyRewardRepository {
  async findById(id: UUID, transaction?: Transaction | null) { const row = await LoyaltyRewardModel.findByPk(id, { transaction: transaction ?? undefined }); return row ? mapReward(row) : null; }
  async list(restaurantId: UUID, query: LoyaltyListQuery) { const p = query.page ?? 1; const s = query.pageSize ?? 20; const result = await LoyaltyRewardModel.findAndCountAll({ where: whereBase(restaurantId, query), limit: s, offset: (p - 1) * s, order: [['createdAt', 'DESC']] }); return { data: result.rows.map(mapReward), pagination: page(p, s, result.count) }; }
  async create(input: RewardInput & { organizationId: UUID; workspaceId: UUID; restaurantId: UUID }, transaction: Transaction) { const row = await LoyaltyRewardModel.create(input as never, { transaction }); return mapReward(row); }
  async update(id: UUID, input: Partial<RewardInput>, transaction: Transaction) { const row = await LoyaltyRewardModel.findByPk(id, { transaction }); if (!row) return null; await row.update(input as never, { transaction }); return mapReward(row); }
}

export class SequelizeLoyaltyAccountNumberRepository implements LoyaltyAccountNumberRepository {
  async allocateNextNumber(input: { restaurantId: UUID; prefix: string; startingNumber: number }, transaction: Transaction) { const rows = await LoyaltyAccountModel.sequelize!.query(`INSERT INTO loyalty_account_counters (restaurant_id, prefix, starting_number, current_number, created_at, updated_at) VALUES (:restaurantId, :prefix, :startingNumber, :startingNumber, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT (restaurant_id) DO UPDATE SET current_number = loyalty_account_counters.current_number + 1, prefix = EXCLUDED.prefix, starting_number = EXCLUDED.starting_number, updated_at = CURRENT_TIMESTAMP RETURNING current_number`, { replacements: input, transaction, type: QueryTypes.SELECT }) as Array<{ current_number: number }>; return `${input.prefix}${String(rows[0].current_number).padStart(6, '0')}`; }
}
