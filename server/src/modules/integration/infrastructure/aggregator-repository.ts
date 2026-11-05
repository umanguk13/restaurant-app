import { QueryTypes, Sequelize } from 'sequelize';
import {
  AggregatorConnectionMode,
  AggregatorEventRepository,
  AggregatorExternalEvent,
  AggregatorMapping,
  AggregatorProviderId,
  NormalizedAggregatorOrder,
} from '../domain/aggregators';

type MappingRow = AggregatorMapping;
type EventRow = Omit<AggregatorExternalEvent, 'normalizedOrder'> & { normalizedOrder: NormalizedAggregatorOrder | null };

const mappingColumns = `id, organization_id AS "organizationId", workspace_id AS "workspaceId",
  restaurant_id AS "restaurantId", outlet_id AS "outletId", provider,
  external_account_reference AS "externalAccountReference", credential_reference AS "credentialReference",
  connection_mode AS "connectionMode", enabled, created_by_user_id AS "createdByUserId",
  updated_by_user_id AS "updatedByUserId", created_at AS "createdAt", updated_at AS "updatedAt"`;
const eventColumns = `id, integration_id AS "integrationId", organization_id AS "organizationId",
  restaurant_id AS "restaurantId", provider, external_event_id AS "externalEventId",
  event_type AS "eventType", status, payload_sha256 AS "payloadSha256",
  normalized_order AS "normalizedOrder", order_id AS "orderId", attempt_count AS "attemptCount",
  claim_id AS "claimId", max_attempts AS "maxAttempts", last_error_class AS "lastErrorClass",
  last_error_code AS "lastErrorCode", received_at AS "receivedAt",
  last_attempt_at AS "lastAttemptAt", next_attempt_at AS "nextAttemptAt", completed_at AS "completedAt",
  updated_at AS "updatedAt"`;

