export type UUID = string;

export type LifecycleStatus = 'ACTIVE' | 'INACTIVE';
export type DayOfWeek = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';
export type OrderNumberResetFrequency = 'NEVER' | 'DAILY' | 'MONTHLY' | 'YEARLY';

export interface BaseSettingsEntity {
  id: UUID;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date | null;
}

export interface AddressValue {
  line1: string;
  line2?: string | null;
  city: string;
  state?: string | null;
  country: string;
  postalCode?: string | null;
}

export interface BusinessHoursPeriod {
  label?: string | null;
  openTime: string;
  closeTime: string;
}

export interface BusinessHoursDaySchedule {
  dayOfWeek: DayOfWeek;
  enabled: boolean;
  periods: BusinessHoursPeriod[];
}

export interface BusinessHoursSchedule {
  days: BusinessHoursDaySchedule[];
}

export interface ServiceConfiguration {
  dineIn: boolean;
  takeaway: boolean;
  delivery: boolean;
  pickup: boolean;
  onlineOrdering: boolean;
  qrOrdering: boolean;
}

export interface ReceiptConfiguration {
  receiptHeader?: string | null;
  receiptFooter?: string | null;
  showRestaurantAddress: boolean;
  showOutletAddress: boolean;
  showCustomerPhone: boolean;
  showTaxBreakdown: boolean;
  showDiscount: boolean;
  showOrderNumber: boolean;
}

export interface OrderNumberConfiguration {
  prefix: string;
  startingNumber: number;
  resetFrequency: OrderNumberResetFrequency;
}

export interface KitchenConfiguration {
  kotEnabled: boolean;
  autoPrintKot: boolean;
  showCustomerName: boolean;
  showTableNumber: boolean;
  showOrderType: boolean;
  showModifiers: boolean;
  defaultPreparationTime?: number | null;
}

export interface OnlineOrderingConfiguration {
  enabled: boolean;
  acceptOrders: boolean;
  acceptPreorders: boolean;
  minimumOrderAmount?: number | null;
  maximumOrderAmount?: number | null;
  estimatedPreparationMinutes?: number | null;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
}

export interface QrConfiguration {
  qrOrderingEnabled: boolean;
  tableOrderingEnabled: boolean;
  allowGuestOrdering: boolean;
  requireCustomerName: boolean;
  requireCustomerPhone: boolean;
}

export interface TaxConfiguration {
  taxEnabled: boolean;
  taxInclusivePricing: boolean;
  defaultTaxRate: number;
}

export interface RestaurantSettings extends BaseSettingsEntity {
  restaurantId: UUID;
  status: LifecycleStatus;
  displayName?: string | null;
  legalName?: string | null;
  description?: string | null;
  logoUrl?: string | null;
  website?: string | null;
  email?: string | null;
  phone?: string | null;
  supportEmail?: string | null;
  currency: string;
  timezone: string;
  locale: string;
  dateFormat?: string | null;
  timeFormat?: string | null;
  taxRegistrationNumber?: string | null;
  businessRegistrationNumber?: string | null;
  address?: AddressValue | null;
  businessHours?: BusinessHoursSchedule | null;
  serviceConfiguration?: ServiceConfiguration | null;
  receiptConfiguration?: ReceiptConfiguration | null;
  orderNumberConfiguration?: OrderNumberConfiguration | null;
  kitchenConfiguration?: KitchenConfiguration | null;
  onlineOrderingConfiguration?: OnlineOrderingConfiguration | null;
  qrConfiguration?: QrConfiguration | null;
  taxConfiguration?: TaxConfiguration | null;
}

export interface OutletSettings extends BaseSettingsEntity {
  outletId: UUID;
  status: LifecycleStatus;
  displayName?: string | null;
  code?: string | null;
  phone?: string | null;
  email?: string | null;
  description?: string | null;
  address?: AddressValue | null;
  currency: string;
  timezone: string;
  openingTime?: string | null;
  closingTime?: string | null;
  capacity?: number | null;
  defaultPreparationTime?: number | null;
  receiptHeader?: string | null;
  receiptFooter?: string | null;
  businessHours?: BusinessHoursSchedule | null;
  serviceConfiguration?: ServiceConfiguration | null;
  receiptConfiguration?: ReceiptConfiguration | null;
  orderNumberConfiguration?: OrderNumberConfiguration | null;
  kitchenConfiguration?: KitchenConfiguration | null;
  qrConfiguration?: QrConfiguration | null;
}

export interface NotificationSettings extends BaseSettingsEntity {
  restaurantId: UUID;
  status: LifecycleStatus;
  emailEnabled: boolean;
  smsEnabled: boolean;
  whatsappEnabled: boolean;
  pushEnabled: boolean;
}

export interface RestaurantSettingsUpdateInput {
  status?: LifecycleStatus;
  displayName?: string | null;
  legalName?: string | null;
  description?: string | null;
  logoUrl?: string | null;
  website?: string | null;
  email?: string | null;
  phone?: string | null;
  supportEmail?: string | null;
  currency?: string;
  timezone?: string;
  locale?: string;
  dateFormat?: string | null;
  timeFormat?: string | null;
  taxRegistrationNumber?: string | null;
  businessRegistrationNumber?: string | null;
  address?: AddressValue | null;
  businessHours?: BusinessHoursSchedule | null;
  serviceConfiguration?: ServiceConfiguration | null;
  receiptConfiguration?: ReceiptConfiguration | null;
  orderNumberConfiguration?: OrderNumberConfiguration | null;
  kitchenConfiguration?: KitchenConfiguration | null;
  onlineOrderingConfiguration?: OnlineOrderingConfiguration | null;
  qrConfiguration?: QrConfiguration | null;
  taxConfiguration?: TaxConfiguration | null;
}

export interface OutletSettingsUpdateInput {
  status?: LifecycleStatus;
  displayName?: string | null;
  code?: string | null;
  phone?: string | null;
  email?: string | null;
  description?: string | null;
  address?: AddressValue | null;
  currency?: string;
  timezone?: string;
  openingTime?: string | null;
  closingTime?: string | null;
  capacity?: number | null;
  defaultPreparationTime?: number | null;
  receiptHeader?: string | null;
  receiptFooter?: string | null;
  businessHours?: BusinessHoursSchedule | null;
  serviceConfiguration?: ServiceConfiguration | null;
  receiptConfiguration?: ReceiptConfiguration | null;
  orderNumberConfiguration?: OrderNumberConfiguration | null;
  kitchenConfiguration?: KitchenConfiguration | null;
  qrConfiguration?: QrConfiguration | null;
}

export interface NotificationSettingsUpdateInput {
  status?: LifecycleStatus;
  emailEnabled?: boolean;
  smsEnabled?: boolean;
  whatsappEnabled?: boolean;
  pushEnabled?: boolean;
}