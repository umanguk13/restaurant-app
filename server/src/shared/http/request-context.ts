export interface RequestContext {
  organizationId?: string;
  workspaceId?: string;
  restaurantId?: string;
  outletId?: string;
  authenticatedUserId?: string;
  sessionId?: string;
  requestId: string;
  correlationId: string;
  traceId?: string;
  spanId?: string;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return uuidPattern.test(value);
}

export function normalizeContextValue(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) {
    return undefined;
  }

  return isUuid(value.trim()) ? value.trim() : undefined;
}