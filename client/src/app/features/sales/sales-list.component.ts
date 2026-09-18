import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

type SaleRow = { sale_id?: number; inquiry_id?: number; customer_id?: number; agent_id?: number; unit_id?: number; sale_price?: number; booking_date?: string; sale_status?: string };

@Component({
  selector: 'app-sales-list',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './sales-list.component.html',
  styleUrl: './sales-list.component.scss',
})
export class SalesListComponent implements OnInit {
  sales = signal<SaleRow[]>([]);

  constructor(
    private readonly api: ApiService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.api.getSales().subscribe((res) => this.sales.set((res.data as SaleRow[]) || []));
  }

  openManage(): void {
    this.router.navigateByUrl('/sales/manage');
  }
}