import { query } from '../db';

export class CommissionsService {
  async listCommissions(companyId: number): Promise<any[]> {
    const result = await query(`SELECT * FROM commissions WHERE company_id = $1 ORDER BY commission_id DESC`, [companyId]);
    return result.rows;
  }

  async markCommissionPaid(commissionId: number): Promise<any | null> {
    const result = await query(
      `UPDATE commissions SET payout_status = 'PAID' WHERE commission_id = $1 RETURNING *`,
      [commissionId],
    );
    return result.rows[0] ?? null;
  }
}