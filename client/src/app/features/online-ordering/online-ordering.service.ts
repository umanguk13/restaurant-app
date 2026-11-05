import { Injectable, signal } from '@angular/core';

export type OrderingSource = 'online' | 'qr';
export type OrderType = 'dine-in' | 'pickup' | 'delivery';
export type OrderStatus = 'PLACED' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'COMPLETED';
export type PaymentMethod = 'Cash' | 'UPI' | 'Card' | 'Pay at Counter';

export interface MenuModifier {
  id: string;
  label: string;
  price: number;
  required?: boolean;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  available: boolean;
  popular?: boolean;
  veg?: boolean;
  modifiers: MenuModifier[];
}

export interface OrderContext {
  source: OrderingSource;
  restaurantId: string;
  outletId: string;
  orderType: OrderType;
  tableId?: string;
  tableNumber?: string;
}

export interface CartLine {
  itemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  modifiers: string[];
  note: string;
}

export interface OrderRecord {
  orderNumber: string;
  restaurant: string;
  outlet: string;
  orderType: OrderType;
  tableNumber?: string;
  status: OrderStatus;
  total: number;
  paymentMethod: PaymentMethod;
  createdAt: string;
}

const menuSeed: MenuItem[] = [
  { id: 'paneer-tikka', name: 'Paneer Tikka', description: 'Char-grilled cottage cheese with tandoori spices.', category: 'Starters', price: 320, available: true, popular: true, veg: true, modifiers: [{ id: 'm-1', label: 'Spice', price: 0, required: false }, { id: 'm-2', label: 'Extra sauce', price: 40 }] },
  { id: 'butter-chicken', name: 'Butter Chicken', description: 'Creamy tomato gravy with roasted chicken.', category: 'Main Course', price: 420, available: true, popular: true, veg: false, modifiers: [{ id: 'm-3', label: 'Rice', price: 80 }, { id: 'm-4', label: 'Naan', price: 50 }] },
  { id: 'veg-biryani', name: 'Veg Biryani', description: 'Fragrant basmati rice with vegetables and saffron.', category: 'Rice', price: 260, available: true, veg: true, modifiers: [{ id: 'm-5', label: 'Raita', price: 40 }, { id: 'm-6', label: 'Spice level', price: 0 }] },
  { id: 'butter-naan', name: 'Butter Naan', description: 'Soft tandoor-baked naan brushed with butter.', category: 'Breads', price: 80, available: true, popular: true, modifiers: [] },
  { id: 'mango-lassi', name: 'Mango Lassi', description: 'A refreshing yogurt-based mango drink.', category: 'Beverages', price: 120, available: true, modifiers: [] },
  { id: 'gulab-jamun', name: 'Gulab Jamun', description: 'Warm saffron syrup dessert with a soft finish.', category: 'Desserts', price: 140, available: false, modifiers: [] },
];

const qrSeed = [
  { id: 'qr-101', table: 'Table 12', outlet: 'Main Outlet', status: 'Active' },
  { id: 'qr-102', table: 'Table 5', outlet: 'Main Outlet', status: 'Expired' },
  { id: 'qr-103', table: 'Pickup', outlet: 'Cafe Outlet', status: 'Active' },
];

@Injectable({ providedIn: 'root' })
export class OnlineOrderingService {
  readonly restaurant = signal({
    id: 'royal-spice',
    name: 'Royal Spice Restaurant',
    description: 'Gujarati • North Indian • Chinese',
    cuisine: 'Gujarati • North Indian • Chinese',
    outlet: 'Main Outlet',
    city: 'Ahmedabad',
    operatingStatus: 'Open',
    eta: '20-25 min',
    serviceModes: ['Pickup', 'Delivery', 'Dine-in'],
  });

  readonly menu = signal<MenuItem[]>(menuSeed);
  readonly cart = signal<CartLine[]>([]);
  readonly currentOrder = signal<OrderRecord | null>(null);
  readonly qrCodes = signal(qrSeed);

  addToCart(item: MenuItem, quantity: number, modifiers: string[], note: string): void {
    const existing = this.cart().find((entry) => entry.itemId === item.id && entry.note === note && entry.modifiers.join('|') === modifiers.join('|'));
    if (existing) {
      this.cart.update((items) => items.map((entry) => entry.itemId === item.id && entry.note === note && entry.modifiers.join('|') === modifiers.join('|') ? { ...entry, quantity: entry.quantity + quantity } : entry));
      return;
    }

    this.cart.update((items) => [
      ...items,
      { itemId: item.id, name: item.name, unitPrice: item.price, quantity, modifiers, note },
    ]);
  }

  updateQuantity(itemId: string, delta: number): void {
    this.cart.update((items) => items.flatMap((item) => {
      if (item.itemId !== itemId) return [item];
      const nextQuantity = item.quantity + delta;
      return nextQuantity > 0 ? [{ ...item, quantity: nextQuantity }] : [];
    }));
  }

  removeItem(itemId: string): void {
    this.cart.update((items) => items.filter((item) => item.itemId !== itemId));
  }

  clearCart(): void {
    this.cart.set([]);
  }

  getSubtotal(): number {
    return this.cart().reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  }

  getTax(): number {
    return this.getSubtotal() * 0.05;
  }

  getTotal(): number {
    return this.getSubtotal() + this.getTax();
  }

  hasUnavailableItems(): boolean {
    return this.menu().some((item) => !item.available);
  }

  validateCart(): string[] {
    const errors: string[] = [];
    if (this.cart().length === 0) errors.push('Cart is empty.');
    if (this.hasUnavailableItems()) errors.push('One or more items are unavailable.');
    return errors;
  }

  placeOrder(context: OrderContext, customerName: string, phone: string, paymentMethod: PaymentMethod): OrderRecord {
    const orderNumber = `ORD-${Math.floor(10000 + Math.random() * 90000)}`;
    const created: OrderRecord = {
      orderNumber,
      restaurant: 'Royal Spice Restaurant',
      outlet: context.outletId === 'main-outlet' ? 'Main Outlet' : 'Cafe Outlet',
      orderType: context.orderType,
      tableNumber: context.tableNumber,
      paymentMethod,
      status: 'CONFIRMED',
      total: this.getTotal(),
      createdAt: new Date().toISOString(),
    };
    this.currentOrder.set(created);
    this.clearCart();
    return created;
  }

  getQrContext(): { status: 'valid' | 'invalid'; message?: string } {
    return { status: 'valid' };
  }
}
