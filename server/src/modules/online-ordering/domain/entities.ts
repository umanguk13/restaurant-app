export type UUID = string;

export type OnlineOrderingChannelType = 'ONLINE' | 'QR';
export type OnlineOrderingChannelStatus = 'ACTIVE' | 'INACTIVE';
export type OrderingTableStatus = 'ACTIVE' | 'INACTIVE';
export type OrderingSessionStatus = 'ACTIVE' | 'CLOSED' | 'EXPIRED';

export interface BaseOnlineOrderingEntity {
  id: UUID;
  createdAt: Date;
  updatedAt: Date;
}

export interface OnlineOrderingChannel extends BaseOnlineOrderingEntity {
  restaurantId: UUID;
  outletId?: UUID | null;
  channelType: OnlineOrderingChannelType;
  code: string;
  name: string;
  description?: string | null;
  status: OnlineOrderingChannelStatus;
  publicSlug: string;
  configuration?: Record<string, unknown> | null;
}

export interface OrderingTable extends BaseOnlineOrderingEntity {
  restaurantId: UUID;
  outletId?: UUID | null;
  tableCode: string;
  displayName: string;
  seatCapacity?: number | null;
  status: OrderingTableStatus;
  qrToken: string;
  notes?: string | null;
}

export interface OrderingSession extends BaseOnlineOrderingEntity {
  restaurantId: UUID;
  outletId?: UUID | null;
  channelId: UUID;
  tableId?: UUID | null;
  sessionToken: string;
  status: OrderingSessionStatus;
  guestName?: string | null;
  guestPhone?: string | null;
  partySize?: number | null;
  expiresAt?: Date | null;
  closedAt?: Date | null;
  metadata?: Record<string, unknown> | null;
}

export interface OnlineOrderingChannelCreateInput {
  restaurantId: UUID;
  outletId?: UUID | null;
  channelType: OnlineOrderingChannelType;
  code: string;
  name: string;
  description?: string | null;
  status?: OnlineOrderingChannelStatus;
  publicSlug?: string;
  configuration?: Record<string, unknown> | null;
}

export interface OnlineOrderingChannelUpdateInput {
  outletId?: UUID | null;
  channelType?: OnlineOrderingChannelType;
  code?: string;
  name?: string;
  description?: string | null;
  status?: OnlineOrderingChannelStatus;
  publicSlug?: string;
  configuration?: Record<string, unknown> | null;
}

export interface OrderingTableCreateInput {
  restaurantId: UUID;
  outletId?: UUID | null;
  tableCode: string;
  displayName: string;
  seatCapacity?: number | null;
  status?: OrderingTableStatus;
  qrToken?: string;
  notes?: string | null;
}

export interface OrderingTableUpdateInput {
  outletId?: UUID | null;
  tableCode?: string;
  displayName?: string;
  seatCapacity?: number | null;
  status?: OrderingTableStatus;
  qrToken?: string;
  notes?: string | null;
}

export interface OrderingSessionCreateInput {
  restaurantId: UUID;
  outletId?: UUID | null;
  channelId: UUID;
  tableId?: UUID | null;
  sessionToken?: string;
  status?: OrderingSessionStatus;
  guestName?: string | null;
  guestPhone?: string | null;
  partySize?: number | null;
  expiresAt?: Date | null;
  metadata?: Record<string, unknown> | null;
}

export interface OrderingSessionUpdateInput {
  outletId?: UUID | null;
  channelId?: UUID;
  tableId?: UUID | null;
  status?: OrderingSessionStatus;
  guestName?: string | null;
  guestPhone?: string | null;
  partySize?: number | null;
  expiresAt?: Date | null;
  closedAt?: Date | null;
  metadata?: Record<string, unknown> | null;
}

export interface OrderingSessionContext {
  session: OrderingSession;
  channel: OnlineOrderingChannel;
  table?: OrderingTable | null;
}

export interface PagedResult<T> {
  data: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface PaginationQuery {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  restaurantId?: UUID;
  outletId?: UUID;
  channelType?: OnlineOrderingChannelType | string;
  status?: OnlineOrderingChannelStatus | OrderingTableStatus | OrderingSessionStatus | string;
}
