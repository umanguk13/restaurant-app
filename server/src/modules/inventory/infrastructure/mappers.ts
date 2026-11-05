import { InventoryCategory, InventoryItem, InventoryUnit, StockBalance, StockMovement } from '../domain/entities';
import { InventoryCategoryModel, InventoryItemModel, InventoryUnitModel, StockBalanceModel, StockMovementModel } from './models';

export function mapCategory(model: InventoryCategoryModel): InventoryCategory { return model.toJSON() as any; }
export function mapUnit(model: InventoryUnitModel): InventoryUnit { return model.toJSON() as any; }
export function mapItem(model: InventoryItemModel): InventoryItem { return model.toJSON() as any; }
export function mapBalance(model: StockBalanceModel): StockBalance { return model.toJSON() as any; }
export function mapMovement(model: StockMovementModel): StockMovement { return model.toJSON() as any; }