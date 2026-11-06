import bcrypt from 'bcryptjs';
import { getClient, query } from '../db';
import { BaseCrudService } from './base-crud.service';

export class SuperAdminService extends BaseCrudService {
  constructor() {
    super('companies', 'company_id');
  }

  listCompanies(): Promise<any[]> {
    return this.findAll(' ORDER BY company_id DESC').then((rows) => rows.map((row) => this.normalizeCompanyRecord(row)));
  }

  getCompany(id: number): Promise<any | null> {
    return this.findById(id).then((row) => (row ? this.normalizeCompanyRecord(row) : null));
  }

  createCompany(data: Record<string, any>): Promise<any> {
    return this.insert(this.normalizeCompanyData(data)).then((row) => this.normalizeCompanyRecord(row));
  }

  updateCompany(id: number, data: Record<string, any>): Promise<any | null> {
    return this.update(id, this.normalizeCompanyData(data)).then((row) => (row ? this.normalizeCompanyRecord(row) : null));
  }

  async updateCompanyStatus(id: number, status: string): Promise<any | null> {
    return this.update(id, { status });
  }

  async createCompanyAdmin(data: {
    company_name: string;
    registration_no?: string;
    gst_no?: string;
    address?: string;
    contact_phone?: string;
    contact_email?: string;
    email?: string;
    username: string;
    password?: string;
    full_name?: string;
  }): Promise<any> {
    const company = await this.createCompany({
      company_name: data.company_name,
      registration_no: data.registration_no,
      gst_no: data.gst_no,
      address: data.address,
      contact_phone: data.contact_phone,
      contact_email: data.contact_email,
    });

    const role = await query('SELECT role_id FROM roles WHERE role_name = $1', ['ADMIN']);
    const adminRoleId = role.rows[0]?.role_id;
    if (!adminRoleId) {
      throw new Error('ADMIN role not found');
    }

    const passwordHash = await bcrypt.hash(data['password'] || 'password123', 10);
    const user = await query(
      `INSERT INTO users (company_id, role_id, full_name, username, email, password_hash, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE') RETURNING *`,
      [company.company_id, adminRoleId, data['full_name'] || data['username'], data['username'], data['email'] || null, passwordHash],
    );

    return { company, user: user.rows[0] };
  }

  async getCompanyUsers(companyId: number): Promise<any[]> {
    const result = await query(
      `SELECT u.user_id, u.company_id, u.role_id, u.full_name, u.username, u.status, u.created_at, r.role_name
       FROM users u
       INNER JOIN roles r ON r.role_id = u.role_id
       WHERE u.company_id = $1
       ORDER BY u.user_id DESC`,
      [companyId],
    );
    return result.rows;
  }

  async getCompanyAccess(companyId: number): Promise<number[]> {
    const result = await query(
      `SELECT permission_id FROM company_permissions WHERE company_id = $1 ORDER BY permission_id`,
      [companyId],
    );
    return result.rows.map((row: { permission_id: number }) => Number(row.permission_id));
  }

  async replaceCompanyAccess(companyId: number, permissionIds: number[]): Promise<number[]> {
    const client = await getClient();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM company_permissions WHERE company_id = $1', [companyId]);
      for (const permissionId of permissionIds) {
        await client.query(
          `INSERT INTO company_permissions (company_id, permission_id)
           SELECT $1, permission_id FROM permissions WHERE permission_id = $2
           ON CONFLICT DO NOTHING`,
          [companyId, permissionId],
        );
      }
      await client.query('COMMIT');
      return this.getCompanyAccess(companyId);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private normalizeCompanyData(data: Record<string, any>): Record<string, any> {
    const normalized = { ...data };

    if (normalized['contact_email'] === undefined && normalized['email'] !== undefined) {
      normalized['contact_email'] = normalized['email'];
    }

    if (normalized['contact_phone'] === undefined && normalized['phone'] !== undefined) {
      normalized['contact_phone'] = normalized['phone'];
    }

    delete normalized['email'];
    delete normalized['phone'];
    return normalized;
  }

  private normalizeCompanyRecord(row: Record<string, any>): Record<string, any> {
    return {
      ...row,
      email: row['email'] ?? row['contact_email'] ?? null,
      phone: row['phone'] ?? row['contact_phone'] ?? null,
    };
  }
}