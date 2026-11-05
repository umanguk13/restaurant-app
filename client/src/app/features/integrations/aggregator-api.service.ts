import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import { ApiResponse, PagedResponse } from '../../core/api/api.types';

export type AggregatorProviderId = 'ZOMATO' | 'SWIGGY';
export type AggregatorConnectionMode = 'SANDBOX' | 'PRODUCTION';
export type AggregatorEventStatus = 'RECEIVED' | 'PROCESSING' | 'SUCCEEDED' | 'RETRYABLE_FAILURE' | 'TERMINAL_FAILURE';

export interface AggregatorProvider {
  provider: AggregatorProviderId;
  status: 'CONTRACT_PENDING';
  capabilities: {
    inboundOrders: boolean;
    orderStatusUpdates: boolean;
    menuSynchronization: boolean;
    availabilitySynchronization: boolean;
  };
}

export interface AggregatorMapping {
  id: string;
  provider: AggregatorProviderId;
  outletId: string | null;
  externalAccountReference: string;
  credentialConfigured: boolean;
  connectionMode: AggregatorConnectionMode;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AggregatorEvent {
  id: string;
  provider: AggregatorProviderId;
  externalEventId: string;
  eventType: string;
  outletId: string | null;
  externalAccountReference: string | null;
  status: AggregatorEventStatus;
  orderId: string | null;
  attemptCount: number;
  maxAttempts: number;
  lastErrorClass: string | null;
  lastErrorCode: string | null;
  receivedAt: string;
  updatedAt: string | null;
  lastAttemptAt: string | null;
  nextAttemptAt: string | null;
  completedAt: string | null;
}

@Injectable({ providedIn: 'root' })
export class AggregatorApiService {
  private readonly api = inject(ApiClientService);

  listProviders(): Observable<ApiResponse<{ providers: AggregatorProvider[] }>> {
    return this.api.get<{ providers: AggregatorProvider[] }>('integration/aggregators/providers');
  }

  listMappings(page: number, pageSize: number): Observable<PagedResponse<AggregatorMapping>> {
    return this.api.getPage<AggregatorMapping>('integration/aggregators', { page, pageSize });
  }

  createMapping(input: {
    provider: AggregatorProviderId;
    externalAccountReference: string;
    outletId: string | null;
    connectionMode: AggregatorConnectionMode;
  }): Observable<ApiResponse<AggregatorMapping>> {
    return this.api.post<AggregatorMapping>('integration/aggregators', input);
  }

  updateMapping(
    id: string,
    input: { enabled?: false; connectionMode?: AggregatorConnectionMode },
  ): Observable<ApiResponse<AggregatorMapping>> {
    return this.api.patch<AggregatorMapping>(`integration/aggregators/${id}`, input);
  }

  listEvents(page: number, pageSize: number): Observable<PagedResponse<AggregatorEvent>> {
    return this.api.getPage<AggregatorEvent>('integration/aggregators/events', { page, pageSize });
  }

  retryEvent(id: string): Observable<ApiResponse<{ status: AggregatorEventStatus; orderId: string | null }>> {
    return this.api.post<{ status: AggregatorEventStatus; orderId: string | null }>(
      `integration/aggregators/events/${id}/retry`,
      {},
    );
  }
}
