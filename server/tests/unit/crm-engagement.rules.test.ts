import { evaluateSegmentRule } from '../../src/modules/crm-engagement/presentation/routes';

describe('CRM segment rule evaluator', () => {
  it('maps allowlisted numeric fields to parameterized comparisons', () => {
    expect(evaluateSegmentRule({ field: 'ORDER_COUNT', operator: 'GREATER_THAN', value: 5 })).toEqual({
      sql: "(SELECT COUNT(*) FROM orders o WHERE o.customer_id=c.id AND o.restaurant_id=c.restaurant_id AND o.status='COMPLETED') > :rule0",
      replacements: { rule0: 5 },
    });
  });

  it('rejects arbitrary fields and incompatible operators', () => {
    expect(() => evaluateSegmentRule({ field: 'SOME_SQL', operator: 'EQUALS', value: '1' })).toThrow();
    expect(() => evaluateSegmentRule({ field: 'ORDER_COUNT', operator: 'CONTAINS', value: 'abc' })).toThrow();
  });
});
