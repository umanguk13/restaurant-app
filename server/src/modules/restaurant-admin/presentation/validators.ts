import { Joi } from '../../../shared/validation/validation';

const uuid = Joi.string().guid({ version: ['uuidv4', 'uuidv5'] });
const status = Joi.string().valid('ACTIVE', 'INACTIVE');
const currency = Joi.string().trim().uppercase().length(3);
const time = Joi.string().pattern(/^([01]\d|2[0-3]):[0-5]\d$/);

function isOvernightPeriodValid(openTime: string, closeTime: string): boolean {
  return openTime !== closeTime;
}

const addressSchema = Joi.object({
  line1: Joi.string().trim().min(2).max(250).required(),
  line2: Joi.string().trim().max(250).allow(null, '').optional(),
  city: Joi.string().trim().min(2).max(120).required(),
  state: Joi.string().trim().max(120).allow(null, '').optional(),
  country: Joi.string().trim().min(2).max(120).required(),
  postalCode: Joi.string().trim().max(20).allow(null, '').optional(),
}).unknown(false);

const businessHoursPeriodSchema = Joi.object({
  label: Joi.string().trim().max(120).allow(null, '').optional(),
  openTime: time.required(),
  closeTime: time.required(),
}).custom((value, helpers) => {
  if (!isOvernightPeriodValid(value.openTime, value.closeTime)) {
    return helpers.error('any.invalid');
  }
  return value;
}).unknown(false);

const businessHoursDaySchema = Joi.object({
  dayOfWeek: Joi.string().valid('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY').required(),
  enabled: Joi.boolean().required(),
  periods: Joi.array().items(businessHoursPeriodSchema).default([]),
}).custom((value, helpers) => {
  if (value.enabled && value.periods.length === 0) {
    return helpers.error('any.invalid');
  }
  return value;
}).unknown(false);

const businessHoursSchema = Joi.object({
  days: Joi.array().items(businessHoursDaySchema).min(1).required(),
}).unknown(false);

const serviceConfigurationSchema = Joi.object({
  dineIn: Joi.boolean().required(),
  takeaway: Joi.boolean().required(),
  delivery: Joi.boolean().required(),
  pickup: Joi.boolean().required(),
  onlineOrdering: Joi.boolean().required(),
  qrOrdering: Joi.boolean().required(),
}).unknown(false);

const receiptConfigurationSchema = Joi.object({
  receiptHeader: Joi.string().trim().max(250).allow(null, '').optional(),
  receiptFooter: Joi.string().trim().max(250).allow(null, '').optional(),
  showRestaurantAddress: Joi.boolean().required(),
  showOutletAddress: Joi.boolean().required(),
  showCustomerPhone: Joi.boolean().required(),
  showTaxBreakdown: Joi.boolean().required(),
  showDiscount: Joi.boolean().required(),
  showOrderNumber: Joi.boolean().required(),
}).unknown(false);

const orderNumberConfigurationSchema = Joi.object({
  prefix: Joi.string().trim().min(1).max(20).required(),
  startingNumber: Joi.number().integer().min(1).required(),
  resetFrequency: Joi.string().valid('NEVER', 'DAILY', 'MONTHLY', 'YEARLY').required(),
}).unknown(false);

const kitchenConfigurationSchema = Joi.object({
  kotEnabled: Joi.boolean().required(),
  autoPrintKot: Joi.boolean().required(),
  showCustomerName: Joi.boolean().required(),
  showTableNumber: Joi.boolean().required(),
  showOrderType: Joi.boolean().required(),
  showModifiers: Joi.boolean().required(),
  defaultPreparationTime: Joi.number().integer().min(0).max(1440).allow(null).optional(),
}).unknown(false);

const onlineOrderingConfigurationSchema = Joi.object({
  enabled: Joi.boolean().required(),
  acceptOrders: Joi.boolean().required(),
  acceptPreorders: Joi.boolean().required(),
  minimumOrderAmount: Joi.number().min(0).allow(null).optional(),
  maximumOrderAmount: Joi.number().min(0).allow(null).optional(),
  estimatedPreparationMinutes: Joi.number().integer().min(0).max(1440).allow(null).optional(),
  deliveryEnabled: Joi.boolean().required(),
  pickupEnabled: Joi.boolean().required(),
}).custom((value, helpers) => {
  if (value.minimumOrderAmount != null && value.maximumOrderAmount != null && value.minimumOrderAmount > value.maximumOrderAmount) {
    return helpers.error('any.invalid');
  }
  return value;
}).unknown(false);

