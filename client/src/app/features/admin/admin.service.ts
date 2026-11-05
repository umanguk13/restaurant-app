import { Injectable, signal } from '@angular/core';

export type OutletType = 'Restaurant' | 'Cafe' | 'QSR' | 'Cloud Kitchen' | 'Food Court';
export type AdministrativeStatus = 'ACTIVE' | 'INACTIVE';
export type OperationalStatus = 'OPEN' | 'CLOSED' | 'TEMPORARILY_CLOSED';
export type DayStatus = 'OPEN' | 'CLOSED';

export interface RestaurantProfile {
  id: string;
  name: string;
  businessName: string;
  code: string;
  businessType: string;
  cuisineType: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  status: AdministrativeStatus;
  establishmentDate: string;
  registrationId: string;
}

export interface Outlet {
  id: string;
  restaurantId: string;
  name: string;
  code: string;
  type: OutletType;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  manager: string;
  timezone: string;
  adminStatus: AdministrativeStatus;
  operationalStatus: OperationalStatus;
}

export interface ServiceWindow {
  label: string;
  open: string;
  close: string;
}

export interface OperatingHoursDay {
  day: string;
  status: DayStatus;
  windows: ServiceWindow[];
}

export interface TableRecord {
  id: string;
  name: string;
  section: string;
  capacity: number;
  status: 'Available' | 'Occupied' | 'Reserved' | 'Cleaning' | 'Disabled';
}

export interface SectionRecord {
  id: string;
  name: string;
  active: boolean;
}

export interface ServiceConfig {
  name: string;
  enabled: boolean;
  note: string;
}

export interface KitchenStation {
  id: string;
  name: string;
  active: boolean;
}

export interface BillingConfig {
  invoicePrefix: string;
  currency: string;
  decimalPlaces: number;
  serviceChargeEnabled: boolean;
  discountEnabled: boolean;
  taxDisplayEnabled: boolean;
}

export interface BrandingConfig {
  displayName: string;
  primaryColor: string;
  secondaryColor: string;
  logoText: string;
}

const restaurantProfile: RestaurantProfile = {
  id: 'r-001',
  name: 'Royal Spice Restaurant',
  businessName: 'Royal Spice Hospitality Pvt. Ltd.',
  code: 'RST-001',
  businessType: 'Fine Dining',
  cuisineType: 'North Indian, Chinese, Continental',
  phone: '+91 98765 43210',
  email: 'hello@royalspice.in',
  website: 'https://royalspice.in',
  address: 'MG Road, Navrangpura',
  city: 'Ahmedabad',
  state: 'Gujarat',
  country: 'India',
  postalCode: '380009',
  status: 'ACTIVE',
  establishmentDate: '2018-11-08',
  registrationId: 'GST-24ABCDE1234F1Z5',
};

const restaurantSeed: RestaurantProfile[] = [
  restaurantProfile,
  { ...restaurantProfile, id: 'r-002', name: 'Cedar & Wok', businessName: 'Cedar Hospitality LLP', code: 'RST-002', businessType: 'Casual Dining', cuisineType: 'Asian Fusion', email: 'hello@cedarwok.in', city: 'Pune', state: 'Maharashtra', address: 'Koregaon Park', status: 'ACTIVE' },
  { ...restaurantProfile, id: 'r-003', name: 'Harbor Table', businessName: 'Harbor Table Foods Pvt. Ltd.', code: 'RST-003', businessType: 'Cafe', cuisineType: 'Bakery and Coffee', email: 'hello@harbortable.in', city: 'Goa', state: 'Goa', address: 'Panaji Waterfront', status: 'INACTIVE' },
];

const outletSeed: Outlet[] = [
  { id: 'out-001', restaurantId: 'r-001', name: 'Main Outlet', code: 'OUT-001', type: 'Restaurant', phone: '+91 98980 72617', email: 'main@royalspice.in', address: 'MG Road', city: 'Ahmedabad', state: 'Gujarat', postalCode: '380009', manager: 'Aditi Shah', timezone: 'Asia/Kolkata', adminStatus: 'ACTIVE', operationalStatus: 'OPEN' },
  { id: 'out-002', restaurantId: 'r-001', name: 'Satellite Outlet', code: 'OUT-002', type: 'Cafe', phone: '+91 98114 89020', email: 'satellite@royalspice.in', address: 'Satellite Road', city: 'Ahmedabad', state: 'Gujarat', postalCode: '380015', manager: 'Rohan Mehta', timezone: 'Asia/Kolkata', adminStatus: 'ACTIVE', operationalStatus: 'OPEN' },
  { id: 'out-003', restaurantId: 'r-002', name: 'Cedar Express', code: 'OUT-003', type: 'QSR', phone: '+91 98790 11223', email: 'express@cedarwok.in', address: 'FC Road', city: 'Pune', state: 'Maharashtra', postalCode: '411004', manager: 'Nisha Patel', timezone: 'Asia/Kolkata', adminStatus: 'ACTIVE', operationalStatus: 'OPEN' },
];

