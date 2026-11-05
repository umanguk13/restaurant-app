import { AppError } from '../../../shared/errors/app-error';
import { Outlet, Restaurant } from '../../tenancy/domain/entities';
import { OutletRepository, RestaurantRepository } from '../../tenancy/domain/repositories';
import { OutletSettings, RestaurantSettings } from '../../restaurant-admin/domain/entities';
import { OutletSettingsRepository, RestaurantSettingsRepository } from '../../restaurant-admin/domain/repositories';
import { OnlineOrderingChannel, OnlineOrderingChannelCreateInput, OnlineOrderingChannelUpdateInput, OrderingSession, OrderingSessionCreateInput, OrderingSessionUpdateInput, OrderingTable, OrderingTableCreateInput, OrderingTableUpdateInput, PaginationQuery } from '../domain/entities';
import { OnlineOrderingChannelRepository, OrderingSessionRepository, OrderingTableRepository } from '../domain/repositories';
import { SettingsRepository } from '../../settings/domain/repositories';

function throwValidation(message: string, details?: Record<string, string[]>): never {
  throw new AppError('VALIDATION_ERROR', message, 400, details ?? {});
}

function ensureChannelEnabled(channel: OnlineOrderingChannel, restaurantSettings: RestaurantSettings | null, outletSettings: OutletSettings | null, availabilityRestricted: boolean): void {
  const online = restaurantSettings?.onlineOrderingConfiguration ?? null;
  const qr = outletSettings?.qrConfiguration ?? restaurantSettings?.qrConfiguration ?? null;
  if (channel.status !== 'ACTIVE') {
    throwValidation('Channel is inactive.', { channelId: ['Channel is inactive.'] });
  }

  if (availabilityRestricted) {
    throwValidation('Ordering is disabled by a scope-level feature availability restriction.', { channelType: ['Ordering is disabled at this scope or an ancestor scope.'] });
  }

  if (channel.channelType === 'ONLINE' && !(online?.enabled && online?.acceptOrders)) {
    throwValidation('Online ordering is not enabled for this restaurant.', { channelType: ['Online ordering is disabled.'] });
  }

  if (channel.channelType === 'QR' && !(qr?.qrOrderingEnabled || qr?.tableOrderingEnabled)) {
    throwValidation('QR ordering is not enabled for this restaurant or outlet.', { channelType: ['QR ordering is disabled.'] });
  }
}

async function resolveScopeSettings(restaurantSettingsRepository: RestaurantSettingsRepository, outletSettingsRepository: OutletSettingsRepository, restaurantId: string, outletId?: string | null) {
  const restaurantSettings = await restaurantSettingsRepository.findByRestaurantId(restaurantId);
  const outletSettings = outletId ? await outletSettingsRepository.findByOutletId(outletId) : null;
  return { restaurantSettings, outletSettings };
}

export interface OnlineOrderingUseCaseDependencies {
  channels: OnlineOrderingChannelRepository;
  tables: OrderingTableRepository;
  sessions: OrderingSessionRepository;
  restaurants: RestaurantRepository;
  outlets: OutletRepository;
  restaurantSettings: RestaurantSettingsRepository;
  outletSettings: OutletSettingsRepository;
  settings?: Pick<SettingsRepository, 'find'>;
  resolveFeatureScopes?: (restaurantId: string, outletId?: string | null) => Promise<Array<{ scopeType: 'ORGANIZATION' | 'WORKSPACE' | 'RESTAURANT' | 'OUTLET'; scopeId: string }>>;
}

