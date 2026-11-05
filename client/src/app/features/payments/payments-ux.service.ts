import { Injectable, signal } from '@angular/core';

export type PaymentMethod = 'CASH' | 'CARD' | 'UPI' | 'WALLET' | 'ONLINE';
export type PaymentStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'PARTIAL';
export type RefundState = 'NOT_REFUNDED' | 'PARTIALLY_REFUNDED' | 'FULLY_REFUNDED';

export interface PaymentTransaction {
  id: string;
  transactionNumber: string;
  orderId: string;
  customerName: string;
  outletId: string;
  amount: number;
  paidAmount: number;
  refundedAmount: number;
  currency: string;
  method: PaymentMethod;
  status: PaymentStatus;
  refundState: RefundState;
  createdAt: string;
  referenceNumber?: string;
  notes?: string;
}

export interface RefundHistoryItem {
  id: string;
  transactionId: string;
  amount: number;
  reason: string;
  date: string;
}

export interface CashAdjustment {
  id: string;
  type: 'CASH_IN' | 'CASH_OUT';
  amount: number;
  reason: string;
  date: string;
}

const seedTransactions: PaymentTransaction[] = [
  {
    id: 'pt-1001',
    transactionNumber: 'PAY-1042',
    orderId: 'ORD-1042',
    customerName: 'Rahul Shah',
    outletId: 'main-outlet',
    amount: 1240,
    paidAmount: 1240,
    refundedAmount: 0,
    currency: 'INR',
    method: 'UPI',
    status: 'SUCCESS',
    refundState: 'NOT_REFUNDED',
    createdAt: '2026-09-20T18:45:00',
    referenceNumber: 'UPI-92831',
    notes: 'Completed order payment.',
  },
  {
    id: 'pt-1002',
    transactionNumber: 'PAY-1041',
    orderId: 'ORD-1041',
    customerName: 'Priya Mehta',
    outletId: 'main-outlet',
    amount: 780,
    paidAmount: 780,
    refundedAmount: 0,
    currency: 'INR',
    method: 'CASH',
    status: 'SUCCESS',
    refundState: 'NOT_REFUNDED',
    createdAt: '2026-09-20T17:15:00',
    referenceNumber: 'CASH-112',
  },
  {
    id: 'pt-1003',
    transactionNumber: 'PAY-1040',
    orderId: 'ORD-1040',
    customerName: 'Amit Patel',
    outletId: 'satellite-outlet',
    amount: 520,
    paidAmount: 250,
    refundedAmount: 0,
    currency: 'INR',
    method: 'CARD',
    status: 'PARTIAL',
    refundState: 'NOT_REFUNDED',
    createdAt: '2026-09-20T12:00:00',
    referenceNumber: 'CARD-70890',
  },
  {
    id: 'pt-1004',
    transactionNumber: 'PAY-1039',
    orderId: 'ORD-1039',
    customerName: 'Neha Shah',
    outletId: 'main-outlet',
    amount: 1850,
    paidAmount: 1850,
    refundedAmount: 300,
    currency: 'INR',
    method: 'ONLINE',
    status: 'SUCCESS',
    refundState: 'PARTIALLY_REFUNDED',
    createdAt: '2026-09-19T19:48:00',
    referenceNumber: 'ONLINE-4501',
  },
];

const refundSeed: RefundHistoryItem[] = [
  { id: 'rf-1', transactionId: 'pt-1004', amount: 300, reason: 'Customer request', date: '2026-09-20' },
  { id: 'rf-2', transactionId: 'pt-1001', amount: 150, reason: 'Duplicate payment', date: '2026-09-19' },
];

const cashAdjustments: CashAdjustment[] = [
  { id: 'ca-1', type: 'CASH_IN', amount: 1000, reason: 'Opening adjustment', date: '2026-09-20' },
  { id: 'ca-2', type: 'CASH_OUT', amount: 300, reason: 'Petty cash', date: '2026-09-20' },
];

@Injectable({ providedIn: 'root' })
export class PaymentsUxService {
  readonly transactions = signal<PaymentTransaction[]>(seedTransactions);
  readonly refundHistory = signal<RefundHistoryItem[]>(refundSeed);
  readonly cashHistory = signal<CashAdjustment[]>(cashAdjustments);

  getStatusLabel(status: PaymentStatus): string {
    return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
  }

  getRefundLabel(state: RefundState): string {
    return state.replace('_', ' ').toLowerCase().replace(/(^\w|\s\w)/g, (match) => match.toUpperCase());
  }

  getMethodLabel(method: PaymentMethod): string {
    return method.charAt(0) + method.slice(1).toLowerCase();
  }