const qrConfigurationSchema = Joi.object({
  qrOrderingEnabled: Joi.boolean().required(),
  tableOrderingEnabled: Joi.boolean().required(),
  allowGuestOrdering: Joi.boolean().required(),
  requireCustomerName: Joi.boolean().required(),
  requireCustomerPhone: Joi.boolean().required(),
}).unknown(false);

const taxConfigurationSchema = Joi.object({
  taxEnabled: Joi.boolean().required(),
  taxInclusivePricing: Joi.boolean().required(),
  defaultTaxRate: Joi.number().min(0).max(100).required(),
}).unknown(false);

function settingsBodySchema() {
  return Joi.object({
    status: status.optional(),
    displayName: Joi.string().trim().max(200).allow(null, '').optional(),
    legalName: Joi.string().trim().max(250).allow(null, '').optional(),
    description: Joi.string().trim().max(500).allow(null, '').optional(),
    logoUrl: Joi.string().uri().max(500).allow(null, '').optional(),
    website: Joi.string().uri().max(250).allow(null, '').optional(),
    email: Joi.string().email().allow(null, '').optional(),
    phone: Joi.string().trim().max(30).allow(null, '').optional(),
    supportEmail: Joi.string().email().allow(null, '').optional(),
    currency: currency.optional(),
    timezone: Joi.string().trim().min(2).max(80).optional(),
    locale: Joi.string().trim().min(2).max(20).optional(),
    dateFormat: Joi.string().trim().max(40).allow(null, '').optional(),
    timeFormat: Joi.string().trim().max(10).allow(null, '').optional(),
    taxRegistrationNumber: Joi.string().trim().max(80).allow(null, '').optional(),
    businessRegistrationNumber: Joi.string().trim().max(80).allow(null, '').optional(),
    address: addressSchema.allow(null).optional(),
    businessHours: businessHoursSchema.allow(null).optional(),
    serviceConfiguration: serviceConfigurationSchema.allow(null).optional(),
    receiptConfiguration: receiptConfigurationSchema.allow(null).optional(),
    orderNumberConfiguration: orderNumberConfigurationSchema.allow(null).optional(),
    kitchenConfiguration: kitchenConfigurationSchema.allow(null).optional(),
    onlineOrderingConfiguration: onlineOrderingConfigurationSchema.allow(null).optional(),
    qrConfiguration: qrConfigurationSchema.allow(null).optional(),
    taxConfiguration: taxConfigurationSchema.allow(null).optional(),
  }).min(1).unknown(false);
}

function outletSettingsBodySchema() {
  return Joi.object({
    status: status.optional(),
    displayName: Joi.string().trim().max(200).allow(null, '').optional(),
    code: Joi.string().trim().min(2).max(80).allow(null, '').optional(),
    phone: Joi.string().trim().max(30).allow(null, '').optional(),
    email: Joi.string().email().allow(null, '').optional(),
    description: Joi.string().trim().max(500).allow(null, '').optional(),
    currency: currency.optional(),
    timezone: Joi.string().trim().min(2).max(80).optional(),
    openingTime: time.allow(null, '').optional(),
    closingTime: time.allow(null, '').optional(),
    capacity: Joi.number().integer().min(0).allow(null).optional(),
    defaultPreparationTime: Joi.number().integer().min(0).max(1440).allow(null).optional(),
    receiptHeader: Joi.string().trim().max(250).allow(null, '').optional(),
    receiptFooter: Joi.string().trim().max(250).allow(null, '').optional(),
    address: addressSchema.allow(null).optional(),
    businessHours: businessHoursSchema.allow(null).optional(),
    serviceConfiguration: serviceConfigurationSchema.allow(null).optional(),
    receiptConfiguration: receiptConfigurationSchema.allow(null).optional(),
    orderNumberConfiguration: orderNumberConfigurationSchema.allow(null).optional(),
    kitchenConfiguration: kitchenConfigurationSchema.allow(null).optional(),
    qrConfiguration: qrConfigurationSchema.allow(null).optional(),
  }).min(1).unknown(false);
}

function notificationBodySchema() {
  return Joi.object({
    status: status.optional(),
    emailEnabled: Joi.boolean().optional(),
    smsEnabled: Joi.boolean().optional(),
    whatsappEnabled: Joi.boolean().optional(),
    pushEnabled: Joi.boolean().optional(),
  }).min(1).unknown(false);
}

export const restaurantSettingsParamsSchema = Joi.object({ restaurantId: uuid.required() }).unknown(false);
export const outletSettingsParamsSchema = Joi.object({ outletId: uuid.required() }).unknown(false);
export const notificationSettingsParamsSchema = restaurantSettingsParamsSchema;

export const restaurantSettingsSchema = settingsBodySchema();
export const outletSettingsSchema = outletSettingsBodySchema();
export const notificationSettingsSchema = notificationBodySchema();