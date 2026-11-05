import { Injectable, signal } from '@angular/core';

export type ConnectionState = 'online' | 'offline' | 'reconnecting' | 'degraded';
export type SyncStatus = 'pending' | 'syncing' | 'synced' | 'failed' | 'conflict';

export interface SyncQueueItem {
  id: string;
  type: string;
  outlet: string;
  createdAt: string;
  status: SyncStatus;
  attempts: number;
  error?: string;
}

@Injectable({ providedIn: 'root' })
export class OfflineService {
  readonly connectionState = signal<ConnectionState>('online');
  readonly syncQueue = signal<SyncQueueItem[]>([
    { id: 'SYNC-101', type: 'Order', outlet: 'Main Outlet', createdAt: '10:42 AM', status: 'pending', attempts: 0 },
    { id: 'SYNC-102', type: 'Payment', outlet: 'Main Outlet', createdAt: '10:46 AM', status: 'failed', attempts: 2, error: 'Connection timeout' },
    { id: 'SYNC-103', type: 'Inventory Adjustment', outlet: 'Satellite Outlet', createdAt: '11:05 AM', status: 'syncing', attempts: 1 },
    { id: 'SYNC-104', type: 'Customer Update', outlet: 'Cafe Outlet', createdAt: '11:18 AM', status: 'conflict', attempts: 1, error: 'Local and server versions differ' },
  ]);

  readonly pendingData = signal([
    { label: 'Menu', status: 'Ready', updated: '10 minutes ago' },
    { label: 'Outlet settings', status: 'Ready', updated: '12 minutes ago' },
    { label: 'Customers', status: 'Partial', updated: '35 minutes ago' },
    { label: 'Reports', status: 'Unavailable', updated: 'Not available offline' },
  ]);

  readonly pwaStatus = signal({ installable: true, installed: false, updateAvailable: false, version: '3.2.0' });

  setConnectionState(state: ConnectionState): void { this.connectionState.set(state); }
  retrySync(): void {
    this.syncQueue.update((items) => items.map((item) => item.status === 'failed' ? { ...item, status: 'syncing', attempts: item.attempts + 1 } : item));
  }
  getSummary() {
    const queue = this.syncQueue();
    return {
      pending: queue.filter((item) => item.status === 'pending').length,
      syncing: queue.filter((item) => item.status === 'syncing').length,
      synced: queue.filter((item) => item.status === 'synced').length,
      failed: queue.filter((item) => item.status === 'failed').length,
      conflicts: queue.filter((item) => item.status === 'conflict').length,
    };
  }
}
