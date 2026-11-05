import { Injectable, signal } from '@angular/core';

export type CustomerStatus = 'ACTIVE' | 'INACTIVE';
export type LoyaltyTier = 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM';
export type CustomerSegment = 'NEW' | 'RETURNING' | 'HIGH_VALUE' | 'AT_RISK';

export interface CommunicationPreferences {
  sms: boolean;
  email: boolean;
  whatsapp: boolean;
  marketing: boolean;
}

export interface LoyaltyAccount {
  memberSince: string;
  tier: LoyaltyTier;
  pointsBalance: number;
  lifetimePoints: number;
  redeemedPoints: number;
}

export interface LoyaltyTransaction {
  id: string;
  customerId: string;
  type: 'EARN' | 'REDEEM' | 'ADJUST';
  points: number;
  reference: string;
  date: string;
}

export interface Reward {
  id: string;
  name: string;
  pointsRequired: number;
  active: boolean;
}

export interface CustomerOrderHistory {
  id: string;
  orderNumber: string;
  date: string;
  outletId: string;
  amount: number;
  orderType: string;
  status: string;
}

export interface Customer {
  id: string;
  customerCode: string;
  name: string;
  phone: string;
  email: string;
  restaurant: string;
  status: CustomerStatus;
  loyaltyMember: boolean;
  loyalty: LoyaltyAccount;
  totalOrders: number;
  totalSpend: number;
  averageOrderValue: number;
  firstVisit: string;
  lastVisit: string;
  preferredOutletIds: string[];
  communicationPreferences: CommunicationPreferences;
  tags: string[];
  notes: string;
  segment: CustomerSegment;
  orderHistory: CustomerOrderHistory[];
  organization?: string;
  workspace?: string;
}

