import { query } from '../db';

type Dictionary = Record<string, any>;

export abstract class BaseCrudService {
  constructor(
    protected readonly tableName: string,
    protected readonly primaryKey: string,
    protected readonly selectableColumns: string[] = ['*'],
  ) {}

  protected async findAll(whereClause = '', params: any[] = []): Promise<any[]> {
    const sql = `SELECT ${this.selectableColumns.join(', ')} FROM ${this.tableName}${whereClause}`;
    const result = await query(sql, params);
    return result.rows;
  }

  protected async findById(id: number): Promise<any | null> {
    const result = await query(
      `SELECT ${this.selectableColumns.join(', ')} FROM ${this.tableName} WHERE ${this.primaryKey} = $1`,
      [id],
    );
    return result.rows[0] ?? null;
  }

  protected async insert(data: Dictionary): Promise<any> {
    const keys = Object.keys(data).filter((key) => data[key] !== undefined);
    const values = keys.map((key) => data[key]);
    const columns = keys.join(', ');
    const placeholders = keys.map((_, index) => `$${index + 1}`).join(', ');
    const result = await query(
      `INSERT INTO ${this.tableName} (${columns}) VALUES (${placeholders}) RETURNING *`,
      values,
    );
    return result.rows[0];
  }

  protected async update(id: number, data: Dictionary): Promise<any | null> {
    const keys = Object.keys(data).filter((key) => data[key] !== undefined);
    if (keys.length === 0) {
      return this.findById(id);
    }

    const setClause = keys.map((key, index) => `${key} = $${index + 1}`).join(', ');
    const values = keys.map((key) => data[key]);
    const result = await query(
      `UPDATE ${this.tableName} SET ${setClause} WHERE ${this.primaryKey} = $${keys.length + 1} RETURNING *`,
      [...values, id],
    );
    return result.rows[0] ?? null;
  }

  protected async remove(id: number): Promise<boolean> {
    const result = await query(
      `DELETE FROM ${this.tableName} WHERE ${this.primaryKey} = $1 RETURNING ${this.primaryKey}`,
      [id],
    );
    return result.rowCount > 0;
  }
}