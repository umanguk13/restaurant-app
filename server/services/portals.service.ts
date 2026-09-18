import { query } from '../db/connection';

type PortalInput = {
  company_id?: number;
  portal_name?: string;
  portal_slug?: string;
  status?: string;
};

export class PortalsService {
  async listPortals(companyId?: number): Promise<any[]> {
    if (companyId && Number.isInteger(companyId) && companyId > 0) {
      const result = await query(
        `SELECT p.portal_id, p.company_id, p.portal_name, p.portal_slug, p.status, p.created_at, c.company_name
         FROM portals p
         INNER JOIN companies c ON c.company_id = p.company_id
         WHERE p.company_id = $1 AND p.status <> 'DELETED'
         ORDER BY p.portal_id DESC`,
        [companyId],
      );
      return result.rows;
    }

    const result = await query(
      `SELECT p.portal_id, p.company_id, p.portal_name, p.portal_slug, p.status, p.created_at, c.company_name
       FROM portals p
       INNER JOIN companies c ON c.company_id = p.company_id
       WHERE p.status <> 'DELETED'
       ORDER BY p.portal_id DESC`,
    );
    return result.rows;
  }

  async createPortal(data: PortalInput): Promise<any> {
    const result = await query(
      `INSERT INTO portals (company_id, portal_name, portal_slug, status)
       VALUES ($1, $2, $3, $4)
       RETURNING portal_id, company_id, portal_name, portal_slug, status, created_at`,
      [data.company_id, data.portal_name, data.portal_slug, data.status || 'ACTIVE'],
    );

    const portal = result.rows[0];
    await query(
      `INSERT INTO portal_settings (portal_id, settings_json)
       VALUES ($1, '{}'::jsonb)
       ON CONFLICT (portal_id) DO NOTHING`,
      [portal.portal_id],
    );

    return portal;
  }

  async getPortal(id: number): Promise<any | null> {
    const result = await query(
      `SELECT p.portal_id, p.company_id, p.portal_name, p.portal_slug, p.status, p.created_at, c.company_name
       FROM portals p
       INNER JOIN companies c ON c.company_id = p.company_id
       WHERE p.portal_id = $1`,
      [id],
    );

    return result.rows[0] || null;
  }

  async updatePortal(id: number, data: PortalInput): Promise<any | null> {
    const fields: string[] = [];
    const values: any[] = [];
    let index = 1;

    if (data.portal_name !== undefined) {
      fields.push(`portal_name = $${index++}`);
      values.push(data.portal_name);
    }

    if (data.portal_slug !== undefined) {
      fields.push(`portal_slug = $${index++}`);
      values.push(data.portal_slug);
    }

    if (data.status !== undefined) {
      fields.push(`status = $${index++}`);
      values.push(data.status);
    }

    if (fields.length === 0) {
      return this.getPortal(id);
    }

    values.push(id);

    const result = await query(
      `UPDATE portals
       SET ${fields.join(', ')}
       WHERE portal_id = $${index}
       RETURNING portal_id, company_id, portal_name, portal_slug, status, created_at`,
      values,
    );

    return result.rows[0] || null;
  }

  async deletePortal(id: number): Promise<boolean> {
    const result = await query(
      `UPDATE portals
       SET status = 'DELETED'
       WHERE portal_id = $1`,
      [id],
    );

    return (result.rowCount || 0) > 0;
  }

  async updatePortalStatus(id: number, status: 'ACTIVE' | 'INACTIVE'): Promise<any | null> {
    const result = await query(
      `UPDATE portals
       SET status = $1
       WHERE portal_id = $2
       RETURNING portal_id, company_id, portal_name, portal_slug, status, created_at`,
      [status, id],
    );

    return result.rows[0] || null;
  }

  async getPortalSettings(portalId: number): Promise<any> {
    const result = await query(
      `SELECT portal_id, settings_json, updated_at
       FROM portal_settings
       WHERE portal_id = $1`,
      [portalId],
    );

    if (result.rows[0]) {
      return result.rows[0];
    }

    const inserted = await query(
      `INSERT INTO portal_settings (portal_id, settings_json)
       VALUES ($1, '{}'::jsonb)
       RETURNING portal_id, settings_json, updated_at`,
      [portalId],
    );

    return inserted.rows[0];
  }

  async updatePortalSettings(portalId: number, settings: Record<string, any>): Promise<any> {
    const result = await query(
      `INSERT INTO portal_settings (portal_id, settings_json)
       VALUES ($1, $2::jsonb)
       ON CONFLICT (portal_id)
       DO UPDATE SET
         settings_json = portal_settings.settings_json || EXCLUDED.settings_json,
         updated_at = CURRENT_TIMESTAMP
       RETURNING portal_id, settings_json, updated_at`,
      [portalId, JSON.stringify(settings || {})],
    );

    return result.rows[0];
  }

  async listPortalUsers(portalId: number): Promise<any[]> {
    const result = await query(
      `SELECT u.user_id, u.company_id, u.full_name, u.username, u.status, r.role_name, pu.assigned_at
       FROM portal_users pu
       INNER JOIN users u ON u.user_id = pu.user_id
       LEFT JOIN roles r ON r.role_id = u.role_id
       WHERE pu.portal_id = $1
       ORDER BY pu.assigned_at DESC`,
      [portalId],
    );

    return result.rows;
  }

  async assignPortalUser(portalId: number, userId: number): Promise<any> {
    const check = await query(
      `SELECT p.company_id AS portal_company_id, u.company_id AS user_company_id
       FROM portals p
       INNER JOIN users u ON u.user_id = $2
       WHERE p.portal_id = $1`,
      [portalId, userId],
    );

    const relation = check.rows[0];
    if (!relation) {
      throw new Error('Portal or user not found');
    }

    if (relation.portal_company_id !== relation.user_company_id) {
      throw new Error('User company does not match portal company');
    }

    await query(
      `INSERT INTO portal_users (portal_id, user_id)
       VALUES ($1, $2)
       ON CONFLICT (portal_id, user_id) DO NOTHING`,
      [portalId, userId],
    );

    return {
      portal_id: portalId,
      user_id: userId,
    };
  }

  async removePortalUser(portalId: number, userId: number): Promise<boolean> {
    const result = await query(
      `DELETE FROM portal_users
       WHERE portal_id = $1 AND user_id = $2`,
      [portalId, userId],
    );

    return (result.rowCount || 0) > 0;
  }
}
