import { assertLocalTarget, deletionOrder } from '../../../scripts/reset-local-demo';

describe('local demo reset safeguards', () => {
  it('requires explicit confirmation of the exact local development target', () => {
    expect(() => assertLocalTarget('development', 'localhost', 'resturant-app', '--confirm-reset=resturant-app')).not.toThrow();
    for (const args of [
      ['production', 'localhost', 'resturant-app', '--confirm-reset=resturant-app'],
      ['development', 'shared.example.com', 'resturant-app', '--confirm-reset=resturant-app'],
      ['development', 'localhost', 'production', '--confirm-reset=resturant-app'],
      ['development', 'localhost', 'resturant-app', ''],
    ]) {
      expect(() => assertLocalTarget(args[0], args[1], args[2], args[3])).toThrow();
    }
  });

  it('deletes children before parents without cascading into preserved tables', () => {
    expect(deletionOrder(['organizations', 'users', 'sessions'], [
      { child: 'users', parent: 'organizations' }, { child: 'sessions', parent: 'users' },
      { child: 'aggregator_integrations', parent: 'organizations' },
    ])).toEqual(['sessions', 'users', 'organizations']);
  });

  it('rejects foreign-key cycles and permits self references in a single delete', () => {
    expect(() => deletionOrder(['a', 'b'], [{ child: 'a', parent: 'b' }, { child: 'b', parent: 'a' }])).toThrow('cycle');
    expect(deletionOrder(['categories'], [{ child: 'categories', parent: 'categories' }])).toEqual(['categories']);
  });
});
