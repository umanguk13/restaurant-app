export function catalogTableNames(rows: unknown): string[] {
  if (!Array.isArray(rows)) throw new Error('Expected a catalog table-name result array.');
  return rows.map((row: unknown) => {
    // Sequelize 6 normalizes its recognized information_schema table query to arrays.
    const name: unknown = Array.isArray(row) && row.length === 1
      ? row[0]
      : typeof row === 'object' && row !== null && 'tableName' in row ? row.tableName : undefined;
    if (typeof name !== 'string' || name.length === 0 || name.includes('\0')) {
      throw new Error('Unexpected catalog table-name result shape or identifier.');
    }
    return name;
  });
}

export function quoteCatalogIdentifier(name: string): string {
  if (!name || name.includes('\0')) throw new Error('Invalid catalog identifier.');
  return `"${name.replace(/"/g, '""')}"`;
}
