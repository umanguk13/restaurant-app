import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { MenuItem, OnlineOrderingService, OrderContext, OrderType, PaymentMethod } from './online-ordering.service';

@Component({
  selector: 'app-online-ordering',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './online-ordering.component.html',
  styleUrl: './online-ordering.component.scss',
})
export class OnlineOrderingComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly orderingService = new OnlineOrderingService();

  readonly restaurant = this.orderingService.restaurant;
  readonly menu = this.orderingService.menu;
  readonly cart = this.orderingService.cart;
  readonly currentOrder = this.orderingService.currentOrder;
  readonly qrCodes = this.orderingService.qrCodes;
  readonly searchText = signal('');
  readonly selectedCategory = signal('All');
  readonly selectedItem = signal<MenuItem | null>(null);
  readonly activeView = signal<'landing' | 'menu' | 'cart' | 'checkout' | 'confirm' | 'track' | 'qr'>('landing');
  readonly orderType = signal<OrderType>('pickup');
  readonly customerName = signal('Rahul Shah');
  readonly mobile = signal('+91 98765 43210');
  readonly email = signal('rahul@example.com');
  readonly paymentMethod = signal<PaymentMethod>('Pay at Counter');
  readonly orderNote = signal('');

  readonly context = computed(() => {
    const params = this.route.snapshot.paramMap;
    const restaurantId = params.get('restaurantSlug') || this.restaurant().id;
    const outletId = params.get('outletSlug') || 'main-outlet';
    const tableNumber = params.get('tableNumber') || 'Table 12';
    const source = params.get('tableNumber') || params.get('outletSlug') ? 'qr' : 'online';
    return {
      source,
      restaurantId,
      outletId,
      orderType: this.orderType(),
      tableNumber: source === 'qr' ? tableNumber : undefined,
    } satisfies OrderContext;
  });

  readonly categories = computed(() => ['All', ...new Set(this.menu().map((item) => item.category))]);
  readonly filteredMenu = computed(() => {
    const query = this.searchText().trim().toLowerCase();
    const category = this.selectedCategory();
    const items = this.menu().filter((item) => category === 'All' || item.category === category);
    return query ? items.filter((item) => [item.name, item.description, item.category].join(' ').toLowerCase().includes(query)) : items;
  });

  readonly cartCount = computed(() => this.cart().reduce((sum, item) => sum + item.quantity, 0));
  readonly subtotal = computed(() => this.orderingService.getSubtotal());
  readonly tax = computed(() => this.orderingService.getTax());
  readonly total = computed(() => this.orderingService.getTotal());

  openItem(item: MenuItem): void {
    this.selectedItem.set(item);
  }

  addSelectedItem(): void {
    const item = this.selectedItem();
    if (!item) return;
    this.orderingService.addToCart(item, 1, [], this.orderNote());
    this.orderNote.set('');
    this.selectedItem.set(null);
    this.activeView.set('menu');
  }

  addQuickItem(item: MenuItem): void {
    this.orderingService.addToCart(item, 1, [], '');
  }

  updateQty(itemId: string, delta: number): void {
    this.orderingService.updateQuantity(itemId, delta);
  }

  removeItem(itemId: string): void {
    this.orderingService.removeItem(itemId);
  }

  clearCart(): void {
    this.orderingService.clearCart();
  }

  placeOrder(): void {
    const errors = this.orderingService.validateCart();
    if (errors.length > 0) {
      window.alert(errors[0]);
      return;
    }

    const order = this.orderingService.placeOrder(this.context(), this.customerName(), this.mobile(), this.paymentMethod());
    this.activeView.set('confirm');
    this.selectedItem.set(null);
    this.orderNote.set('');
    console.log(order);
  }

  formatCurrency(value: number): string {
    return `₹${value.toLocaleString('en-IN')}`;
  }

  getStatusStyle(status: string): string {
    switch (status) {
      case 'Active': return 'active';
      case 'Expired': return 'muted';
      default: return 'neutral';
    }
  }
}
