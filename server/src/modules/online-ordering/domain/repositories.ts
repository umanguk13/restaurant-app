import { Transaction } from 'sequelize';
import {
  OnlineOrderingChannel,
  OnlineOrderingChannelCreateInput,
  OnlineOrderingChannelUpdateInput,
  OrderingSession,
  OrderingSessionCreateInput,
  OrderingSessionUpdateInput,
  OrderingTable,
  OrderingTableCreateInput,
  OrderingTableUpdateInput,
  PaginationQuery,
  PagedResult,
  UUID,
} from './entities';

export interface OnlineOrderingChannelRepository {
  findById(id: UUID, transaction?: Transaction | null): Promise<OnlineOrderingChannel | null>;
  findByCode(restaurantId: UUID, code: string, transaction?: Transaction | null): Promise<OnlineOrderingChannel | null>;
  findByPublicSlug(publicSlug: string, transaction?: Transaction | null): Promise<OnlineOrderingChannel | null>;
  list(query: PaginationQuery): Promise<PagedResult<OnlineOrderingChannel>>;
  create(input: OnlineOrderingChannelCreateInput, transaction?: Transaction | null): Promise<OnlineOrderingChannel>;
  update(id: UUID, input: OnlineOrderingChannelUpdateInput, transaction?: Transaction | null): Promise<OnlineOrderingChannel | null>;
}

export interface OrderingTableRepository {
  findById(id: UUID, transaction?: Transaction | null): Promise<OrderingTable | null>;
  findByCode(restaurantId: UUID, outletId: UUID | null, tableCode: string, transaction?: Transaction | null): Promise<OrderingTable | null>;
  findByQrToken(qrToken: string, transaction?: Transaction | null): Promise<OrderingTable | null>;
  list(query: PaginationQuery): Promise<PagedResult<OrderingTable>>;
  create(input: OrderingTableCreateInput, transaction?: Transaction | null): Promise<OrderingTable>;
  update(id: UUID, input: OrderingTableUpdateInput, transaction?: Transaction | null): Promise<OrderingTable | null>;
}

export interface OrderingSessionRepository {
  findById(id: UUID, transaction?: Transaction | null): Promise<OrderingSession | null>;
  findByToken(sessionToken: string, transaction?: Transaction | null): Promise<OrderingSession | null>;
  list(query: PaginationQuery): Promise<PagedResult<OrderingSession>>;
  create(input: OrderingSessionCreateInput, transaction?: Transaction | null): Promise<OrderingSession>;
  update(id: UUID, input: OrderingSessionUpdateInput, transaction?: Transaction | null): Promise<OrderingSession | null>;
}
