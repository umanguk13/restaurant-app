type Operation = { summary: string; security?: Array<Record<string, string[]>>; parameters?: Array<Record<string, unknown>>; responses: Record<string, { description: string }> };
const auth = [{ bearerAuth: [] }];
const errors = { 400: { description: 'Validation error' }, 401: { description: 'Unauthorized' }, 403: { description: 'Forbidden' }, 404: { description: 'Not found' }, 409: { description: 'Conflict' }, 500: { description: 'Server error' } };
const key = { name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string', maxLength: 120 } };
function op(summary: string, command = false): Operation { return { summary, security: auth, parameters: command ? [key] : [], responses: { 200: { description: 'Success' }, ...(command ? { 201: { description: 'Created' } } : {}), ...errors } }; }
export function buildStoredValueOpenApiPaths(root: string): Record<string, Record<string, Operation>> {
  const gift = `${root}/gift-cards`, wallet = `${root}/wallets`;
  return {
    [`${root}/restaurants/{restaurantId}/gift-cards`]: { post: op('Issue gift card', true) },
    [gift]: { get: op('Search gift cards') },
    [`${gift}/{giftCardId}`]: { get: op('Get gift card') },
    [`${gift}/{giftCardId}/transactions`]: { get: op('List gift-card transactions') },
    [`${gift}/redeem`]: { post: op('Redeem gift card against order', true) },
    [`${gift}/{giftCardId}/refund`]: { post: op('Refund gift-card redemption', true) },
    [`${gift}/{giftCardId}/adjust`]: { post: op('Adjust gift-card balance', true) },
    [`${gift}/{giftCardId}/cancel`]: { post: op('Cancel gift card', true) },
    [`${root}/restaurants/{restaurantId}/customers/{customerId}/wallet`]: { post: op('Create customer wallet', true), get: op('Get customer wallet') },
    [`${wallet}/{walletId}`]: { get: op('Get wallet'), patch: op('Update wallet status', true) },
    [`${wallet}/{walletId}/balance`]: { get: op('Get wallet balance') },
    [`${wallet}/{walletId}/transactions`]: { get: op('List wallet transactions') },
    [`${wallet}/{walletId}/credit`]: { post: op('Credit wallet', true) },
    [`${wallet}/{walletId}/debit`]: { post: op('Debit wallet', true) },
    [`${wallet}/{walletId}/adjust`]: { post: op('Adjust wallet balance', true) },
    [`${wallet}/{walletId}/redeem`]: { post: op('Redeem wallet against order', true) },
    [`${wallet}/{walletId}/refund`]: { post: op('Refund wallet transaction', true) },
    [`${root}/stored-value/analytics`]: { get: op('Stored-value analytics') },
  };
}
export function buildStoredValueOpenApiSchemas(): Record<string, unknown> {
  return { GiftCard: { type: 'object' }, GiftCardTransaction: { type: 'object' }, CustomerWallet: { type: 'object' }, WalletTransaction: { type: 'object' } };
}