  getSummary() {
    const txns = this.transactions();
    const todayCollection = txns.filter((txn) => txn.createdAt.startsWith('2026-09-20')).reduce((sum, txn) => sum + txn.paidAmount, 0);
    const successful = txns.filter((txn) => txn.status === 'SUCCESS').length;
    const pending = txns.filter((txn) => txn.status === 'PENDING').length;
    const refunded = txns.reduce((sum, txn) => sum + txn.refundedAmount, 0);
    const cash = txns.filter((txn) => txn.method === 'CASH').reduce((sum, txn) => sum + txn.paidAmount, 0);
    const digital = txns.filter((txn) => txn.method !== 'CASH').reduce((sum, txn) => sum + txn.paidAmount, 0);
    return {
      todaysCollection: todayCollection,
      successfulPayments: successful,
      pendingPayments: pending,
      refundedAmount: refunded,
      cashCollection: cash,
      digitalCollection: digital,
    };
  }

  getFilteredTransactions(search: string, status: string, method: string, refund: string, outlet: string): PaymentTransaction[] {
    const query = search.trim().toLowerCase();
    return this.transactions().filter((txn) => {
      const matchesSearch = !query || [txn.transactionNumber, txn.orderId, txn.customerName, txn.referenceNumber ?? ''].join(' ').toLowerCase().includes(query);
      const matchesStatus = status === 'All' || txn.status === status;
      const matchesMethod = method === 'All' || txn.method === method;
      const matchesRefund = refund === 'All' || txn.refundState === refund;
      const matchesOutlet = outlet === 'All' || txn.outletId === outlet;
      return matchesSearch && matchesStatus && matchesMethod && matchesRefund && matchesOutlet;
    });
  }

  getPaymentMethodBreakdown(): { label: string; value: number }[] {
    const total = this.transactions().reduce((sum, txn) => sum + txn.paidAmount, 0);
    const map = {
      CASH: 0,
      CARD: 0,
      UPI: 0,
      WALLET: 0,
      ONLINE: 0,
    } as Record<PaymentMethod, number>;
    this.transactions().forEach((txn) => map[txn.method] += txn.paidAmount);
    return Object.entries(map).map(([label, value]) => ({ label, value: total ? Math.round((value / total) * 100) : 0 }));
  }

  getSettlementSummary() {
    const gross = this.transactions().reduce((sum, tx) => sum + tx.amount, 0);
    const refunds = this.refundHistory().reduce((sum, refund) => sum + refund.amount, 0);
    const net = gross - refunds;
    const cash = this.transactions().filter((tx) => tx.method === 'CASH').reduce((sum, tx) => sum + tx.paidAmount, 0);
    const digital = this.transactions().filter((tx) => tx.method !== 'CASH').reduce((sum, tx) => sum + tx.paidAmount, 0);
    return { gross, refunds, net, cash, digital, pending: gross - net };
  }

  getCashProjection() {
    const opening = 10000;
    const cashSales = this.transactions().filter((tx) => tx.method === 'CASH').reduce((sum, tx) => sum + tx.paidAmount, 0);
    const cashRefunds = this.refundHistory().reduce((sum, refund) => sum + refund.amount, 0);
    return { opening, cashSales, cashRefunds, expectedClosing: opening + cashSales - cashRefunds };
  }

  applyPayment(transactionId: string, method: PaymentMethod, amount: number): void {
    this.transactions.update((txns) => txns.map((txn) => {
      if (txn.id !== transactionId) return txn;
      const adjustedAmount = Math.min(amount, txn.amount - txn.paidAmount);
      const nextPaid = Math.min(txn.amount, txn.paidAmount + adjustedAmount);
      return {
        ...txn,
        method,
        paidAmount: nextPaid,
        status: nextPaid >= txn.amount ? 'SUCCESS' : 'PARTIAL',
        refundState: txn.refundedAmount > 0 ? 'PARTIALLY_REFUNDED' : 'NOT_REFUNDED',
      };
    }));
  }

  processRefund(transactionId: string, amount: number, reason: string): void {
    this.transactions.update((txns) => txns.map((txn) => {
      if (txn.id !== transactionId) return txn;
      const refundable = Math.max(0, txn.paidAmount - txn.refundedAmount);
      const safeAmount = Math.min(amount, refundable);
      const nextRefunded = txn.refundedAmount + safeAmount;
      return {
        ...txn,
        refundedAmount: nextRefunded,
        refundState: nextRefunded >= txn.paidAmount ? 'FULLY_REFUNDED' : 'PARTIALLY_REFUNDED',
        status: nextRefunded >= txn.paidAmount ? 'REFUNDED' as PaymentStatus : txn.status,
      };
    }));
    this.refundHistory.set([
      { id: `rf-${Date.now()}`, transactionId, amount, reason, date: new Date().toISOString().slice(0, 10) },
      ...this.refundHistory(),
    ]);
  }
}
