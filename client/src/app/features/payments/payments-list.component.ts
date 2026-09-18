import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-payments-list',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './payments-list.component.html',
  styleUrl: './payments-list.component.scss',
})
export class PaymentsListComponent implements OnInit {
  payments = signal<unknown[]>([]);
  commissions = signal<unknown[]>([]);
  documents = signal<unknown[]>([]);

  constructor(
    private readonly api: ApiService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.api.getPayments().subscribe((res) => this.payments.set((res.data as unknown[]) || []));
    this.api.getCommissions().subscribe((res) => this.commissions.set((res.data as unknown[]) || []));
    this.api.getDocuments().subscribe((res) => this.documents.set((res.data as unknown[]) || []));
  }

  openManage(): void {
    this.router.navigateByUrl('/payments/manage');
  }
}