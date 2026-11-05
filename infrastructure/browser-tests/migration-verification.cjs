const expectedMigrationCount = 36;

function assertMigrationsMatch(required, applied) {
  if (!Array.isArray(required) || required.length !== expectedMigrationCount ||
      new Set(required).size !== expectedMigrationCount ||
      required.some((name) => typeof name !== 'string' || !/^\d{3}-[a-z0-9-]+$/.test(name))) {
    throw new Error('The deployed migration registry did not provide 36 unique, valid migration names.');
  }
  if (!Array.isArray(applied) || applied.length !== expectedMigrationCount) {
    throw new Error('Browser fixture connection observed migrations that do not match the deployed registry.');
  }
  const sortedApplied = [...applied].sort();
  if ([...required].sort().some((name, index) => name !== sortedApplied[index])) {
    throw new Error('Browser fixture connection observed migrations that do not match the deployed registry.');
  }
}

module.exports = { assertMigrationsMatch };
