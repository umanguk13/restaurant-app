import bcrypt from 'bcryptjs';
import { getClient, query } from '../db';
import { BaseCrudService } from './base-crud.service';

export class CompanyAdminService {
  private readonly users = new BaseCrudServiceImpl('users', 'user_id');
  private readonly agents = new BaseCrudServiceImpl('agents', 'agent_id');
  private readonly projects = new BaseCrudServiceImpl('projects', 'project_id');
  private readonly units = new BaseCrudServiceImpl('units', 'unit_id');
  private readonly customers = new BaseCrudServiceImpl('customers', 'customer_id');

  async createUser(data: Record<string, any>): Promise<any> {
    const passwordHash = await bcrypt.hash(data['password'] || 'password123', 10);
    const roleResult = await query('SELECT role_id FROM roles WHERE role_name = $1', [data['role_name'] || 'MANAGER']);
    const roleId = roleResult.rows[0]?.role_id;
    if (!roleId) {
      throw new Error('Role not found');
    }

    const user = await this.users.insert({
      company_id: data['company_id'],
      role_id: roleId,
      full_name: data['full_name'],
      username: data['username'],
      email: data['email'] || null,
      password_hash: passwordHash,
      status: data['status'] || 'ACTIVE',
    });

    if (data['role_name'] === 'AGENT' && data['company_id']) {
      await this.syncAgentUser(user['user_id'], data['company_id'], data['full_name']);
    }
    return user;
  }

  getUser(id: number, companyId?: number): Promise<any | null> {
    const companyFilter = companyId ? ' AND u.company_id = $2' : '';
    const params = companyId ? [id, companyId] : [id];
    return query(
      `SELECT u.user_id, u.company_id, u.role_id, u.full_name, u.username, u.email, u.status, r.role_name
       FROM users u
       INNER JOIN roles r ON r.role_id = u.role_id
       WHERE u.user_id = $1${companyFilter}`,
      params,
    ).then((result) => result.rows[0] ?? null);
  }

  async updateUser(id: number, data: Record<string, any>, companyId?: number): Promise<any | null> {
    const currentUser = await this.getUser(id, companyId);
    if (companyId && !currentUser) {
      return null;
    }

    const updates: Record<string, any> = {
      company_id: data['company_id'],
      full_name: data['full_name'],
      username: data['username'],
      email: data['email'],
    };

    if (data['role_name']) {
      const roleResult = await query('SELECT role_id FROM roles WHERE role_name = $1', [data['role_name']]);
      updates['role_id'] = roleResult.rows[0]?.role_id;
      if (!updates['role_id']) {
        throw new Error('Role not found');
      }
    }

    if (data['password']) {
      updates['password_hash'] = await bcrypt.hash(data['password'], 10);
    }

    const user = await this.users.update(id, updates);
    const roleName = data['role_name'] || currentUser?.role_name;
    if (user && roleName === 'AGENT' && updates['company_id']) {
      await this.syncAgentUser(id, updates['company_id'], updates['full_name'] || currentUser?.full_name);
    }
    return user;
  }

  private async syncAgentUser(userId: number, companyId: number, agentName?: string): Promise<void> {
    const existing = await query('SELECT agent_id FROM agents WHERE user_id = $1', [userId]);
    if (existing.rows[0]?.agent_id) {
      await query(
        `UPDATE agents SET company_id = $1, agent_name = COALESCE($2, agent_name), status = 'ACTIVE' WHERE agent_id = $3`,
        [companyId, agentName || null, existing.rows[0].agent_id],
      );
      return;
    }

    await query(
      `INSERT INTO agents (company_id, user_id, agent_name, status) VALUES ($1, $2, $3, 'ACTIVE')`,
      [companyId, userId, agentName || null],
    );
  }

  async deleteUser(id: number, companyId?: number): Promise<boolean> {
    if (companyId && !(await this.getUser(id, companyId))) {
      return false;
    }
    return this.users.remove(id);
  }

  listUsers(companyId?: number): Promise<any[]> {
    if (companyId && Number.isInteger(companyId) && companyId > 0) {
      return query(
        `SELECT u.user_id, u.company_id, u.role_id, u.full_name, u.username, u.status, u.created_at, r.role_name
         FROM users u
         INNER JOIN roles r ON r.role_id = u.role_id
         WHERE u.company_id = $1
         ORDER BY u.user_id DESC`,
        [companyId],
      ).then((result) => result.rows);
    }
    return query(
      `SELECT u.user_id, u.company_id, u.role_id, u.full_name, u.username, u.status, u.created_at, r.role_name
       FROM users u
       INNER JOIN roles r ON r.role_id = u.role_id
       ORDER BY u.user_id DESC`,
    ).then((result) => result.rows);
  }

  async createAgent(data: Record<string, any>): Promise<any> {
    return this.agents.insert(data);
  }

  listAgents(companyId?: number): Promise<any[]> {
    if (companyId && Number.isInteger(companyId) && companyId > 0) {
      return this.agents.findAll(' WHERE company_id = $1 ORDER BY agent_id DESC', [companyId]);
    }
    return this.agents.findAll(' ORDER BY agent_id DESC');
  }