const customerSeed: Customer[] = [
  {
    id: 'c-101',
    customerCode: 'CUST-1001',
    name: 'Rahul Shah',
    phone: '+91 98980 12345',
    email: 'rahul.shah@example.com',
    restaurant: 'Royal Spice Restaurant',
    status: 'ACTIVE',
    loyaltyMember: true,
    loyalty: { memberSince: '2025-01-12', tier: 'GOLD', pointsBalance: 7650, lifetimePoints: 14200, redeemedPoints: 4200 },
    totalOrders: 18,
    totalSpend: 24850,
    averageOrderValue: 1380,
    firstVisit: '2025-02-18',
    lastVisit: '2026-09-18',
    preferredOutletIds: ['main-outlet'],
    communicationPreferences: { sms: true, email: true, whatsapp: true, marketing: false },
    tags: ['Regular', 'Weekend', 'Family'],
    notes: 'Prefers window seating and extra-spicy food.',
    segment: 'RETURNING',
    orderHistory: [
      { id: 'o-1', orderNumber: 'ORD-1042', date: '2026-09-18', outletId: 'main-outlet', amount: 1240, orderType: 'Dine In', status: 'Completed' },
      { id: 'o-2', orderNumber: 'ORD-0991', date: '2026-09-14', outletId: 'main-outlet', amount: 780, orderType: 'Takeaway', status: 'Completed' },
      { id: 'o-3', orderNumber: 'ORD-0912', date: '2026-09-03', outletId: 'main-outlet', amount: 520, orderType: 'Delivery', status: 'Completed' },
    ],
  },
  {
    id: 'c-102',
    customerCode: 'CUST-1002',
    name: 'Priya Mehta',
    phone: '+91 98765 43210',
    email: 'priya.mehta@example.com',
    restaurant: 'Royal Spice Restaurant',
    status: 'ACTIVE',
    loyaltyMember: true,
    loyalty: { memberSince: '2024-10-04', tier: 'SILVER', pointsBalance: 3600, lifetimePoints: 7800, redeemedPoints: 1800 },
    totalOrders: 9,
    totalSpend: 12400,
    averageOrderValue: 1377,
    firstVisit: '2024-10-15',
    lastVisit: '2026-09-16',
    preferredOutletIds: ['satellite-outlet'],
    communicationPreferences: { sms: false, email: true, whatsapp: true, marketing: true },
    tags: ['Vegetarian', 'High Value'],
    notes: 'Prefers vegetarian meals and sampling desserts.',
    segment: 'RETURNING',
    orderHistory: [
      { id: 'o-4', orderNumber: 'ORD-0887', date: '2026-09-16', outletId: 'satellite-outlet', amount: 980, orderType: 'Dine In', status: 'Completed' },
      { id: 'o-5', orderNumber: 'ORD-0812', date: '2026-09-08', outletId: 'satellite-outlet', amount: 1040, orderType: 'Takeaway', status: 'Completed' },
    ],
  },
  {
    id: 'c-103',
    customerCode: 'CUST-1003',
    name: 'Amit Patel',
    phone: '+91 99111 77888',
    email: 'amit.patel@example.com',
    restaurant: 'Royal Spice Restaurant',
    status: 'ACTIVE',
    loyaltyMember: true,
    loyalty: { memberSince: '2026-08-10', tier: 'BRONZE', pointsBalance: 980, lifetimePoints: 1200, redeemedPoints: 220 },
    totalOrders: 3,
    totalSpend: 3250,
    averageOrderValue: 1083,
    firstVisit: '2026-08-20',
    lastVisit: '2026-09-10',
    preferredOutletIds: ['main-outlet'],
    communicationPreferences: { sms: true, email: false, whatsapp: true, marketing: false },
    tags: ['New', 'Family'],
    notes: 'New customer; often orders family combo meals.',
    segment: 'NEW',
    orderHistory: [
      { id: 'o-6', orderNumber: 'ORD-0942', date: '2026-09-10', outletId: 'main-outlet', amount: 1180, orderType: 'Dine In', status: 'Completed' },
    ],
  },
  {
    id: 'c-104',
    customerCode: 'CUST-1004',
    name: 'Neha Shah',
    phone: '+91 98666 44012',
    email: 'neha.shah@example.com',
    restaurant: 'Royal Spice Restaurant',
    status: 'ACTIVE',
    loyaltyMember: true,
    loyalty: { memberSince: '2024-05-14', tier: 'PLATINUM', pointsBalance: 14220, lifetimePoints: 28600, redeemedPoints: 12100 },
    totalOrders: 27,
    totalSpend: 41700,
    averageOrderValue: 1544,
    firstVisit: '2023-11-08',
    lastVisit: '2026-09-20',
    preferredOutletIds: ['main-outlet', 'cafe-outlet'],
    communicationPreferences: { sms: true, email: true, whatsapp: true, marketing: true },
    tags: ['VIP', 'Weekend', 'High Value'],
    notes: 'Prefers premium items and special dietary guidance.',
    segment: 'HIGH_VALUE',
    orderHistory: [
      { id: 'o-7', orderNumber: 'ORD-1070', date: '2026-09-20', outletId: 'main-outlet', amount: 2100, orderType: 'Dine In', status: 'Completed' },
      { id: 'o-8', orderNumber: 'ORD-1019', date: '2026-09-12', outletId: 'cafe-outlet', amount: 1420, orderType: 'Delivery', status: 'Completed' },
    ],
  },
];

const loyaltyTransactions: LoyaltyTransaction[] = [
  { id: 'lt-1', customerId: 'c-101', type: 'EARN', points: 124, reference: 'ORD-1042', date: '2026-09-18' },
  { id: 'lt-2', customerId: 'c-101', type: 'EARN', points: 78, reference: 'ORD-0991', date: '2026-09-14' },
  { id: 'lt-3', customerId: 'c-101', type: 'REDEEM', points: -500, reference: 'REWARD-12', date: '2026-09-01' },
  { id: 'lt-4', customerId: 'c-102', type: 'EARN', points: 92, reference: 'ORD-0887', date: '2026-09-16' },
  { id: 'lt-5', customerId: 'c-104', type: 'EARN', points: 180, reference: 'ORD-1070', date: '2026-09-20' },
  { id: 'lt-6', customerId: 'c-104', type: 'REDEEM', points: -2000, reference: 'REWARD-08', date: '2026-09-11' },
];

const rewards: Reward[] = [
  { id: 'rw-1', name: '₹100 Off', pointsRequired: 500, active: true },
  { id: 'rw-2', name: 'Free Beverage', pointsRequired: 300, active: true },
  { id: 'rw-3', name: '10% Off', pointsRequired: 750, active: true },
];

@Injectable({ providedIn: 'root' })
export class CustomerService {
  readonly customers = signal<Customer[]>(customerSeed);
  readonly loyaltyTransactions = signal<LoyaltyTransaction[]>(loyaltyTransactions);
  readonly rewards = signal<Reward[]>(rewards);

