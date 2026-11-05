export type UUID = string;
export type ReportStatus = 'ACTIVE' | 'INACTIVE';
export type ReportExecutionStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';
export type ReportCategory = 'SALES' | 'ORDERS' | 'PAYMENTS' | 'INVENTORY' | 'PROCUREMENT' | 'CUSTOMERS' | 'LOYALTY' | 'OPERATIONS';
export type ReportType = 'TABULAR' | 'SUMMARY' | 'KPI';

export interface ReportDefinition { id: UUID; organizationId: UUID; workspaceId: UUID; restaurantId: UUID; name: string; code: string; description: string | null; category: ReportCategory; reportType: ReportType; status: ReportStatus; supportedScopes: string[]; parameterSchema: Record<string, unknown>; outputSchema: Record<string, unknown>; queryDefinition: Record<string, unknown>; version: number; createdBy: UUID; updatedBy: UUID; createdAt: Date; updatedAt: Date; }
export interface ReportExecution { id: UUID; reportDefinitionId: UUID; organizationId: UUID; workspaceId: UUID; restaurantId: UUID; outletId: UUID | null; requestedBy: UUID; parameters: Record<string, unknown>; status: ReportExecutionStatus; startedAt: Date | null; completedAt: Date | null; rowCount: number; executionMetadata: Record<string, unknown> | null; errorCode: string | null; createdAt: Date; }
export interface AnalyticsMetric { id: UUID; organizationId: UUID; workspaceId: UUID; restaurantId: UUID; code: string; name: string; description: string | null; category: ReportCategory; dataType: string; aggregation: string; unit: string | null; active: boolean; metadata: Record<string, unknown> | null; createdAt: Date; updatedAt: Date; }
export interface ReportingActor { organizationId: string; workspaceId: string; restaurantId: string; authenticatedUserId: string; sessionId?: string | null; requestId?: string | null; ipAddress?: string | null; userAgent?: string | null; }
