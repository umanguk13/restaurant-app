export interface CampaignDeliveryProvider {
  prepare(message: { campaignId: string; messageId: string; customerId: string; channel: string; subject: string | null; body: string }): Promise<{ ready: boolean }>;
  send(messageId: string): Promise<{ status: 'PENDING' | 'SENT' | 'FAILED'; providerMessageId?: string | null }>;
  cancel(messageId: string): Promise<void>;
}

export class DeferredCampaignDeliveryProvider implements CampaignDeliveryProvider {
  async prepare(): Promise<{ ready: boolean }> { return { ready: true }; }
  async send(): Promise<{ status: 'PENDING' }> { return { status: 'PENDING' }; }
  async cancel(): Promise<void> {}
}