export function createOnlineOrderingUseCases(dependencies: OnlineOrderingUseCaseDependencies) {
  async function assertRestaurant(restaurantId: string): Promise<Restaurant> {
    const restaurant = await dependencies.restaurants.findById(restaurantId);
    if (!restaurant) throwValidation('Restaurant not found.', { restaurantId: ['Restaurant not found.'] });
    return restaurant;
  }

  async function assertOutlet(outletId: string): Promise<Outlet> {
    const outlet = await dependencies.outlets.findById(outletId);
    if (!outlet) throwValidation('Outlet not found.', { outletId: ['Outlet not found.'] });
    return outlet;
  }

  async function assertTableScope(tableId: string, restaurantId: string, outletId?: string | null): Promise<void> {
    const table = await dependencies.tables.findById(tableId);
    if (!table) throwValidation('Table not found.', { tableId: ['Table not found.'] });
    if (table.restaurantId !== restaurantId) throwValidation('Table does not belong to the selected restaurant.', { tableId: ['Table does not belong to the selected restaurant.'] });
    if ((table.outletId ?? null) !== (outletId ?? null)) throwValidation('Table does not belong to the selected outlet.', { tableId: ['Table does not belong to the selected outlet.'] });
    if (table.status !== 'ACTIVE') throwValidation('Table is inactive.', { tableId: ['Table is inactive.'] });
  }

  async function assertChannelEnabled(channel: OnlineOrderingChannel): Promise<void> {
    const { restaurantSettings, outletSettings } = await resolveScopeSettings(dependencies.restaurantSettings, dependencies.outletSettings, channel.restaurantId, channel.outletId ?? null);
    const key = channel.channelType === 'ONLINE' ? 'features.onlineOrderingEnabled' : 'features.qrOrderingEnabled';
    const scopes = dependencies.resolveFeatureScopes
      ? await dependencies.resolveFeatureScopes(channel.restaurantId, channel.outletId ?? null)
      : [
          { scopeType: 'RESTAURANT' as const, scopeId: channel.restaurantId },
          ...(channel.outletId ? [{ scopeType: 'OUTLET' as const, scopeId: channel.outletId }] : []),
        ];
    const availability = dependencies.settings
      ? await Promise.all(scopes.map((scope) => dependencies.settings?.find(scope.scopeType, scope.scopeId, key)))
      : [];
    const availabilityRestricted = availability.some((setting) => setting?.value === false);
    ensureChannelEnabled(channel, restaurantSettings, outletSettings, availabilityRestricted);
  }

  async function assertSessionChannelEnabled(session: OrderingSession): Promise<void> {
    const channel = await dependencies.channels.findById(session.channelId);
    if (!channel) throwValidation('Channel not found.', { channelId: ['Channel not found.'] });
    await assertChannelEnabled(channel);
  }

  async function assertSessionUsable(session: OrderingSession): Promise<void> {
    if (session.status !== 'ACTIVE') {
      throwValidation('Session is not active.', { sessionToken: ['Session is not active.'] });
    }

    if (session.expiresAt && new Date(session.expiresAt).getTime() <= Date.now()) {
      await dependencies.sessions.update(session.id, { status: 'EXPIRED', closedAt: new Date() });
      throwValidation('Session has expired.', { sessionToken: ['Session has expired.'] });
    }
  }

  return {
    listChannels: (query: PaginationQuery) => dependencies.channels.list(query),
    getChannel: (id: string) => dependencies.channels.findById(id),
    getChannelByPublicSlug: (publicSlug: string) => dependencies.channels.findByPublicSlug(publicSlug),
    createChannel: async (input: OnlineOrderingChannelCreateInput) => {
      await assertRestaurant(input.restaurantId);
      if (input.outletId) await assertOutlet(input.outletId);
      const channel = await dependencies.channels.create(input);
      return channel;
    },
    updateChannel: async (id: string, input: OnlineOrderingChannelUpdateInput) => {
      const current = await dependencies.channels.findById(id);
      if (!current) throwValidation('Channel not found.', { id: ['Channel not found.'] });
      if (input.outletId) await assertOutlet(input.outletId);
      const channel = await dependencies.channels.update(id, input);
      if (!channel) throwValidation('Channel not found.', { id: ['Channel not found.'] });
      return channel;
    },
    listTables: (query: PaginationQuery) => dependencies.tables.list(query),
    getTable: (id: string) => dependencies.tables.findById(id),
    getTableByQrToken: (qrToken: string) => dependencies.tables.findByQrToken(qrToken),
    createTable: async (input: OrderingTableCreateInput) => {
      await assertRestaurant(input.restaurantId);
      if (input.outletId) await assertOutlet(input.outletId);
      const table = await dependencies.tables.create(input);
      return table;
    },
    updateTable: async (id: string, input: OrderingTableUpdateInput) => {
      const current = await dependencies.tables.findById(id);
      if (!current) throwValidation('Table not found.', { id: ['Table not found.'] });
      if (input.outletId) await assertOutlet(input.outletId);
      const table = await dependencies.tables.update(id, input);
      if (!table) throwValidation('Table not found.', { id: ['Table not found.'] });
      return table;
    },
    listSessions: (query: PaginationQuery) => dependencies.sessions.list(query),
    getSession: (id: string) => dependencies.sessions.findById(id),
    getSessionByToken: async (sessionToken: string) => dependencies.sessions.findByToken(sessionToken),
    createSession: async (input: OrderingSessionCreateInput) => {
      const channel = await dependencies.channels.findById(input.channelId);
      if (!channel) throwValidation('Channel not found.', { channelId: ['Channel not found.'] });
      await assertRestaurant(input.restaurantId);
      if (input.outletId) await assertOutlet(input.outletId);
      if (input.tableId) await assertTableScope(input.tableId, input.restaurantId, input.outletId ?? null);
      await assertChannelEnabled(channel);
      const session = await dependencies.sessions.create(input);
      return session;
    },
    closeSession: async (id: string) => {
      const current = await dependencies.sessions.findById(id);
      if (!current) throwValidation('Session not found.', { id: ['Session not found.'] });
      const session = await dependencies.sessions.update(id, { status: 'CLOSED', closedAt: new Date() });
      if (!session) throwValidation('Session not found.', { id: ['Session not found.'] });
      return session;
    },
    buildSessionContext: async (sessionToken: string) => {
      const session = await dependencies.sessions.findByToken(sessionToken);
      if (!session) throwValidation('Session not found.', { sessionToken: ['Session not found.'] });
      await assertSessionUsable(session);
      const channel = await dependencies.channels.findById(session.channelId);
      if (!channel) throwValidation('Channel not found.', { channelId: ['Channel not found.'] });
      await assertSessionChannelEnabled(session);
      const table = session.tableId ? await dependencies.tables.findById(session.tableId) : null;
      return { session, channel, table };
    },
  };
}
