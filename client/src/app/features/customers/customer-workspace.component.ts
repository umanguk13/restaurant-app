import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Customer, CustomerService } from './customer.service';

@Component({
  selector: 'app-customer-workspace',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './customer-workspace.component.html',
  styleUrl: './customer-workspace.component.scss',
})
export class CustomerWorkspaceComponent {
  private readonly customerService = new CustomerService();

  readonly customers = this.customerService.customers;
  readonly selectedCustomer = signal<Customer | null>(this.customers()[0]);
  readonly summary = computed(() => this.customerService.getSummary());
  readonly filters = {
    search: signal(''),
    status: signal('All'),
    loyalty: signal('All'),
    tier: signal('All'),
    segment: signal('All'),
    outlet: signal('All'),
  };

  readonly filteredCustomers = computed(() => this.customerService.filterCustomers(
    this.filters.search(),
    this.filters.status(),
    this.filters.loyalty(),
    this.filters.tier(),
    this.filters.segment(),
    this.filters.outlet(),
  ));

  readonly loyaltyTransactions = this.customerService.loyaltyTransactions;
  readonly rewards = this.customerService.rewards;

  readonly statusOptions = ['All', 'ACTIVE', 'INACTIVE'];
  readonly loyaltyOptions = ['All', 'Member', 'Non-member'];
  readonly tierOptions = ['All', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM'];
  readonly segmentOptions = ['All', 'NEW', 'RETURNING', 'HIGH_VALUE', 'AT_RISK'];
  readonly outletOptions = ['All', 'main-outlet', 'satellite-outlet', 'cafe-outlet'];

  getSegment(customer: Customer): string {
    return this.customerService.getCustomerSegment(customer);
  }

  getTierLabel(tier: string): string {
    return tier.charAt(0) + tier.slice(1).toLowerCase();
  }

  getCustomerLoyalty(customerId: string) {
    return this.customerService.getCustomerLoyalty(customerId);
  }

  trackByCustomer(index: number, customer: Customer): string {
    return customer.id;
  }

  selectCustomer(customer: Customer): void {
    this.selectedCustomer.set(customer);
  }

  getTierProgress(customer: Customer): number {
    return this.customerService.getTierProgress(customer);
  }
}