  async createProject(data: Record<string, any>): Promise<any> {
    const client = await getClient();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `INSERT INTO projects (company_id, project_name, project_type, location, description, total_units, start_date, expected_completion, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
        [data['company_id'], data['project_name'], data['project_type'] || 'FLAT', data['location'], data['description'] || null, data['total_units'], data['start_date'] || null, data['expected_completion'] || null, data['status'] || 'ACTIVE'],
      );
      const project = result.rows[0];
      const unitType = data['project_type'] === 'PLOT' ? 'PLOT' : 'FLAT';
      for (let unitIndex = 1; unitIndex <= Number(data['total_units']); unitIndex += 1) {
        await client.query(
          `INSERT INTO units (company_id, project_id, unit_number, unit_type, size_sqft, base_price, status)
           VALUES ($1, $2, $3, $4, $5, $6, 'AVAILABLE')`,
          [data['company_id'], project.project_id, String(unitIndex), unitType, 1, 0],
        );
      }
      await client.query('COMMIT');
      return project;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  listProjects(companyId?: number): Promise<any[]> {
    if (companyId && Number.isInteger(companyId) && companyId > 0) {
      return query(
        `SELECT p.*, c.company_name
         FROM projects p
         LEFT JOIN companies c ON c.company_id = p.company_id
         WHERE p.company_id = $1
         ORDER BY p.project_id DESC`,
        [companyId],
      ).then((res) => res.rows);
    }
    return query(
      `SELECT p.*, c.company_name
       FROM projects p
       LEFT JOIN companies c ON c.company_id = p.company_id
       ORDER BY p.project_id DESC`,
    ).then((res) => res.rows);
  }

  getProject(id: number): Promise<any | null> {
    return this.projects.findById(id);
  }

  updateProject(id: number, data: Record<string, any>): Promise<any | null> {
    return this.projects.update(id, data);
  }

  deleteProject(id: number): Promise<boolean> {
    return this.projects.remove(id);
  }

  async createUnit(data: Record<string, any>): Promise<any> {
    return this.units.insert(data);
  }

  listUnits(companyId?: number): Promise<any[]> {
    if (companyId && Number.isInteger(companyId) && companyId > 0) {
      return query(
        `SELECT u.*, p.project_name, d.bhk, d.bathrooms, d.parking_spaces, d.floor_number, d.amenities
         FROM units u LEFT JOIN unit_details d ON d.unit_id = u.unit_id
         LEFT JOIN projects p ON p.project_id = u.project_id
         WHERE u.company_id = $1 ORDER BY u.unit_id DESC`,
        [companyId],
      ).then((result) => result.rows);
    }
    return query(
      `SELECT u.*, p.project_name, d.bhk, d.bathrooms, d.parking_spaces, d.floor_number, d.amenities
       FROM units u LEFT JOIN unit_details d ON d.unit_id = u.unit_id
       LEFT JOIN projects p ON p.project_id = u.project_id
       ORDER BY u.unit_id DESC`,
    ).then((result) => result.rows);
  }

  async addUnitDetails(unitId: number, data: Record<string, any>): Promise<any> {
    const result = await query(
      `INSERT INTO unit_details (unit_id, bhk, bathrooms, parking_spaces, floor_number, amenities)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (unit_id)
       DO UPDATE SET
         bhk = EXCLUDED.bhk,
         bathrooms = EXCLUDED.bathrooms,
         parking_spaces = EXCLUDED.parking_spaces,
         floor_number = EXCLUDED.floor_number,
         amenities = EXCLUDED.amenities
       RETURNING *`,
      [unitId, data['bhk'], data['bathrooms'], data['parking_spaces'], data['floor_number'], data['amenities']],
    );
    return result.rows[0];
  }

  async updateUnitStatus(unitId: number, status: string): Promise<any | null> {
    return this.units.update(unitId, { status });
  }

  async updateUnitDetails(unitId: number, data: { unit_number: string; area_sqft?: number; size_sqft: number; base_price: number; sale_price: number }): Promise<any | null> {
    return this.units.update(unitId, {
      unit_number: data.unit_number,
      area_sqft: data.area_sqft,
      size_sqft: data.size_sqft,
      base_price: data.base_price,
      sale_price: data.sale_price,
    });
  }

  async createCustomer(data: Record<string, any>): Promise<any> {
    return this.customers.insert(this.normalizeCustomerData(data));
  }

  listCustomers(companyId?: number): Promise<any[]> {
    if (companyId && Number.isInteger(companyId) && companyId > 0) {
      return this.customers.findAll(' WHERE company_id = $1 ORDER BY customer_id DESC', [companyId]);
    }
    return this.customers.findAll(' ORDER BY customer_id DESC');
  }

  getCustomer(id: number): Promise<any | null> {
    return this.customers.findById(id);
  }

  updateCustomer(id: number, data: Record<string, any>): Promise<any | null> {
    return this.customers.update(id, this.normalizeCustomerData(data));
  }

  deleteCustomer(id: number): Promise<boolean> {
    return this.customers.remove(id);
  }

  private normalizeCustomerData(data: Record<string, any>): Record<string, any> {
    const normalized = { ...data };

    if (normalized['full_name'] === undefined && normalized['customer_name'] !== undefined) {
      normalized['full_name'] = normalized['customer_name'];
    }

    delete normalized['customer_name'];
    return normalized;
  }
}

class BaseCrudServiceImpl extends BaseCrudService {
  public override insert(data: Record<string, any>): Promise<any> {
    return super.insert(data);
  }

  public override findAll(whereClause = '', params: any[] = []): Promise<any[]> {
    return super.findAll(whereClause, params);
  }

  public override findById(id: number): Promise<any | null> {
    return super.findById(id);
  }

  public override update(id: number, data: Record<string, any>): Promise<any | null> {
    return super.update(id, data);
  }

  public override remove(id: number): Promise<boolean> {
    return super.remove(id);
  }
}