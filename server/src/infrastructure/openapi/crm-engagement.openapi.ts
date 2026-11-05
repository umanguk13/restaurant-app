type Operation = {
  summary: string;
  security?: Array<Record<string, string[]>>;
  parameters?: Array<Record<string, unknown>>;
  responses: Record<string, { description: string }>;
};

const auth = [{ bearerAuth: [] }];
const errors = {
  400: { description: 'Validation error' }, 401: { description: 'Unauthorized' }, 403: { description: 'Forbidden' },
  404: { description: 'Not found' }, 409: { description: 'Conflict' }, 500: { description: 'Server error' },
};
const idempotency = { name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string', maxLength: 120 } };
function op(summary: string, command = false): Operation {
  return { summary, security: auth, parameters: command ? [idempotency] : [], responses: { 200: { description: 'Success' }, ...(command ? { 201: { description: 'Created' } } : {}), ...errors } };
}

export function buildCrmEngagementOpenApiPaths(root: string): Record<string, Record<string, Operation>> {
  const p = `${root}/crm`;
  return {
    [`${p}/segments`]: { get: op('List customer segments'), post: op('Create customer segment', true) },
    [`${p}/segments/{id}`]: { get: op('Get segment'), patch: op('Update segment') },
    [`${p}/segments/{id}/activate`]: { post: op('Activate segment') },
    [`${p}/segments/{id}/deactivate`]: { post: op('Deactivate segment') },
    [`${p}/segments/{id}/archive`]: { post: op('Archive segment') },
    [`${p}/segments/{id}/calculate`]: { post: op('Calculate dynamic segment', true) },
    [`${p}/segments/{id}/members`]: { get: op('List segment members'), post: op('Add segment member', true) },
    [`${p}/segments/{id}/members/{customerId}`]: { delete: op('Remove segment member', true) },
    [`${p}/campaigns`]: { get: op('List campaigns'), post: op('Create campaign', true) },
    [`${p}/campaigns/{id}`]: { get: op('Get campaign'), patch: op('Update draft campaign') },
    [`${p}/campaigns/{id}/prepare`]: { post: op('Prepare campaign audience and messages', true) },
    [`${p}/campaigns/{id}/schedule`]: { post: op('Schedule campaign', true) },
    [`${p}/campaigns/{id}/start`]: { post: op('Start campaign', true) },
    [`${p}/campaigns/{id}/pause`]: { post: op('Pause campaign', true) },
    [`${p}/campaigns/{id}/resume`]: { post: op('Resume campaign', true) },
    [`${p}/campaigns/{id}/complete`]: { post: op('Complete campaign', true) },
    [`${p}/campaigns/{id}/cancel`]: { post: op('Cancel campaign', true) },
    [`${p}/templates`]: { get: op('List campaign templates'), post: op('Create campaign template', true) },
    [`${p}/templates/{id}`]: { get: op('Get campaign template'), patch: op('Update draft campaign template') },
    [`${p}/templates/{id}/activate`]: { post: op('Activate campaign template') },
    [`${p}/templates/{id}/deactivate`]: { post: op('Deactivate campaign template') },
    [`${p}/customers/{customerId}/preferences`]: { get: op('Get customer communication preferences'), put: op('Update customer communication preferences', true) },
    [`${p}/analytics/engagement`]: { get: op('CRM engagement analytics') },
  };
}

export function buildCrmEngagementOpenApiSchemas(): Record<string, unknown> {
  return {
    CustomerSegment: { type: 'object' }, Campaign: { type: 'object' }, CampaignAudience: { type: 'object' },
    CampaignTemplate: { type: 'object' }, CampaignMessage: { type: 'object' }, CampaignDelivery: { type: 'object' },
  };
}
