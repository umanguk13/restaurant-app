export function buildLoyaltyOpenApiPaths(apiRoot: string) {
	const auth = [{ bearerAuth: [] }];
	const error = { 400: { description: 'Validation error' }, 401: { description: 'Unauthorized' }, 403: { description: 'Forbidden' }, 404: { description: 'Not found' }, 409: { description: 'Conflict' }, 500: { description: 'Server error' } };
	const mutation = (summary: string, description: string) => ({ summary, security: auth, responses: { 201: { description }, ...error } });
	const read = (summary: string, description: string) => ({ summary, security: auth, responses: { 200: { description }, ...error } });
	return {
		[`${apiRoot}/loyalty/programs`]: { get: read('List loyalty programs', 'Programs'), post: mutation('Create loyalty program', 'Program created') },
		[`${apiRoot}/loyalty/programs/{programId}`]: { patch: mutation('Update loyalty program', 'Program updated') },
		[`${apiRoot}/loyalty/accounts`]: { get: read('List loyalty accounts', 'Accounts'), post: mutation('Create loyalty account', 'Account created') },
		[`${apiRoot}/loyalty/accounts/{accountId}`]: { get: read('Get loyalty account', 'Account'), patch: mutation('Update loyalty account', 'Account updated'), delete: { ...mutation('Deactivate loyalty account', 'Account deactivated'), responses: { 200: { description: 'Account deactivated' }, ...error } } },
		[`${apiRoot}/loyalty/accounts/{accountId}/transactions`]: { get: read('List loyalty transactions', 'Transactions') },
		[`${apiRoot}/loyalty/accounts/{accountId}/earn`]: { post: mutation('Earn loyalty points', 'Points earned') },
		[`${apiRoot}/loyalty/accounts/{accountId}/redeem`]: { post: mutation('Redeem loyalty points', 'Points redeemed') },
		[`${apiRoot}/loyalty/accounts/{accountId}/adjust`]: { post: mutation('Adjust loyalty points', 'Points adjusted') },
		[`${apiRoot}/loyalty/transactions/{transactionId}/reverse`]: { post: mutation('Reverse loyalty transaction', 'Transaction reversed') },
		[`${apiRoot}/loyalty/orders/{orderId}/earn`]: { post: mutation('Earn points for completed order', 'Order points earned') },
		[`${apiRoot}/loyalty/rewards`]: { get: read('List loyalty rewards', 'Rewards'), post: mutation('Create loyalty reward', 'Reward created') },
		[`${apiRoot}/loyalty/rewards/{rewardId}`]: { get: read('Get loyalty reward', 'Reward'), patch: mutation('Update loyalty reward', 'Reward updated'), delete: { ...mutation('Deactivate loyalty reward', 'Reward deactivated'), responses: { 200: { description: 'Reward deactivated' }, ...error } } },
	};
}
export function buildLoyaltyOpenApiSchemas() { return { LoyaltyProgram: { type: 'object' }, LoyaltyAccount: { type: 'object' }, LoyaltyTransaction: { type: 'object' }, LoyaltyReward: { type: 'object' } }; }
