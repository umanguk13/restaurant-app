import { NotificationSettings, OutletSettings, RestaurantSettings } from '../domain/entities';
import { NotificationSettingsModel, OutletSettingsModel, RestaurantSettingsModel } from './models';

export function mapRestaurantSettings(model: RestaurantSettingsModel): RestaurantSettings {
  return model.get({ plain: true }) as RestaurantSettings;
}

export function mapOutletSettings(model: OutletSettingsModel): OutletSettings {
  return model.get({ plain: true }) as OutletSettings;
}

export function mapNotificationSettings(model: NotificationSettingsModel): NotificationSettings {
  return model.get({ plain: true }) as NotificationSettings;
}