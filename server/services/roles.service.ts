import { getClient, query } from '../db/connection';

export class RolesService {
  async listRoles(): Promise<any[]> {
    const result = await query('SELECT role_id, role_name, description FROM roles ORDER BY role_id DESC');
    return result.rows;
  }

  async createRole(data: Record<string, any>): Promise<any> {
    const client = await getClient();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `INSERT INTO roles (role_name, description)
         VALUES ($1, $2)
         RETURNING role_id, role_name, description`,
        [data['role_name'], data['description'] || null],
      );
      await this.replacePermissions(client, result.rows[0].role_id, data['permission_ids']);
      await client.query('COMMIT');
      return this.getRole(result.rows[0].role_id);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async getRole(id: number): Promise<any | null> {
    const result = await query(
      `SELECT r.role_id, r.role_name, r.description,
              COALESCE(array_agg(rp.permission_id) FILTER (WHERE rp.permission_id IS NOT NULL), '{}') AS permission_ids
       FROM roles r
       LEFT JOIN role_permissions rp ON rp.role_id = r.role_id
       WHERE r.role_id = $1
       GROUP BY r.role_id`,
      [id],
    );
    return result.rows[0] || null;
  }

  async updateRole(id: number, data: Record<string, any>): Promise<any | null> {
    const fields: string[] = [];
    const values: any[] = [];
    let index = 1;

    if (data['role_name'] !== undefined) {
      fields.push(`role_name = $${index++}`);
      values.push(data['role_name']);
    }

    if (data['description'] !== undefined) {
      fields.push(`description = $${index++}`);
      values.push(data['description']);
    }

    const permissionIds = data['permission_ids'];

    if (fields.length === 0 && permissionIds === undefined) {
      return this.getRole(id);
    }

    const client = await getClient();
    try {
      await client.query('BEGIN');
      let role;
      if (fields.length > 0) {
        values.push(id);
        const result = await client.query(
          `UPDATE roles SET ${fields.join(', ')} WHERE role_id = $${index} RETURNING role_id`,
          values,
        );
        role = result.rows[0];
      } else {
        const result = await client.query('SELECT role_id FROM roles WHERE role_id = $1', [id]);
        role = result.rows[0];
      }
      if (!role) {
        await client.query('ROLLBACK');
        return null;
      }
      if (permissionIds !== undefined) {
        await this.replacePermissions(client, id, permissionIds);
      }
      await client.query('COMMIT');
      return this.getRole(id);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private async replacePermissions(client: any, roleId: number, permissionIds?: number[]): Promise<void> {
    await client.query('DELETE FROM role_permissions WHERE role_id = $1', [roleId]);
    for (const permissionId of permissionIds || []) {
      await client.query(
        `INSERT INTO role_permissions (role_id, permission_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [roleId, permissionId],
      );
    }
  }

  async deleteRole(id: number): Promise<boolean> {
    const result = await query('DELETE FROM roles WHERE role_id = $1', [id]);
    return (result.rowCount || 0) > 0;
  }

  async listPermissions(): Promise<any[]> {
    const result = await query(
      `SELECT permission_id, permission_key, permission_name, description
       FROM permissions
       ORDER BY permission_id DESC`,
    );
    return result.rows;
  }

  async getUserRoles(userId: number): Promise<any[]> {
    const result = await query(
      `SELECT r.role_id, r.role_name, r.description
       FROM user_roles ur
       INNER JOIN roles r ON r.role_id = ur.role_id
       WHERE ur.user_id = $1
       ORDER BY r.role_id DESC`,
      [userId],
    );
    return result.rows;
  }

  async replaceUserRoles(userId: number, roleIds: number[]): Promise<any[]> {
    const client = await getClient();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM user_roles WHERE user_id = $1', [userId]);

      for (const roleId of roleIds) {
        await client.query(
          `INSERT INTO user_roles (user_id, role_id)
           VALUES ($1, $2)
           ON CONFLICT DO NOTHING`,
          [userId, roleId],
        );
      }

      await client.query('COMMIT');
      return this.getUserRoles(userId);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
