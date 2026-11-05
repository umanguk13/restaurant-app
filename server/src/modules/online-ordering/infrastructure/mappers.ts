import { OnlineOrderingChannel, OrderingSession, OrderingTable } from '../domain/entities';
import { OnlineOrderingChannelModel, OrderingSessionModel, OrderingTableModel } from './models';

export function mapOnlineOrderingChannel(model: OnlineOrderingChannelModel): OnlineOrderingChannel {
  return {
    id: model.id,
    restaurantId: model.restaurantId,
    outletId: model.outletId,
    channelType: model.channelType,
    code: model.code,
    name: model.name,
    description: model.description,
    status: model.status,
    publicSlug: model.publicSlug,
    configuration: model.configuration,
    createdAt: model.createdAt,
    updatedAt: model.updatedAt,
  };
}

export function mapOrderingTable(model: OrderingTableModel): OrderingTable {
  return {
    id: model.id,
    restaurantId: model.restaurantId,
    outletId: model.outletId,
    tableCode: model.tableCode,
    displayName: model.displayName,
    seatCapacity: model.seatCapacity,
    status: model.status,
    qrToken: model.qrToken,
    notes: model.notes,
    createdAt: model.createdAt,
    updatedAt: model.updatedAt,
  };
}

export function mapOrderingSession(model: OrderingSessionModel): OrderingSession {
  return {
    id: model.id,
    restaurantId: model.restaurantId,
    outletId: model.outletId,
    channelId: model.channelId,
    tableId: model.tableId,
    sessionToken: model.sessionToken,
    status: model.status,
    guestName: model.guestName,
    guestPhone: model.guestPhone,
    partySize: model.partySize,
    expiresAt: model.expiresAt,
    closedAt: model.closedAt,
    metadata: model.metadata,
    createdAt: model.createdAt,
    updatedAt: model.updatedAt,
  };
}
