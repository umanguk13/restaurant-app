export type UUID = string;
export type LoyaltyStatus = 'ACTIVE' | 'INACTIVE';
export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
export type LoyaltyTransactionType = 'EARN' | 'REDEEM' | 'ADJUSTMENT_CREDIT' | 'ADJUSTMENT_DEBIT' | 'EXPIRATION' | 'REVERSAL';
export type LoyaltyReferenceType = 'ORDER' | 'MANUAL' | 'OTHER';

export interface LoyaltyProgram { id: UUID; organizationId: UUID; workspaceId: UUID; restaurantId: UUID; name: string; description?: string | null; status: LoyaltyStatus; pointsPerCurrencyUnit: string; currencyUnit: string; minimumRedeemPoints: number; maximumRedeemPointsPerOrder: number | null; pointExpiryDays: number | null; allowNegativeBalance: boolean; createdAt: Date; updatedAt: Date; }
export interface LoyaltyAccount { id: UUID; organizationId: UUID; workspaceId: UUID; restaurantId: UUID; customerId: UUID; loyaltyProgramId: UUID; accountNumber: string; status: AccountStatus; pointsBalance: number; lifetimeEarnedPoints: number; lifetimeRedeemedPoints: number; createdAt: Date; updatedAt: Date; }
export interface LoyaltyTransaction { id: UUID; organizationId: UUID; workspaceId: UUID; restaurantId: UUID; loyaltyAccountId: UUID; customerId: UUID; type: LoyaltyTransactionType; points: number; balanceBefore: number; balanceAfter: number; referenceType?: LoyaltyReferenceType | null; referenceId?: UUID | null; description?: string | null; metadata?: Record<string, unknown> | null; expiresAt?: Date | null; createdAt: Date; }
export interface LoyaltyReward { id: UUID; organizationId: UUID; workspaceId: UUID; restaurantId: UUID; name: string; description?: string | null; pointsRequired: number; status: LoyaltyStatus; createdAt: Date; updatedAt: Date; }

export interface ProgramInput { name: string; description?: string | null; status?: LoyaltyStatus; pointsPerCurrencyUnit: string; currencyUnit: string; minimumRedeemPoints?: number; maximumRedeemPointsPerOrder?: number | null; pointExpiryDays?: number | null; allowNegativeBalance?: boolean; }
export interface AccountInput { customerId: UUID; loyaltyProgramId: UUID; }
export interface RewardInput { name: string; description?: string | null; pointsRequired: number; status?: LoyaltyStatus; }
export interface LoyaltyListQuery { page?: number; pageSize?: number; search?: string; status?: string; customerId?: UUID; accountNumber?: string; createdFrom?: string; createdTo?: string; sortBy?: string; sortOrder?: 'asc' | 'desc'; }
