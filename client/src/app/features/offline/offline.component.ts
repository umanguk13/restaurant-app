import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { OfflineService } from './offline.service';

@Component({
  selector: 'app-offline-status',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './offline.component.html',
  styleUrl: './offline.component.scss',
})
export class OfflineComponent {
  readonly offlineService = inject(OfflineService);
  readonly connectionState = this.offlineService.connectionState;
  readonly syncQueue = this.offlineService.syncQueue;
  readonly summary = computed(() => this.offlineService.getSummary());
  readonly pendingData = this.offlineService.pendingData;
  readonly pwaStatus = this.offlineService.pwaStatus;

  getConnectionLabel(state: string): string {
    switch (state) {
      case 'online': return 'Online';
      case 'offline': return 'Offline';
      case 'reconnecting': return 'Reconnecting';
      case 'degraded': return 'Limited connection';
      default: return 'Online';
    }
  }

  setState(state: 'online' | 'offline' | 'reconnecting' | 'degraded'): void {
    this.offlineService.setConnectionState(state);
  }

  retrySync(): void {
    this.offlineService.retrySync();
  }
}
