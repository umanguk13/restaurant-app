import { Menu, MenuCategory, MenuItem, MenuItemAvailability, MenuItemModifierGroup, MenuItemPrice, MenuItemVariant, Modifier, ModifierGroup, TaxCategory } from '../domain/entities';
import { MenuCategoryModel, MenuItemAvailabilityModel, MenuItemModifierGroupModel, MenuItemModel, MenuItemPriceModel, MenuItemVariantModel, MenuModel, ModifierGroupModel, ModifierModel, TaxCategoryModel } from './models';

export const mapMenu = (model: MenuModel): Menu => model.get({ plain: true }) as Menu;
export const mapMenuCategory = (model: MenuCategoryModel): MenuCategory => model.get({ plain: true }) as MenuCategory;
export const mapMenuItem = (model: MenuItemModel): MenuItem => model.get({ plain: true }) as MenuItem;
export const mapMenuItemVariant = (model: MenuItemVariantModel): MenuItemVariant => model.get({ plain: true }) as MenuItemVariant;
export const mapMenuItemPrice = (model: MenuItemPriceModel): MenuItemPrice => model.get({ plain: true }) as MenuItemPrice;
export const mapTaxCategory = (model: TaxCategoryModel): TaxCategory => model.get({ plain: true }) as TaxCategory;
export const mapModifierGroup = (model: ModifierGroupModel): ModifierGroup => model.get({ plain: true }) as ModifierGroup;
export const mapModifier = (model: ModifierModel): Modifier => model.get({ plain: true }) as Modifier;
export const mapMenuItemModifierGroup = (model: MenuItemModifierGroupModel): MenuItemModifierGroup => model.get({ plain: true }) as MenuItemModifierGroup;
export const mapMenuItemAvailability = (model: MenuItemAvailabilityModel): MenuItemAvailability => model.get({ plain: true }) as MenuItemAvailability;