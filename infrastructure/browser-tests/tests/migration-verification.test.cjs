const assert = require('node:assert/strict');
const test = require('node:test');
const { assertMigrationsMatch } = require('../migration-verification.cjs');

const required = Array.from({ length: 36 }, (_, index) =>
  `${String(index + 1).padStart(3, '0')}-migration`,
);

test('accepts all deployed migration names regardless of result order', () => {
  assert.doesNotThrow(() => assertMigrationsMatch(required, [...required].reverse()));
});

test('rejects a missing migration, extra migration, or same-count substitution', () => {
  assert.throws(() => assertMigrationsMatch(required, required.slice(1)), /do not match/);
  assert.throws(() => assertMigrationsMatch(required, [...required, '037-extra']), /do not match/);
  assert.throws(() => assertMigrationsMatch(required, [...required.slice(0, -1), '037-extra']), /do not match/);
});

test('rejects malformed or duplicate deployed migration registries', () => {
  assert.throws(() => assertMigrationsMatch([...required.slice(0, -1), required[0]], required), /unique, valid/);
  assert.throws(() => assertMigrationsMatch([...required.slice(0, -1), 'invalid'], required), /unique, valid/);
  assert.throws(() => assertMigrationsMatch(null, required), /unique, valid/);
});
