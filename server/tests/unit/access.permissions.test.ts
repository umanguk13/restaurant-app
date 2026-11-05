import { buildPermissionCode, foundationalPermissions } from '../../src/modules/access/domain/capabilities';

describe('access permissions', () => {
  it('includes procurement capability families in the foundational catalog', () => {
    const expected = [
      buildPermissionCode({ domain: 'procurement-suppliers', action: 'READ', scope: 'RESTAURANT' }),
      buildPermissionCode({ domain: 'procurement-suppliers', action: 'CREATE', scope: 'RESTAURANT' }),
      buildPermissionCode({ domain: 'procurement-suppliers', action: 'UPDATE', scope: 'RESTAURANT' }),
      buildPermissionCode({ domain: 'procurement-purchase-orders', action: 'SUBMIT', scope: 'OUTLET' }),
      buildPermissionCode({ domain: 'procurement-purchase-orders', action: 'APPROVE', scope: 'RESTAURANT' }),
      buildPermissionCode({ domain: 'procurement-goods-receipts', action: 'POST', scope: 'OUTLET' }),
      buildPermissionCode({ domain: 'procurement-goods-receipts', action: 'CANCEL', scope: 'OUTLET' }),
      buildPermissionCode({ domain: 'payments', action: 'READ', scope: 'RESTAURANT' }),
      buildPermissionCode({ domain: 'payments', action: 'CREATE', scope: 'RESTAURANT' }),
      buildPermissionCode({ domain: 'payments', action: 'UPDATE', scope: 'RESTAURANT' }),
      buildPermissionCode({ domain: 'payments', action: 'CAPTURE', scope: 'OUTLET' }),
      buildPermissionCode({ domain: 'payments', action: 'CANCEL', scope: 'RESTAURANT' }),
      buildPermissionCode({ domain: 'refunds', action: 'READ', scope: 'RESTAURANT' }),
      buildPermissionCode({ domain: 'refunds', action: 'CREATE', scope: 'RESTAURANT' }),
      buildPermissionCode({ domain: 'refunds', action: 'PROCESS', scope: 'OUTLET' }),
      buildPermissionCode({ domain: 'refunds', action: 'CANCEL', scope: 'RESTAURANT' }),
    ];

    const actual = new Set(foundationalPermissions.map((permission) => permission.code));
    for (const code of expected) {
      expect(actual.has(code)).toBe(true);
    }
  });
});