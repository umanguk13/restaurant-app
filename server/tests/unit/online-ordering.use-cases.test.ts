import { createOnlineOrderingUseCases } from '../../src/modules/online-ordering/application/use-cases';

describe('online ordering use cases', () => {
  it('denies a public ordering session when a scope-level feature restriction is disabled', async () => {
    const channels = {
      findById: jest.fn().mockResolvedValue({
        id: 'channel-1',
        restaurantId: 'restaurant-1',
        outletId: 'outlet-1',
        channelType: 'QR',
        status: 'ACTIVE',
        publicSlug: 'qr-foo',
      }),
      findByPublicSlug: jest.fn(),
      list: jest.fn(),
      findByCode: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    };
    const sessions = { create: jest.fn(), list: jest.fn(), findById: jest.fn(), findByToken: jest.fn(), update: jest.fn() };
    const useCases = createOnlineOrderingUseCases({
      channels: channels as any,
      tables: { findById: jest.fn(), list: jest.fn(), findByQrToken: jest.fn(), findByCode: jest.fn(), create: jest.fn(), update: jest.fn() } as any,
      sessions: sessions as any,
      restaurants: { findById: jest.fn().mockResolvedValue({ id: 'restaurant-1', workspaceId: 'workspace-1' }) } as any,
      outlets: { findById: jest.fn().mockResolvedValue({ id: 'outlet-1', restaurantId: 'restaurant-1' }) } as any,
      restaurantSettings: { findByRestaurantId: jest.fn().mockResolvedValue({ qrConfiguration: { qrOrderingEnabled: true, tableOrderingEnabled: true } }) } as any,
      outletSettings: { findByOutletId: jest.fn().mockResolvedValue({ qrConfiguration: { qrOrderingEnabled: true, tableOrderingEnabled: true } }) } as any,
      settings: { find: jest.fn().mockImplementation((scopeType: string) => Promise.resolve(scopeType === 'ORGANIZATION' ? { value: false } : null)) },
      resolveFeatureScopes: jest.fn().mockResolvedValue([
        { scopeType: 'ORGANIZATION', scopeId: 'organization-1' },
        { scopeType: 'WORKSPACE', scopeId: 'workspace-1' },
        { scopeType: 'RESTAURANT', scopeId: 'restaurant-1' },
        { scopeType: 'OUTLET', scopeId: 'outlet-1' },
      ]),
    });

    await expect(useCases.createSession({
      restaurantId: 'restaurant-1',
      outletId: 'outlet-1',
      channelId: 'channel-1',
    })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'Ordering is disabled by a scope-level feature availability restriction.',
    });
    expect(sessions.create).not.toHaveBeenCalled();
  });

  it('rejects expired sessions before returning session context', async () => {
    const sessions = {
      findByToken: jest.fn().mockResolvedValue({
        id: 'session-1',
        restaurantId: 'restaurant-1',
        outletId: 'outlet-1',
        channelId: 'channel-1',
        tableId: 'table-1',
        sessionToken: 'session-token-1',
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() - 1000),
        closedAt: null,
        guestName: 'Test guest',
        guestPhone: '123',
        partySize: 2,
        metadata: null,
      }),
      update: jest.fn().mockResolvedValue({
        id: 'session-1',
        status: 'EXPIRED',
      }),
      list: jest.fn(),
      create: jest.fn(),
      findById: jest.fn(),
    };

    const channels = {
      findById: jest.fn().mockResolvedValue({
        id: 'channel-1',
        restaurantId: 'restaurant-1',
        outletId: 'outlet-1',
        channelType: 'QR',
        status: 'ACTIVE',
        publicSlug: 'qr-foo',
      }),
      list: jest.fn(),
      findByPublicSlug: jest.fn(),
      findByCode: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    };

    const tables = {
      findById: jest.fn().mockResolvedValue({
        id: 'table-1',
        restaurantId: 'restaurant-1',
        outletId: 'outlet-1',
        status: 'ACTIVE',
      }),
      list: jest.fn(),
      findByQrToken: jest.fn(),
      findByCode: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    };

    const useCases = createOnlineOrderingUseCases({
      channels: channels as any,
      tables: tables as any,
      sessions: sessions as any,
      restaurants: { findById: jest.fn().mockResolvedValue({ id: 'restaurant-1', workspaceId: 'workspace-1' }) } as any,
      outlets: { findById: jest.fn().mockResolvedValue({ id: 'outlet-1', restaurantId: 'restaurant-1' }) } as any,
      restaurantSettings: { findByRestaurantId: jest.fn().mockResolvedValue({ onlineOrderingConfiguration: { enabled: true, acceptOrders: true }, qrConfiguration: { qrOrderingEnabled: true, tableOrderingEnabled: true } }) } as any,
      outletSettings: { findByOutletId: jest.fn().mockResolvedValue({ qrConfiguration: { qrOrderingEnabled: true, tableOrderingEnabled: true } }) } as any,
    });

    await expect(useCases.buildSessionContext('session-token-1')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'Session has expired.',
    });

    expect(sessions.update).toHaveBeenCalledWith('session-1', expect.objectContaining({ status: 'EXPIRED' }));
  });
});