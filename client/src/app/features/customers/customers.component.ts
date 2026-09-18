import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

type CustomerRow = {
  customer_id?: number;
  full_name?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  aadhar_number?: string;
  pan_number?: string;
};

@Component({
  selector: 'app-customers',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './customers.component.html',
  styleUrl: './customers.component.scss',
})
export class CustomersComponent implements OnInit {
  private readonly pageSize = 10;

  customers = signal<CustomerRow[]>([]);
  message = signal('');
  searchTerm = signal('');
  currentPage = signal(1);

  filteredCustomers = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    const rows = this.customers();
    if (!term) {
      return rows;
    }

    return rows.filter((row) =>
      [
        row.customer_id,
        row.full_name,
        row.email,
        row.phone,
        row.city,
        row.state,
      ]
        .join(' ')
        .toLowerCase()
        .includes(term)
    );
  });

  totalPages = computed(() => Math.max(1, Math.ceil(this.filteredCustomers().length / this.pageSize)));

  paginatedCustomers = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize;
    return this.filteredCustomers().slice(start, start + this.pageSize);
  });

  constructor(
    private readonly api: ApiService,
    private readonly router: Router,
  ) {}

  private readonly keepPageInRange = effect(() => {
    const pages = this.totalPages();
    const page = this.currentPage();
    if (page > pages) {
      this.currentPage.set(pages);
    }
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.getCustomers().subscribe((res) => this.customers.set((res.data as CustomerRow[]) || []));
  }

  onSearch(term: string): void {
    this.searchTerm.set(term);
    this.currentPage.set(1);
  }

  previousPage(): void {
    this.currentPage.update((value) => Math.max(1, value - 1));
  }

  nextPage(): void {
    this.currentPage.update((value) => Math.min(this.totalPages(), value + 1));
  }

  pageNumbers(): number[] {
    const pages = this.totalPages();
    if (pages <= 7) {
      return Array.from({ length: pages }, (_, index) => index + 1);
    }

    const current = this.currentPage();
    const start = Math.max(1, current - 2);
    const end = Math.min(pages, start + 4);
    return Array.from({ length: end - start + 1 }, (_, index) => start + index);
  }

  goToPage(page: number): void {
    this.currentPage.set(page);
  }

  openCreate(): void {
    this.router.navigateByUrl('/customers/new');
  }

  openEdit(row: CustomerRow): void {
    if (!row.customer_id) {
      return;
    }
    this.router.navigateByUrl(`/customers/${row.customer_id}/edit`);
  }

  remove(row: CustomerRow): void {
    if (!row.customer_id) {
      return;
    }

    this.api.deleteCustomer(row.customer_id).subscribe({
      next: () => {
        this.message.set('Customer deleted successfully.');
        this.load();
      },
      error: (err) => this.message.set(err?.error?.message || 'Unable to delete customer.'),
    });
  }
}
