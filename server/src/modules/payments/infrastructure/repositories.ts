import { Transaction, Op, FindOptions, QueryTypes, WhereOptions } from 'sequelize';
import { PaymentAllocationModel, PaymentIdempotencyKeyModel, PaymentModel, PaymentNumberCounterModel, PaymentStatusHistoryModel, RefundModel, RefundNumberCounterModel } from './models';
import { CreatePaymentInput, CreateRefundInput, ListPaymentsQuery, ListRefundsQuery, Payment, PaymentAllocation, PaymentIdempotencyRecord, PaymentNumberCounterInput, PaymentPagedResult, PaymentStatusHistory, Refund, UUID, PaymentStatus, UpdatePaymentInput } from '../domain/entities';
import { PaymentAllocationRepository, PaymentIdempotencyRepository, PaymentNumberCounterRepository, PaymentRepository, PaymentStatusHistoryRepository, RefundRepository } from '../domain/repositories';

function toPayment(record: PaymentModel): Payment { return record.get({ plain: true }) as never; }
function toPaymentStatusHistory(record: PaymentStatusHistoryModel): PaymentStatusHistory { return record.get({ plain: true }) as never; }
function toPaymentAllocation(record: PaymentAllocationModel): PaymentAllocation { return record.get({ plain: true }) as never; }
function toRefund(record: RefundModel): Refund { return record.get({ plain: true }) as never; }
function toIdempotency(record: PaymentIdempotencyKeyModel): PaymentIdempotencyRecord { return record.get({ plain: true }) as never; }

function buildPagination(page = 1, pageSize = 20): { limit: number; offset: number; page: number; pageSize: number } { const safePage = Math.max(1, page); const safePageSize = Math.max(1, Math.min(100, pageSize)); return { limit: safePageSize, offset: (safePage - 1) * safePageSize, page: safePage, pageSize: safePageSize }; }

function buildPaymentWhere(query: ListPaymentsQuery): Record<string, unknown> {
  const where: Record<string, unknown> = {};
  if (query.restaurantId) where.restaurantId = query.restaurantId;
  if (query.outletId) where.outletId = query.outletId;
  if (query.orderId) where.orderId = query.orderId;
  if (query.status) where.status = query.status;
  if (query.paymentMethod) where.paymentMethod = query.paymentMethod;
  if (query.fromDate || query.toDate) where.createdAt = { ...(query.fromDate ? { [Op.gte]: new Date(query.fromDate) } : {}), ...(query.toDate ? { [Op.lte]: new Date(query.toDate) } : {}) };
  if (query.search) (where as any)[Op.or] = [{ paymentNumber: { [Op.iLike]: `%${query.search}%` } }, { reference: { [Op.iLike]: `%${query.search}%` } }];
  return where;
}

function buildRefundWhere(query: ListRefundsQuery): Record<string, unknown> {
  const where: Record<string, unknown> = {};
  if (query.restaurantId) where.restaurantId = query.restaurantId;
  if (query.outletId) where.outletId = query.outletId;
  if (query.orderId) where.orderId = query.orderId;
  if (query.paymentId) where.paymentId = query.paymentId;
  if (query.status) where.status = query.status;
  if (query.fromDate || query.toDate) where.createdAt = { ...(query.fromDate ? { [Op.gte]: new Date(query.fromDate) } : {}), ...(query.toDate ? { [Op.lte]: new Date(query.toDate) } : {}) };
  if (query.search) (where as any)[Op.or] = [{ refundNumber: { [Op.iLike]: `%${query.search}%` } }, { reason: { [Op.iLike]: `%${query.search}%` } }];
  return where;
}

