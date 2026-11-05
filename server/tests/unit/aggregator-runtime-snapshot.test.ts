import { catalogTableNames, quoteCatalogIdentifier } from '../helpers/aggregator-runtime-snapshot';

describe('aggregator runtime catalog snapshot', () => {
  it('consumes Sequelize 6 normalized table-name arrays', () => {
    expect(catalogTableNames([['organizations'], ['schema_migrations']])).toEqual(['organizations', 'schema_migrations']);
  });

  it('consumes explicitly aliased catalog rows without transforming names', () => {
    expect(catalogTableNames([{ tableName: 'a"table' }])).toEqual(['a"table']);
  });

  it('preserves an empty catalog result', () => {
    expect(catalogTableNames([])).toEqual([]);
  });

  it.each([
    null, {}, [null], [['one', 'two']], [{ tableName: null }],
    [{ table_name: 'wrong-shape' }], [[42]], [['']], [['bad\0name']],
  ])('rejects unexpected catalog results instead of omitting snapshot coverage: %j', (rows) => {
    expect(() => catalogTableNames(rows)).toThrow(/catalog/);
  });

  it('quotes embedded double quotes and treats SQL-like text as an identifier', () => {
    expect(quoteCatalogIdentifier('a"table; DROP TABLE x')).toBe('"a""table; DROP TABLE x"');
  });

  it.each(['', 'bad\0name'])('rejects invalid identifiers: %j', (name) => {
    expect(() => quoteCatalogIdentifier(name)).toThrow('Invalid catalog identifier.');
  });
});
