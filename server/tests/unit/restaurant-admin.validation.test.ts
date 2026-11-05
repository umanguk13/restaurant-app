import { notificationSettingsSchema, outletSettingsSchema, restaurantSettingsSchema } from '../../src/modules/restaurant-admin/presentation/validators';

describe('restaurant admin validation', () => {
  it('accepts an overnight business-hours schedule', () => {
    const result = restaurantSettingsSchema.validate({
      businessHours: {
        days: [
          { dayOfWeek: 'FRIDAY', enabled: true, periods: [{ openTime: '22:00', closeTime: '02:00' }] },
        ],
      },
    });

    expect(result.error).toBeUndefined();
  });

  it('rejects an invalid business-hours period with matching open and close times', () => {
    const result = restaurantSettingsSchema.validate({
      businessHours: {
        days: [
          { dayOfWeek: 'FRIDAY', enabled: true, periods: [{ openTime: '10:00', closeTime: '10:00' }] },
        ],
      },
    });

    expect(result.error).toBeDefined();
  });

  it('rejects minimum order amounts above the maximum', () => {
    const result = restaurantSettingsSchema.validate({
      onlineOrderingConfiguration: {
        enabled: true,
        acceptOrders: true,
        acceptPreorders: false,
        minimumOrderAmount: 500,
        maximumOrderAmount: 100,
        estimatedPreparationMinutes: 30,
        deliveryEnabled: true,
        pickupEnabled: true,
      },
    });

    expect(result.error).toBeDefined();
  });

  it('rejects unknown fields in notification settings', () => {
    const result = notificationSettingsSchema.validate({
      emailEnabled: true,
      apiKey: 'secret',
    });

    expect(result.error).toBeDefined();
  });

  it('accepts outlet-specific receipt and timing configuration', () => {
    const result = outletSettingsSchema.validate({
      displayName: 'Bar Counter',
      code: 'bar-counter',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      openingTime: '10:00',
      closingTime: '23:00',
      capacity: 40,
      defaultPreparationTime: 15,
      receiptHeader: 'Welcome',
      receiptFooter: 'Thank you',
    });

    expect(result.error).toBeUndefined();
  });
});