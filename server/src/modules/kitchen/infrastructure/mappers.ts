import { Kitchen, KitchenStation, Kot, KotItem, KotItemStatusHistory, KotStatusHistory } from '../domain/entities';
import { KitchenModel, KitchenStationModel, KotItemModel, KotItemStatusHistoryModel, KotModel, KotStatusHistoryModel } from './models';

function toJson<T>(value: { toJSON(): T }): T {
  return value.toJSON();
}

export function mapKitchen(model: KitchenModel): Kitchen {
  return toJson(model) as unknown as Kitchen;
}

export function mapKitchenStation(model: KitchenStationModel): KitchenStation {
  return toJson(model) as unknown as KitchenStation;
}

export function mapKot(model: KotModel): Kot {
  return toJson(model) as unknown as Kot;
}

export function mapKotItem(model: KotItemModel): KotItem {
  return toJson(model) as unknown as KotItem;
}

export function mapKotStatusHistory(model: KotStatusHistoryModel): KotStatusHistory {
  return toJson(model) as unknown as KotStatusHistory;
}

export function mapKotItemStatusHistory(model: KotItemStatusHistoryModel): KotItemStatusHistory {
  return toJson(model) as unknown as KotItemStatusHistory;
}
