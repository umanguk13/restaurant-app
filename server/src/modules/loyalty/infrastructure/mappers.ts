import { LoyaltyAccount, LoyaltyProgram, LoyaltyReward, LoyaltyTransaction } from '../domain/entities';
import { LoyaltyAccountModel, LoyaltyProgramModel, LoyaltyRewardModel, LoyaltyTransactionModel } from './models';
export const mapProgram = (row: LoyaltyProgramModel): LoyaltyProgram => row.get({ plain: true }) as LoyaltyProgram;
export const mapAccount = (row: LoyaltyAccountModel): LoyaltyAccount => row.get({ plain: true }) as LoyaltyAccount;
export const mapTransaction = (row: LoyaltyTransactionModel): LoyaltyTransaction => row.get({ plain: true }) as LoyaltyTransaction;
export const mapReward = (row: LoyaltyRewardModel): LoyaltyReward => row.get({ plain: true }) as LoyaltyReward;
