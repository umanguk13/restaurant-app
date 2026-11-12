import { NavigationService } from './navigation.service';

describe('NavigationService', () => {
  const service = new NavigationService();

  it('filters navigation by backend grant and the minimum required context level', () => {
    const granted = service.visibleForContext('RESTAURANT', (required) =>
      (required.domain === 'orders' && required.action === 'CREATE') ||
      (required.domain === 'menu-items' && required.action === 'READ'),
    );
    expect(granted.map((item) => item.id)).toEqual(['pos']);

    const missingMenuRead = service.visibleForContext('RESTAURANT', (required) =>
      required.domain === 'orders' && required.action === 'CREATE',
    );
    expect(missingMenuRead).toEqual([]);

    const tooNarrow = service.visibleForContext('WORKSPACE', (required) => required.domain === 'orders');
    expect(tooNarrow).toEqual([]);
  });

  it('resolves direct routes from the same capability declarations', () => {
    expect(service.requirementForRoute('orders')?.requiredCapability).toEqual({
      domain: 'orders',
      action: 'READ',
      scope: 'OUTLET',
    });
    expect(service.requirementForRoute('pos')?.additionalRequiredCapabilities).toEqual([
      { domain: 'menu-items', action: 'READ', scope: 'OUTLET' },
    ]);
    expect(service.requirementForRoute('not-a-feature')).toBeNull();
    expect(service.requirementForRoute('integrations/aggregators')?.requiredCapability).toEqual({
      domain: 'aggregator-integrations',
      action: 'READ',
      scope: 'RESTAURANT',
    });
  });

  it('exposes the restaurant directory with organization access and no selected location', () => {
    const visible = service.visibleForContext('ORGANIZATION', (required) =>
      required.domain === 'restaurants' && required.action === 'READ' && required.scope === 'ORGANIZATION',
    );

    expect(visible.map((item) => item.id)).toEqual(['restaurant']);
    expect(service.requirementForRoute('restaurant')?.requiredContextLevel).toBe('ORGANIZATION');
    expect(service.requirementsForContext('ORGANIZATION')).toContain({
      domain: 'restaurants', action: 'READ', scope: 'ORGANIZATION',
    });
    expect(service.visibleForContext('ORGANIZATION', () => false)).toEqual([]);
  });

  it('requires restaurant-scoped kitchen read while keeping the KDS outlet context-bound', () => {
    const kitchen = service.requirementForRoute('kitchen');
    expect(kitchen?.requiredCapability).toEqual({
      domain: 'kitchen',
      action: 'READ',
      scope: 'RESTAURANT',
    });
    expect(kitchen?.requiredContextLevel).toBe('OUTLET');

    const visible = service.visibleForContext('OUTLET', (required) =>
      required.domain === 'kitchen' && required.scope === 'RESTAURANT',
    );
    expect(visible.map((item) => item.id)).toContain('kitchen');
  });

  it('collects scopes for every navigation requirement eligible at an outlet', () => {
    const requirements = service.requirementsForContext('OUTLET');
    expect(requirements).toContain({
      domain: 'customers',
      action: 'READ',
      scope: 'RESTAURANT',
    });
    expect(requirements).toContain({
      domain: 'orders',
      action: 'CREATE',
      scope: 'OUTLET',
    });
    expect(requirements).toContain({
      domain: 'kitchen',
      action: 'READ',
      scope: 'RESTAURANT',
    });
  });

  it('does not treat an outlet-only grant as a restaurant-scoped Customers grant', () => {
    const outletOnlyGrant = { domain: 'customers', action: 'READ', scope: 'OUTLET' as const };
    const visible = service.visibleForContext('OUTLET', (required) =>
      required.domain === outletOnlyGrant.domain &&
      required.action === outletOnlyGrant.action &&
      required.scope === outletOnlyGrant.scope,
    );

    expect(visible.some((item) => item.route === '/customers')).toBeFalse();
  });
});