export class SequelizeAggregatorRepository implements AggregatorEventRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async findMapping(provider: AggregatorProviderId, externalAccountReference: string): Promise<AggregatorMapping | null> {
    const rows = await this.sequelize.query<MappingRow>(
      `SELECT ${mappingColumns} FROM aggregator_integrations WHERE provider = :provider AND external_account_reference = :externalAccountReference LIMIT 1`,
      { replacements: { provider, externalAccountReference }, type: QueryTypes.SELECT },
    );
    return rows[0] ?? null;
  }

  async findMappingById(integrationId: string, restaurantId: string): Promise<AggregatorMapping | null> {
    const rows = await this.sequelize.query<MappingRow>(
      `SELECT ${mappingColumns} FROM aggregator_integrations WHERE id = :integrationId AND restaurant_id = :restaurantId LIMIT 1`,
      { replacements: { integrationId, restaurantId }, type: QueryTypes.SELECT },
    );
    return rows[0] ?? null;
  }

  async listMappings(restaurantId: string, page: number, pageSize: number): Promise<{ items: AggregatorMapping[]; total: number }> {
    const replacements = { restaurantId, limit: pageSize, offset: (page - 1) * pageSize };
    const [items, countRows] = await Promise.all([
      this.sequelize.query<MappingRow>(`SELECT ${mappingColumns} FROM aggregator_integrations WHERE restaurant_id = :restaurantId ORDER BY created_at DESC, id ASC LIMIT :limit OFFSET :offset`, { replacements, type: QueryTypes.SELECT }),
      this.sequelize.query<{ total: string }>('SELECT COUNT(*)::text AS total FROM aggregator_integrations WHERE restaurant_id = :restaurantId', { replacements: { restaurantId }, type: QueryTypes.SELECT }),
    ]);
    return { items, total: Number(countRows[0]?.total ?? 0) };
  }

  async createMapping(input: Omit<AggregatorMapping, 'id' | 'createdAt' | 'updatedAt'>): Promise<AggregatorMapping> {
    const rows = await this.sequelize.query<MappingRow>(
      `INSERT INTO aggregator_integrations
        (organization_id, workspace_id, restaurant_id, outlet_id, provider, external_account_reference,
         credential_reference, connection_mode, enabled, created_by_user_id, updated_by_user_id)
       VALUES (:organizationId, :workspaceId, :restaurantId, :outletId, :provider, :externalAccountReference,
         :credentialReference, :connectionMode, :enabled, :createdByUserId, :updatedByUserId)
       RETURNING ${mappingColumns}`,
      { replacements: input, type: QueryTypes.SELECT },
    );
    return rows[0];
  }

  async updateMapping(input: { id: string; restaurantId: string; actorUserId: string; enabled?: boolean; connectionMode?: AggregatorConnectionMode; credentialReference?: string | null }): Promise<AggregatorMapping | null> {
    const rows = await this.sequelize.query<MappingRow>(
      `UPDATE aggregator_integrations SET
         enabled = COALESCE(:enabled, enabled),
         connection_mode = COALESCE(:connectionMode, connection_mode),
         credential_reference = CASE WHEN :credentialReferenceProvided THEN :credentialReference ELSE credential_reference END,
         updated_by_user_id = :actorUserId,
         updated_at = CURRENT_TIMESTAMP
       WHERE id = :id AND restaurant_id = :restaurantId
       RETURNING ${mappingColumns}`,
      {
        replacements: {
          ...input,
          credentialReferenceProvided: Object.prototype.hasOwnProperty.call(input, 'credentialReference'),
          credentialReference: input.credentialReference ?? null,
          enabled: input.enabled ?? null,
          connectionMode: input.connectionMode ?? null,
        },
        type: QueryTypes.SELECT,
      },
    );
    return rows[0] ?? null;
  }

  async listEvents(restaurantId: string, page: number, pageSize: number): Promise<{ items: AggregatorExternalEvent[]; total: number }> {
    const replacements = { restaurantId, limit: pageSize, offset: (page - 1) * pageSize };
    const safeColumns = `${eventColumns.replace('normalized_order AS "normalizedOrder"', 'NULL::jsonb AS "normalizedOrder"')},
      (SELECT outlet_id FROM aggregator_integrations WHERE id = aggregator_external_events.integration_id) AS "outletId",
      (SELECT external_account_reference FROM aggregator_integrations WHERE id = aggregator_external_events.integration_id) AS "externalAccountReference"`;
    const [items, countRows] = await Promise.all([
      this.sequelize.query<EventRow>(`SELECT ${safeColumns} FROM aggregator_external_events
        WHERE aggregator_external_events.restaurant_id = :restaurantId
        ORDER BY aggregator_external_events.received_at DESC, aggregator_external_events.id ASC LIMIT :limit OFFSET :offset`, { replacements, type: QueryTypes.SELECT }),
      this.sequelize.query<{ total: string }>('SELECT COUNT(*)::text AS total FROM aggregator_external_events WHERE restaurant_id = :restaurantId', { replacements: { restaurantId }, type: QueryTypes.SELECT }),
    ]);
    return { items, total: Number(countRows[0]?.total ?? 0) };
  }

  async receiveEvent(input: {
    mapping: AggregatorMapping;
    externalEventId: string;
    eventType: string;
    payloadSha256: string;
    normalizedOrder: NormalizedAggregatorOrder;
  }): Promise<{ event: AggregatorExternalEvent; inserted: boolean }> {
    const inserted = await this.sequelize.query<EventRow>(
      `INSERT INTO aggregator_external_events
        (integration_id, organization_id, restaurant_id, provider, external_event_id, event_type,
         status, payload_sha256, normalized_order)
       VALUES (:integrationId, :organizationId, :restaurantId, :provider, :externalEventId, :eventType,
         'RECEIVED', :payloadSha256, CAST(:normalizedOrder AS jsonb))
       ON CONFLICT (integration_id, external_event_id) DO NOTHING
       RETURNING ${eventColumns}`,
      {
        replacements: {
          integrationId: input.mapping.id,
          organizationId: input.mapping.organizationId,
          restaurantId: input.mapping.restaurantId,
          provider: input.mapping.provider,
          externalEventId: input.externalEventId,
          eventType: input.eventType,
          payloadSha256: input.payloadSha256,
          normalizedOrder: JSON.stringify(input.normalizedOrder),
        },
        type: QueryTypes.SELECT,
      },
    );
    const event = inserted[0] ?? await this.findByIdentity(input.mapping.id, input.externalEventId);
    if (!event) throw new Error('Aggregator event could not be loaded after idempotent insert.');
    return { event, inserted: inserted.length === 1 };
  }

  async listDueEventIds(now: Date, limit: number): Promise<Array<{ id: string; restaurantId: string }>> {
    return this.sequelize.query<{ id: string; restaurantId: string }>(
      `SELECT id, restaurant_id AS "restaurantId"
       FROM aggregator_external_events
       WHERE (
         status = 'RECEIVED'
         OR (status = 'RETRYABLE_FAILURE' AND (next_attempt_at IS NULL OR next_attempt_at <= :now))
         OR (status = 'PROCESSING' AND last_attempt_at <= :staleBefore)
       )
       ORDER BY COALESCE(next_attempt_at, last_attempt_at, received_at) ASC, id ASC
       LIMIT :limit`,
      {
        replacements: { now, staleBefore: new Date(now.getTime() - 5 * 60_000), limit },
        type: QueryTypes.SELECT,
      },
    );
  }

  async claimEvent(eventId: string, restaurantId: string, now: Date, includeReceived: boolean): Promise<AggregatorExternalEvent | null> {
    await this.sequelize.query(
      `UPDATE aggregator_external_events SET status = 'TERMINAL_FAILURE',
         last_error_class = 'TRANSIENT', last_error_code = 'ATTEMPTS_EXHAUSTED',
         normalized_order = NULL, claim_id = NULL, next_attempt_at = NULL, completed_at = :now, updated_at = :now
       WHERE id = :eventId AND restaurant_id = :restaurantId AND status = 'PROCESSING'
         AND attempt_count >= max_attempts AND last_attempt_at <= :staleBefore`,
      { replacements: { eventId, restaurantId, now, staleBefore: new Date(now.getTime() - 5 * 60_000) } },
    );
    const rows = await this.sequelize.query<EventRow>(
      `UPDATE aggregator_external_events SET
         status = 'PROCESSING', attempt_count = attempt_count + 1,
         claim_id = gen_random_uuid(), last_attempt_at = :now, next_attempt_at = NULL, updated_at = :now
       WHERE id = :eventId AND restaurant_id = :restaurantId
         AND attempt_count < max_attempts
         AND (
           (:includeReceived = TRUE AND status = 'RECEIVED')
           OR (status = 'RETRYABLE_FAILURE' AND (next_attempt_at IS NULL OR next_attempt_at <= :now))
           OR (status = 'PROCESSING' AND last_attempt_at <= :staleBefore)
         )
       RETURNING ${eventColumns}`,
      { replacements: { eventId, restaurantId, now, includeReceived, staleBefore: new Date(now.getTime() - 5 * 60_000) }, type: QueryTypes.SELECT },
    );
    return rows[0] ?? null;
  }

  async markSucceeded(eventId: string, restaurantId: string, claimId: string, orderId: string): Promise<void> {
    await this.sequelize.query(
      `UPDATE aggregator_external_events SET status = 'SUCCEEDED', order_id = :orderId,
         claim_id = NULL, normalized_order = NULL, last_error_class = NULL, last_error_code = NULL,
         next_attempt_at = NULL, completed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
       WHERE id = :eventId AND restaurant_id = :restaurantId AND status = 'PROCESSING' AND claim_id = :claimId`,
      { replacements: { eventId, restaurantId, claimId, orderId } },
    );
  }

  async markFailed(input: {
    eventId: string;
    restaurantId: string;
    claimId: string;
    status: 'RETRYABLE_FAILURE' | 'TERMINAL_FAILURE';
    errorClass: string;
    errorCode: string;
    nextAttemptAt: Date | null;
  }): Promise<void> {
    await this.sequelize.query(
      `UPDATE aggregator_external_events SET status = :status, last_error_class = :errorClass,
         last_error_code = :errorCode, next_attempt_at = :nextAttemptAt, updated_at = CURRENT_TIMESTAMP,
         claim_id = NULL,
         normalized_order = CASE WHEN :status = 'TERMINAL_FAILURE' THEN NULL ELSE normalized_order END
       WHERE id = :eventId AND restaurant_id = :restaurantId AND status = 'PROCESSING' AND claim_id = :claimId`,
      { replacements: input },
    );
  }

  async findEvent(eventId: string, restaurantId: string): Promise<AggregatorExternalEvent | null> {
    const rows = await this.sequelize.query<EventRow>(
      `SELECT ${eventColumns} FROM aggregator_external_events WHERE id = :eventId AND restaurant_id = :restaurantId LIMIT 1`,
      { replacements: { eventId, restaurantId }, type: QueryTypes.SELECT },
    );
    return rows[0] ?? null;
  }

  private async findByIdentity(integrationId: string, externalEventId: string): Promise<AggregatorExternalEvent | null> {
    const rows = await this.sequelize.query<EventRow>(
      `SELECT ${eventColumns} FROM aggregator_external_events WHERE integration_id = :integrationId AND external_event_id = :externalEventId LIMIT 1`,
      { replacements: { integrationId, externalEventId }, type: QueryTypes.SELECT },
    );
    return rows[0] ?? null;
  }
}
