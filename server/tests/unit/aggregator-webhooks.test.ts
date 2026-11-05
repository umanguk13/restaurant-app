import { randomUUID } from 'crypto';
import { AppError } from '../../src/shared/errors/app-error';
import {
  AggregatorEventRepository,
  AggregatorExternalEvent,
  AggregatorMapping,
  AggregatorOrderIngress,
  AggregatorProviderAdapter,
} from '../../src/modules/integration/domain/aggregators';
import { AggregatorWebhookService } from '../../src/modules/integration/application/aggregator-webhooks';

const restaurantId = randomUUID();
const integrationId = randomUUID();
const menuItemId = randomUUID();

function mapping(enabled = true): AggregatorMapping {
  return {
    id: integrationId,
    organizationId: randomUUID(),
    workspaceId: randomUUID(),
    restaurantId,
    outletId: randomUUID(),
    provider: 'ZOMATO',
    externalAccountReference: 'test-account',
    credentialReference: 'vault-ref:test',
    connectionMode: 'SANDBOX',
    enabled,
    createdByUserId: randomUUID(),
    updatedByUserId: randomUUID(),
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function event(input: Partial<AggregatorExternalEvent> = {}): AggregatorExternalEvent {
  return {
    id: randomUUID(),
    integrationId,
    organizationId: randomUUID(),
    restaurantId,
    provider: 'ZOMATO',
    externalEventId: 'event-001',
    eventType: 'ORDER_CREATED',
    status: 'RECEIVED',
    claimId: null,
    payloadSha256: '',
    normalizedOrder: { orderType: 'DELIVERY', items: [{ menuItemId, quantity: 2 }] },
    orderId: null,
    attemptCount: 0,
    maxAttempts: 5,
    lastErrorClass: null,
    lastErrorCode: null,
    receivedAt: new Date(),
    lastAttemptAt: null,
    nextAttemptAt: null,
    completedAt: null,
    ...input,
  };
}

class MemoryAggregatorRepository implements AggregatorEventRepository {
  readonly mapping = mapping();
  readonly events = new Map<string, AggregatorExternalEvent>();

  async findMapping(provider: 'ZOMATO' | 'SWIGGY', account: string) {
    return provider === this.mapping.provider && account === this.mapping.externalAccountReference ? this.mapping : null;
  }
  async findMappingById(id: string, scope: string) { return id === integrationId && scope === restaurantId ? this.mapping : null; }
  async listMappings() { return { items: [this.mapping], total: 1 }; }
  async createMapping() { return this.mapping; }
  async updateMapping() { return this.mapping; }
  async listEvents() { return { items: [...this.events.values()], total: this.events.size }; }
  async listDueEventIds() { return []; }
  async receiveEvent(input: { mapping: AggregatorMapping; externalEventId: string; eventType: string; payloadSha256: string; normalizedOrder: NonNullable<AggregatorExternalEvent['normalizedOrder']> }) {
    const key = `${input.mapping.id}:${input.externalEventId}`;
    const existing = this.events.get(key);
    if (existing) return { event: existing, inserted: false };
    const accepted = event({
      integrationId: input.mapping.id,
      organizationId: input.mapping.organizationId,
      restaurantId: input.mapping.restaurantId,
      externalEventId: input.externalEventId,
      eventType: input.eventType,
      payloadSha256: input.payloadSha256,
      normalizedOrder: input.normalizedOrder,
    });
    this.events.set(key, accepted);
    return { event: accepted, inserted: true };
  }
  async claimEvent(id: string, scope: string, now: Date, includeReceived: boolean) {
    const current = [...this.events.values()].find((value) => value.id === id);
    if (!current || current.restaurantId !== scope || current.attemptCount >= current.maxAttempts) return null;
    const dueRetry = current.status === 'RETRYABLE_FAILURE' && (!current.nextAttemptAt || current.nextAttemptAt <= now);
    const staleProcessing = current.status === 'PROCESSING' && Boolean(current.lastAttemptAt && current.lastAttemptAt.getTime() <= now.getTime() - 300_000);
    if (!(includeReceived && current.status === 'RECEIVED') && !dueRetry && !staleProcessing) return null;
    current.status = 'PROCESSING';
    current.claimId = randomUUID();
    current.attemptCount += 1;
    current.lastAttemptAt = now;
    current.nextAttemptAt = null;
    return { ...current };
  }
  async markSucceeded(id: string, scope: string, claimId: string, orderId: string) {
    const current = [...this.events.values()].find((value) => value.id === id)!;
    if (current.restaurantId !== scope || current.status !== 'PROCESSING' || current.claimId !== claimId) return;
    current.status = 'SUCCEEDED';
    current.claimId = null;
    current.orderId = orderId;
    current.normalizedOrder = null;
  }
  async markFailed(input: { eventId: string; restaurantId: string; claimId: string; status: 'RETRYABLE_FAILURE' | 'TERMINAL_FAILURE'; errorClass: AggregatorExternalEvent['lastErrorClass'] & string; errorCode: string; nextAttemptAt: Date | null }) {
    const current = [...this.events.values()].find((value) => value.id === input.eventId)!;
    if (current.restaurantId !== input.restaurantId || current.status !== 'PROCESSING' || current.claimId !== input.claimId) return;
    current.status = input.status;
    current.claimId = null;
    current.lastErrorClass = input.errorClass;
    current.lastErrorCode = input.errorCode;
    current.nextAttemptAt = input.nextAttemptAt;
    if (input.status === 'TERMINAL_FAILURE') current.normalizedOrder = null;
  }
  async findEvent(id: string, scope: string) {
    return [...this.events.values()].find((value) => value.id === id && value.restaurantId === scope) ?? null;
  }
}

function adapter(options: { verified?: boolean; fail?: boolean; retryable?: boolean } = {}): AggregatorProviderAdapter {
  return {
    provider: 'ZOMATO',
    capabilities: { inboundOrders: true, orderStatusUpdates: false, menuSynchronization: false, availabilitySynchronization: false },
    verifyWebhook: async ({ headers }) => options.verified ?? headers['x-test-verified'] === 'yes',
    normalizeEvent: async ({ body }) => body as { externalEventId: string; eventType: string; order: NonNullable<AggregatorExternalEvent['normalizedOrder']> },
    classifyError: () => ({ errorClass: options.retryable ? 'TRANSIENT' : 'VALIDATION', errorCode: options.retryable ? 'TEMPORARY' : 'INVALID_ORDER', retryable: options.retryable ?? false }),
  };
}

function request(body: unknown = { externalEventId: 'event-001', eventType: 'ORDER_CREATED', order: { orderType: 'DELIVERY', items: [{ menuItemId, quantity: 2 }] } }) {
  const rawBody = Buffer.from(JSON.stringify(body));
  return { provider: 'ZOMATO' as const, accountReference: 'test-account', headers: { 'x-test-verified': 'yes' }, rawBody, body };
}

async function waitForIngressCall(ingress: { createOrder: jest.Mock }): Promise<void> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    if (ingress.createOrder.mock.calls.length > 0) return;
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
  throw new Error('Aggregator order ingress was not called.');
}

describe('aggregator webhook foundation', () => {
  it('rejects unverified deliveries before persisting events or creating orders', async () => {
    const repository = new MemoryAggregatorRepository();
    const ingress = { createOrder: jest.fn() };
    const service = new AggregatorWebhookService(repository, [adapter({ verified: false })], ingress as unknown as AggregatorOrderIngress);
    await expect(service.receive(request())).rejects.toMatchObject({ status: 401 });
    expect(repository.events.size).toBe(0);
    expect(ingress.createOrder).not.toHaveBeenCalled();
  });

  it('rejects disabled mappings and unknown adapters without event persistence', async () => {
    const repository = new MemoryAggregatorRepository();
    repository.mapping.enabled = false;
    const service = new AggregatorWebhookService(repository, [adapter()], { createOrder: jest.fn() });
    await expect(service.receive(request())).rejects.toMatchObject({ status: 404 });
    expect(repository.events.size).toBe(0);

    repository.mapping.enabled = true;
    const noAdapter = new AggregatorWebhookService(repository, [], { createOrder: jest.fn() });
    await expect(noAdapter.receive(request())).rejects.toMatchObject({ status: 404 });
  });

  it('normalizes only the canonical order input and processes duplicate deliveries once', async () => {
    const repository = new MemoryAggregatorRepository();
    const ingress = { createOrder: jest.fn().mockResolvedValue({ id: randomUUID() }) };
    const service = new AggregatorWebhookService(repository, [adapter()], ingress);
    const first = await service.receive(request());
    const duplicate = await service.receive(request());
    expect(first.status).toBe('SUCCEEDED');
    expect(first.duplicate).toBe(false);
    expect(duplicate.duplicate).toBe(true);
    expect(ingress.createOrder).toHaveBeenCalledTimes(1);
    expect(ingress.createOrder.mock.calls[0][0]).toMatchObject({
      organizationId: repository.mapping.organizationId,
      workspaceId: repository.mapping.workspaceId,
      restaurantId,
      outletId: repository.mapping.outletId,
      source: 'IMPORT',
      orderType: 'DELIVERY',
      items: [{ menuItemId, quantity: 2 }],
      externalEventId: 'event-001',
    });
    expect(ingress.createOrder.mock.calls[0][1]).toBe(repository.mapping);
    expect(ingress.createOrder.mock.calls[0][0]).not.toHaveProperty('payments');
    expect([...repository.events.values()][0].normalizedOrder).toBeNull();
  });

  it('claims a concurrent duplicate once and rejects event identity reuse with different bytes', async () => {
    const repository = new MemoryAggregatorRepository();
    let release: (() => void) | undefined;
    const ingress = { createOrder: jest.fn(() => new Promise<{ id: string }>((resolve) => { release = () => resolve({ id: randomUUID() }); })) };
    const service = new AggregatorWebhookService(repository, [adapter()], ingress);
    const pending = service.receive(request());
    await Promise.resolve();
    const duplicate = await service.receive(request());
    expect(duplicate.status).toBe('PROCESSING');
    expect(ingress.createOrder).toHaveBeenCalledTimes(1);
    release?.();
    await pending;

    const altered = request({ externalEventId: 'event-001', eventType: 'ORDER_CREATED', order: { orderType: 'DELIVERY', items: [{ menuItemId, quantity: 3 }] } });
    await expect(service.receive(altered)).rejects.toMatchObject({ status: 409 });
  });

  it('schedules bounded retries for transient failures and terminally records permanent failures', async () => {
    const repository = new MemoryAggregatorRepository();
    const retryingIngress = { createOrder: jest.fn().mockRejectedValueOnce(new Error('transient')).mockResolvedValueOnce({ id: randomUUID() }) };
    const service = new AggregatorWebhookService(repository, [adapter({ retryable: true })], retryingIngress);
    const failed = await service.receive(request());
    expect(failed.status).toBe('RETRYABLE_FAILURE');
    const saved = [...repository.events.values()][0];
    expect(saved.attemptCount).toBe(1);
    expect(saved.nextAttemptAt!.getTime()).toBeGreaterThan(Date.now());
    saved.nextAttemptAt = new Date(Date.now() - 1);
    const retried = await service.retry(saved.id, restaurantId);
    expect(retried.status).toBe('SUCCEEDED');
    expect(retryingIngress.createOrder).toHaveBeenCalledTimes(2);

    const terminalRepository = new MemoryAggregatorRepository();
    const permanentIngress = { createOrder: jest.fn().mockRejectedValue(new Error('invalid')) };
    const terminalService = new AggregatorWebhookService(terminalRepository, [adapter()], permanentIngress);
    const terminal = await terminalService.receive(request());
    const terminalEvent = [...terminalRepository.events.values()][0];
    expect(terminal.status).toBe('TERMINAL_FAILURE');
    expect(terminalEvent.normalizedOrder).toBeNull();
    await expect(terminalService.retry(terminalEvent.id, restaurantId)).rejects.toBeInstanceOf(AppError);
  });

  it('does not let an old worker overwrite a newer successful stale recovery', async () => {
    const repository = new MemoryAggregatorRepository();
    let finishOldWorker: ((result: { id: string }) => void) | undefined;
    const canonicalOrderId = randomUUID();
    const ingress = {
      createOrder: jest.fn()
        .mockImplementationOnce(() => new Promise<{ id: string }>((resolve) => { finishOldWorker = resolve; }))
        .mockResolvedValue({ id: canonicalOrderId }),
    };
    const service = new AggregatorWebhookService(repository, [adapter()], ingress);
    const oldWorker = service.receive(request());
    await waitForIngressCall(ingress);
    const saved = [...repository.events.values()][0];
    saved.lastAttemptAt = new Date(Date.now() - 6 * 60_000);

    await expect(service.processDueEvent(saved.id, restaurantId)).resolves.toBe(true);
    expect(saved.status).toBe('SUCCEEDED');
    expect(saved.attemptCount).toBe(2);
    finishOldWorker?.({ id: canonicalOrderId });
    await oldWorker;

    expect(saved.status).toBe('SUCCEEDED');
    expect(saved.orderId).toBe(canonicalOrderId);
    expect(saved.claimId).toBeNull();
  });

  it('does not let an old worker failure overwrite a newer successful stale recovery', async () => {
    const repository = new MemoryAggregatorRepository();
    let failOldWorker: ((error: Error) => void) | undefined;
    const canonicalOrderId = randomUUID();
    const ingress = {
      createOrder: jest.fn()
        .mockImplementationOnce(() => new Promise<{ id: string }>((_resolve, reject) => { failOldWorker = reject; }))
        .mockResolvedValue({ id: canonicalOrderId }),
    };
    const service = new AggregatorWebhookService(repository, [adapter({ retryable: true })], ingress);
    const oldWorker = service.receive(request());
    await waitForIngressCall(ingress);
    const saved = [...repository.events.values()][0];
    saved.lastAttemptAt = new Date(Date.now() - 6 * 60_000);

    await expect(service.processDueEvent(saved.id, restaurantId)).resolves.toBe(true);
    failOldWorker?.(new Error('late transient failure'));
    await oldWorker;

    expect(saved.status).toBe('SUCCEEDED');
    expect(saved.orderId).toBe(canonicalOrderId);
    expect(saved.attemptCount).toBe(2);
    expect(saved.claimId).toBeNull();
  });

  it('allows only one worker to recover a stale claim concurrently', async () => {
    const repository = new MemoryAggregatorRepository();
    let finishOldWorker: ((result: { id: string }) => void) | undefined;
    const ingress = {
      createOrder: jest.fn()
        .mockImplementationOnce(() => new Promise<{ id: string }>((resolve) => { finishOldWorker = resolve; }))
        .mockResolvedValue({ id: randomUUID() }),
    };
    const service = new AggregatorWebhookService(repository, [adapter()], ingress);
    const oldWorker = service.receive(request());
    await waitForIngressCall(ingress);
    const saved = [...repository.events.values()][0];
    saved.lastAttemptAt = new Date(Date.now() - 6 * 60_000);

    const recoveries = await Promise.all([
      service.processDueEvent(saved.id, restaurantId),
      service.processDueEvent(saved.id, restaurantId),
    ]);
    expect(recoveries).toEqual([true, false]);
    expect(ingress.createOrder).toHaveBeenCalledTimes(2);
    finishOldWorker?.({ id: randomUUID() });
    await oldWorker;
  });

  it('preserves the maximum retry count and terminalizes the final transient failure', async () => {
    const repository = new MemoryAggregatorRepository();
    const ingress = { createOrder: jest.fn().mockRejectedValue(new Error('transient')) };
    const service = new AggregatorWebhookService(repository, [adapter({ retryable: true })], ingress);
    const saved = event({
      id: randomUUID(),
      status: 'RETRYABLE_FAILURE',
      attemptCount: 4,
      nextAttemptAt: new Date(Date.now() - 1),
      payloadSha256: 'unused',
    });
    repository.events.set(`${integrationId}:${saved.externalEventId}`, saved);

    await expect(service.retry(saved.id, restaurantId)).resolves.toMatchObject({ status: 'TERMINAL_FAILURE' });
    expect(saved.attemptCount).toBe(5);
    expect(saved.normalizedOrder).toBeNull();
    expect(saved.nextAttemptAt).toBeNull();
  });

  it('does not retry permanent Orders validation failures', async () => {
    const repository = new MemoryAggregatorRepository();
    const ingress = {
      createOrder: jest.fn().mockRejectedValue(new AppError('VALIDATION_ERROR', 'Catalog item is invalid.', 400)),
    };
    const service = new AggregatorWebhookService(repository, [adapter({ retryable: true })], ingress);
    const result = await service.receive(request());
    const saved = [...repository.events.values()][0];
    expect(result.status).toBe('TERMINAL_FAILURE');
    expect(saved.nextAttemptAt).toBeNull();
    expect(saved.lastErrorClass).toBe('VALIDATION');
  });

  it('rejects normalized order data outside the existing Orders input boundary', async () => {
    const repository = new MemoryAggregatorRepository();
    const service = new AggregatorWebhookService(repository, [adapter()], { createOrder: jest.fn() });
    const invalid = request({ externalEventId: 'event-invalid', eventType: 'ORDER_CREATED', order: { orderType: 'DELIVERY', total: 10, items: [{ menuItemId, quantity: 2 }] } });
    await expect(service.receive(invalid)).rejects.toMatchObject({ status: 400 });
    expect(repository.events.size).toBe(0);
  });
});