export class SequelizePaymentRepository implements PaymentRepository {
  async findById(id: UUID, transaction?: Transaction | null): Promise<Payment | null> { const record = await PaymentModel.findByPk(id, { transaction: transaction ?? undefined, ...(transaction ? { lock: transaction.LOCK.UPDATE } : {}) }); return record ? toPayment(record) : null; }
  async findByNumber(restaurantId: UUID, paymentNumber: string, transaction?: Transaction | null): Promise<Payment | null> { const record = await PaymentModel.findOne({ where: { restaurantId, paymentNumber }, transaction: transaction ?? undefined }); return record ? toPayment(record) : null; }
  async list(query: ListPaymentsQuery): Promise<PaymentPagedResult<Payment>> { const { page, pageSize, limit, offset } = buildPagination(query.page, query.pageSize); const sortOrder = query.sortOrder ?? 'desc'; const result = await PaymentModel.findAndCountAll({ where: buildPaymentWhere(query), limit, offset, order: [[query.sortBy ?? 'createdAt', sortOrder], ['id', sortOrder]], }); return { data: result.rows.map(toPayment), pagination: { page, pageSize, total: result.count, totalPages: Math.max(1, Math.ceil(result.count / pageSize)) } }; }
  async listByOrder(orderId: UUID, transaction?: Transaction | null): Promise<Payment[]> { const records = await PaymentModel.findAll({ where: { orderId }, order: [['id', 'ASC']], transaction: transaction ?? undefined, ...(transaction ? { lock: transaction.LOCK.UPDATE } : {}) }); return records.map(toPayment); }
  async create(input: CreatePaymentInput & { paymentNumber: string; status: PaymentStatus; totalAmount: string; receivedAmount: string; changeAmount: string; createdByUserId: UUID; updatedByUserId: UUID; }, transaction: Transaction): Promise<Payment> { const { idempotencyKey: _idempotencyKey, ...modelInput } = input as CreatePaymentInput & { paymentNumber: string; status: PaymentStatus; totalAmount: string; receivedAmount: string; changeAmount: string; createdByUserId: UUID; updatedByUserId: UUID; idempotencyKey?: string | null; }; const record = await PaymentModel.create({ ...modelInput, tipAmount: modelInput.tipAmount ?? '0.00', reference: modelInput.reference ?? null, notes: modelInput.notes ?? null, processedAt: null }, { transaction }); return toPayment(record); }
  async update(id: UUID, input: Partial<UpdatePaymentInput> & Partial<{ status: PaymentStatus; totalAmount: string; receivedAmount: string; changeAmount: string; processedAt: Date | null; updatedByUserId: UUID; }>, transaction: Transaction): Promise<Payment | null> { const current = await PaymentModel.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE }); if (!current) return null; await current.update(input as never, { transaction }); return toPayment(current); }
}

export class SequelizePaymentStatusHistoryRepository implements PaymentStatusHistoryRepository {
  async create(input: Omit<PaymentStatusHistory, 'id' | 'createdAt'>, transaction: Transaction): Promise<PaymentStatusHistory> { const record = await PaymentStatusHistoryModel.create(input as never, { transaction }); return toPaymentStatusHistory(record); }
  async listByPayment(paymentId: UUID, transaction?: Transaction | null): Promise<PaymentStatusHistory[]> { const records = await PaymentStatusHistoryModel.findAll({ where: { paymentId }, order: [['createdAt', 'ASC']], transaction: transaction ?? undefined }); return records.map(toPaymentStatusHistory); }
}

export class SequelizePaymentAllocationRepository implements PaymentAllocationRepository {
  async createMany(items: Array<Omit<PaymentAllocation, 'id' | 'createdAt'>>, transaction: Transaction): Promise<PaymentAllocation[]> { const records = await PaymentAllocationModel.bulkCreate(items as never[], { transaction, returning: true }); return records.map(toPaymentAllocation); }
  async listByPayment(paymentId: UUID, transaction?: Transaction | null): Promise<PaymentAllocation[]> { const records = await PaymentAllocationModel.findAll({ where: { paymentId }, order: [['createdAt', 'ASC']], transaction: transaction ?? undefined }); return records.map(toPaymentAllocation); }
}

