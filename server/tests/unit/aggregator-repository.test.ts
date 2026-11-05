import { QueryTypes, Sequelize } from 'sequelize';
import { AggregatorExternalEvent } from '../../src/modules/integration/domain/aggregators';
import { SequelizeAggregatorRepository } from '../../src/modules/integration/infrastructure/aggregator-repository';

describe('aggregator event claim fencing', () => {
  it('assigns a new claim identity in the atomic scoped claim update', async () => {
    const claimedEvent = {
      id: 'event-1',
      integrationId: 'integration-1',
      organizationId: 'organization-1',
      restaurantId: 'restaurant-1',
      provider: 'ZOMATO',
      externalEventId: 'external-1',
      eventType: 'ORDER_CREATED',
      status: 'PROCESSING',
      claimId: 'claim-2',
      payloadSha256: 'digest',
      normalizedOrder: { orderType: 'DELIVERY', items: [] },
      orderId: null,
      attemptCount: 2,
      maxAttempts: 5,
      lastErrorClass: null,
      lastErrorCode: null,
      receivedAt: new Date(),
      lastAttemptAt: new Date(),
      nextAttemptAt: null,
      completedAt: null,
    } as AggregatorExternalEvent;
    const query = jest.fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([claimedEvent]);
    const repository = new SequelizeAggregatorRepository({ query } as unknown as Sequelize);

    await expect(repository.claimEvent('event-1', 'restaurant-1', new Date(), true)).resolves.toBe(claimedEvent);

    const claimSql = query.mock.calls[1][0] as string;
    expect(claimSql).toContain('claim_id = gen_random_uuid()');
    expect(claimSql).toContain('attempt_count = attempt_count + 1');
    expect(claimSql).toContain('WHERE id = :eventId AND restaurant_id = :restaurantId');
    expect(claimSql).toContain('RETURNING');
    expect(query.mock.calls[1][1]).toMatchObject({
      replacements: expect.objectContaining({ eventId: 'event-1', restaurantId: 'restaurant-1' }),
      type: QueryTypes.SELECT,
    });
  });

  it('fences both successful and failed outcomes by restaurant and active claim identity', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const repository = new SequelizeAggregatorRepository({ query } as unknown as Sequelize);

    await repository.markSucceeded('event-1', 'restaurant-1', 'claim-2', 'order-1');
    await repository.markFailed({
      eventId: 'event-1',
      restaurantId: 'restaurant-1',
      claimId: 'claim-2',
      status: 'RETRYABLE_FAILURE',
      errorClass: 'TRANSIENT',
      errorCode: 'TEMPORARY',
      nextAttemptAt: new Date(),
    });

    for (const [sql, options] of query.mock.calls as Array<[string, { replacements: Record<string, unknown> } ]>) {
      expect(sql).toContain("status = 'PROCESSING' AND claim_id = :claimId");
      expect(sql).toContain('restaurant_id = :restaurantId');
      expect(options.replacements).toMatchObject({ eventId: 'event-1', restaurantId: 'restaurant-1', claimId: 'claim-2' });
      expect(sql).toContain('claim_id = NULL');
    }
  });
});