const operatingHours: OperatingHoursDay[] = [
  { day: 'Monday', status: 'OPEN', windows: [{ label: 'Lunch', open: '11:00', close: '15:30' }, { label: 'Dinner', open: '18:30', close: '23:00' }] },
  { day: 'Tuesday', status: 'OPEN', windows: [{ label: 'Lunch', open: '11:00', close: '15:30' }, { label: 'Dinner', open: '18:30', close: '23:00' }] },
  { day: 'Wednesday', status: 'OPEN', windows: [{ label: 'Lunch', open: '11:00', close: '15:30' }, { label: 'Dinner', open: '18:30', close: '23:00' }] },
  { day: 'Thursday', status: 'OPEN', windows: [{ label: 'Lunch', open: '11:00', close: '15:30' }, { label: 'Dinner', open: '18:30', close: '23:00' }] },
  { day: 'Friday', status: 'OPEN', windows: [{ label: 'Lunch', open: '11:00', close: '15:30' }, { label: 'Dinner', open: '18:30', close: '23:30' }] },
  { day: 'Saturday', status: 'OPEN', windows: [{ label: 'Lunch', open: '10:30', close: '15:30' }, { label: 'Dinner', open: '18:00', close: '23:30' }] },
  { day: 'Sunday', status: 'OPEN', windows: [{ label: 'Brunch', open: '09:30', close: '15:00' }, { label: 'Dinner', open: '18:00', close: '23:00' }] },
];

const sections: SectionRecord[] = [
  { id: 'sec-1', name: 'Indoor', active: true },
  { id: 'sec-2', name: 'Outdoor', active: true },
  { id: 'sec-3', name: 'Family Area', active: true },
  { id: 'sec-4', name: 'Private Dining', active: false },
];

const tables: TableRecord[] = [
  { id: 'tbl-1', name: 'T-01', section: 'Indoor', capacity: 4, status: 'Available' },
  { id: 'tbl-2', name: 'T-02', section: 'Indoor', capacity: 2, status: 'Occupied' },
  { id: 'tbl-3', name: 'T-03', section: 'Outdoor', capacity: 6, status: 'Available' },
  { id: 'tbl-4', name: 'T-04', section: 'Family Area', capacity: 8, status: 'Reserved' },
];

const serviceConfigs: ServiceConfig[] = [
  { name: 'Dine-in', enabled: true, note: 'Standard dine-in service' },
  { name: 'Takeaway', enabled: true, note: 'Kitchen pickup ready' },
  { name: 'Delivery', enabled: true, note: 'Third-party support via dispatch' },
  { name: 'Pickup', enabled: true, note: 'Quick service pickup' },
  { name: 'Online Ordering', enabled: false, note: 'Demo-only configuration' },
];

const kitchenStations: KitchenStation[] = [
  { id: 'ks-1', name: 'Hot Kitchen', active: true },
  { id: 'ks-2', name: 'Cold Kitchen', active: true },
  { id: 'ks-3', name: 'Beverage', active: true },
  { id: 'ks-4', name: 'Dessert', active: true },
];

const billingConfig: BillingConfig = {
  invoicePrefix: 'INV-',
  currency: 'INR',
  decimalPlaces: 2,
  serviceChargeEnabled: true,
  discountEnabled: true,
  taxDisplayEnabled: true,
};

const branding: BrandingConfig = {
  displayName: 'Royal Spice Restaurant',
  primaryColor: '#f97316',
  secondaryColor: '#0f172a',
  logoText: 'RS',
};

@Injectable({ providedIn: 'root' })
export class AdminService {
  readonly restaurants = signal<RestaurantProfile[]>(restaurantSeed);
  readonly restaurant = signal<RestaurantProfile>(restaurantProfile);
  readonly outlets = signal<Outlet[]>(outletSeed);
  readonly operatingHours = signal<OperatingHoursDay[]>(operatingHours);
  readonly sections = signal<SectionRecord[]>(sections);
  readonly tables = signal<TableRecord[]>(tables);
  readonly services = signal<ServiceConfig[]>(serviceConfigs);
  readonly kitchenStations = signal<KitchenStation[]>(kitchenStations);
  readonly billing = signal<BillingConfig>(billingConfig);
  readonly branding = signal<BrandingConfig>(branding);

  getConfigurationCompleteness() {
    const values = [
      !!this.restaurant().name,
      this.outlets().length > 0,
      this.operatingHours().length > 0,
      this.sections().length > 0,
      this.services().some((service) => service.enabled),
      this.kitchenStations().length > 0,
      !!this.billing().invoicePrefix,
      !!this.branding().displayName,
    ];
    return {
      score: Math.round((values.filter(Boolean).length / values.length) * 100),
      complete: values.filter(Boolean).length,
      total: values.length,
    };
  }

  addOutlet(outlet: Outlet): void {
    this.outlets.set([outlet, ...this.outlets()]);
  }

  getRestaurant(id: string): RestaurantProfile | undefined {
    return this.restaurants().find((restaurant) => restaurant.id === id);
  }

  saveRestaurant(profile: RestaurantProfile): void {
    this.restaurants.update((current) => {
      const exists = current.some((restaurant) => restaurant.id === profile.id);
      return exists ? current.map((restaurant) => restaurant.id === profile.id ? profile : restaurant) : [profile, ...current];
    });
    this.restaurant.set(profile);
  }

  getOutlet(id: string): Outlet | undefined {
    return this.outlets().find((outlet) => outlet.id === id);
  }

  saveOutlet(outlet: Outlet): void {
    this.outlets.update((current) => current.some((item) => item.id === outlet.id)
      ? current.map((item) => item.id === outlet.id ? outlet : item)
      : [outlet, ...current]);
  }

  updateRestaurant(profile: Partial<RestaurantProfile>): void {
    this.restaurant.update((current) => ({ ...current, ...profile }));
  }

  addTable(table: TableRecord): void {
    this.tables.set([table, ...this.tables()]);
  }

  addSection(section: SectionRecord): void {
    this.sections.set([section, ...this.sections()]);
  }
}