  getAll(): Customer[] {
    return this.customers();
  }

  getById(id: string): Customer | undefined {
    return this.customers().find((customer) => customer.id === id);
  }

  getSummary() {
    const items = this.customers();
    const active = items.filter((customer) => customer.status === 'ACTIVE').length;
    const newThisMonth = items.filter((customer) => customer.firstVisit.startsWith('2026-09')).length;
    const returning = items.filter((customer) => customer.totalOrders > 2).length;
    const loyaltyMembers = items.filter((customer) => customer.loyaltyMember).length;
    const vipCustomers = items.filter((customer) => customer.totalSpend >= 25000).length;
    return {
      totalCustomers: items.length,
      activeCustomers: active,
      newThisMonth,
      returningCustomers: returning,
      loyaltyMembers,
      vipCustomers,
    };
  }

  getSegments(): CustomerSegment[] {
    return ['NEW', 'RETURNING', 'HIGH_VALUE', 'AT_RISK'];
  }

  getCustomerSegment(customer: Customer): CustomerSegment {
    if (customer.totalSpend >= 25000) return 'HIGH_VALUE';
    if (customer.totalOrders > 2) return 'RETURNING';
    if (customer.totalOrders <= 2) return 'NEW';
    return 'AT_RISK';
  }

  getTierProgress(customer: Customer): number {
    const tierMap = { BRONZE: 0, SILVER: 2000, GOLD: 6000, PLATINUM: 10000 };
    const current = tierMap[customer.loyalty.tier];
    const nextTier = customer.loyalty.tier === 'BRONZE' ? 2000 : customer.loyalty.tier === 'SILVER' ? 6000 : customer.loyalty.tier === 'GOLD' ? 10000 : 15000;
    return Math.min(100, Math.round(((customer.loyalty.pointsBalance - current) / (nextTier - current)) * 100));
  }

  filterCustomers(search: string, status: string, loyalty: string, tier: string, segment: string, outlet: string): Customer[] {
    const query = search.trim().toLowerCase();
    return this.customers().filter((customer) => {
      const matchesSearch = !query || [customer.name, customer.phone, customer.email, customer.customerCode].join(' ').toLowerCase().includes(query);
      const matchesStatus = status === 'All' || customer.status === status;
      const matchesLoyalty = loyalty === 'All' || (loyalty === 'Member' ? customer.loyaltyMember : !customer.loyaltyMember);
      const matchesTier = tier === 'All' || customer.loyalty.tier === tier;
      const matchesSegment = segment === 'All' || this.getCustomerSegment(customer) === segment;
      const matchesOutlet = outlet === 'All' || customer.preferredOutletIds.includes(outlet);
      return matchesSearch && matchesStatus && matchesLoyalty && matchesTier && matchesSegment && matchesOutlet;
    });
  }

  getCustomerLoyalty(customerId: string): LoyaltyTransaction[] {
    return this.loyaltyTransactions().filter((transaction) => transaction.customerId === customerId);
  }

  addCustomer(customer: Customer): void {
    this.customers.set([customer, ...this.customers()]);
  }

  create(customer: Customer): Customer {
    this.addCustomer(customer);
    return customer;
  }

  updateCustomer(customerId: string, updates: Partial<Customer>): void {
    this.customers.update((items) => items.map((customer) => customer.id === customerId ? { ...customer, ...updates } : customer));
  }

  update(customerId: string, updates: Partial<Customer>): Customer | undefined {
    const existing = this.getById(customerId);
    if (!existing) return undefined;
    const updated = { ...existing, ...updates };
    this.updateCustomer(customerId, updates);
    return updated;
  }

  delete(customerId: string): void {
    this.customers.update((items) => items.filter((customer) => customer.id !== customerId));
  }

  redeemReward(customerId: string, rewardId: string): void {
    const customer = this.customers().find((entry) => entry.id === customerId);
    const reward = this.rewards().find((entry) => entry.id === rewardId);
    if (!customer || !reward) return;
    if (customer.loyalty.pointsBalance < reward.pointsRequired) return;
    this.updateCustomer(customerId, {
      loyalty: {
        ...customer.loyalty,
        pointsBalance: customer.loyalty.pointsBalance - reward.pointsRequired,
        redeemedPoints: customer.loyalty.redeemedPoints + reward.pointsRequired,
      },
    });
  }
}