export class SequelizeRefundRepository implements RefundRepository {
  async findById(id: UUID, transaction?: Transaction | null): Promise<Refund | null> { const record = await RefundModel.findByPk(id, { transaction: transaction ?? undefined, ...(transaction ? { lock: transaction.LOCK.UPDATE } : {}) }); return record ? toRefund(record) : null; }
  async findByNumber(restaurantId: UUID, refundNumber: string, transaction?: Transaction | null): Promise<Refund | null> { const record = await RefundModel.findOne({ where: { restaurantId, refundNumber }, transaction: transaction ?? undefined }); return record ? toRefund(record) : null; }
  async list(query: ListRefundsQuery): Promise<PaymentPagedResult<Refund>> { const { page, pageSize, limit, offset } = buildPagination(query.page, query.pageSize); const sortOrder = query.sortOrder ?? 'desc'; const result = await RefundModel.findAndCountAll({ where: buildRefundWhere(query), limit, offset, order: [[query.sortBy ?? 'createdAt', sortOrder], ['id', sortOrder]], }); return { data: result.rows.map(toRefund), pagination: { page, pageSize, total: result.count, totalPages: Math.max(1, Math.ceil(result.count / pageSize)) } }; }
  async listByPayment(paymentId: UUID, transaction?: Transaction | null): Promise<Refund[]> { const records = await RefundModel.findAll({ where: { paymentId }, order: [['id', 'ASC']], transaction: transaction ?? undefined, ...(transaction ? { lock: transaction.LOCK.UPDATE } : {}) }); return records.map(toRefund); }
  async create(input: CreateRefundInput & { refundNumber: string; status: 'PENDING' | 'PROCESSED' | 'FAILED' | 'CANCELLED'; processedAt?: Date | null; createdByUserId: UUID; }, transaction: Transaction): Promise<Refund> { const { idempotencyKey: _idempotencyKey, ...modelInput } = input as CreateRefundInput & { refundNumber: string; status: 'PENDING' | 'PROCESSED' | 'FAILED' | 'CANCELLED'; processedAt?: Date | null; createdByUserId: UUID; idempotencyKey?: string | null; }; const record = await RefundModel.create({ ...modelInput, processedAt: modelInput.processedAt ?? null, reference: modelInput.reference ?? null }, { transaction }); return toRefund(record); }
  async update(id: UUID, input: Partial<Refund> & Partial<{ status: string; processedAt: Date | null; }>, transaction: Transaction): Promise<Refund | null> { const current = await RefundModel.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE }); if (!current) return null; await current.update(input as never, { transaction }); return toRefund(current); }
}

export class SequelizePaymentNumberCounterRepository implements PaymentNumberCounterRepository {
  constructor(private readonly model: typeof PaymentNumberCounterModel = PaymentNumberCounterModel) {}
  async allocateNextNumber(input: PaymentNumberCounterInput, transaction: Transaction): Promise<number> {
    const result = await this.model.sequelize!.query(
      `INSERT INTO payment_number_counters (restaurant_id, outlet_id, reset_frequency, period_key, prefix, starting_number, current_number, "createdAt", "updatedAt")
       VALUES (:restaurantId, :outletId, :resetFrequency, :periodKey, :prefix, :startingNumber, :startingNumber, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       ON CONFLICT (restaurant_id, outlet_id, reset_frequency, period_key)
       DO UPDATE SET current_number = payment_number_counters.current_number + 1, prefix = EXCLUDED.prefix, starting_number = EXCLUDED.starting_number, "updatedAt" = CURRENT_TIMESTAMP
       RETURNING current_number;`,
      {
        replacements: {
          restaurantId: input.restaurantId,
          outletId: input.outletId ?? null,
          resetFrequency: input.resetFrequency,
          periodKey: input.periodKey,
          prefix: input.prefix,
          startingNumber: input.startingNumber,
        },
        transaction,
        type: QueryTypes.SELECT,
      },
    ) as unknown as Array<{ current_number: number }>;
    return Number(result[0]?.current_number ?? input.startingNumber);
  }
}

export class SequelizeRefundNumberCounterRepository extends SequelizePaymentNumberCounterRepository {
  constructor() { super(RefundNumberCounterModel as never); }
}

export class SequelizePaymentIdempotencyRepository implements PaymentIdempotencyRepository {
  async findByKey(input: { restaurantId: UUID; outletId?: UUID | null; idempotencyKey: string }, transaction?: Transaction | null): Promise<PaymentIdempotencyRecord | null> { const record = await PaymentIdempotencyKeyModel.findOne({ where: { restaurantId: input.restaurantId, outletId: input.outletId ?? null, idempotencyKey: input.idempotencyKey }, transaction: transaction ?? undefined }); return record ? toIdempotency(record) : null; }
  async create(input: { restaurantId: UUID; outletId?: UUID | null; idempotencyKey: string; requestHash: string }, transaction: Transaction): Promise<PaymentIdempotencyRecord> { const record = await PaymentIdempotencyKeyModel.create({ ...input, outletId: input.outletId ?? null, responsePayload: null, paymentId: null, refundId: null }, { transaction }); return toIdempotency(record); }
  async linkResult(input: { restaurantId: UUID; outletId?: UUID | null; idempotencyKey: string; paymentId?: UUID | null; refundId?: UUID | null; responsePayload: unknown }, transaction: Transaction): Promise<void> { await PaymentIdempotencyKeyModel.update({ responsePayload: input.responsePayload as never, paymentId: input.paymentId ?? null, refundId: input.refundId ?? null }, { where: { restaurantId: input.restaurantId, outletId: input.outletId ?? null, idempotencyKey: input.idempotencyKey }, transaction }); }
}