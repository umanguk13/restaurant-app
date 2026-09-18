import { query } from '../db';

export class CrmService {
  async createInquiry(data: Record<string, any>): Promise<any> {
    const result = await query(
      `INSERT INTO inquiries (company_id, customer_id, agent_id, project_id, unit_id, unit_type, discussion_notes, next_followup_date, followup_status, inquiry_status, inquiry_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9, 'PENDING'), COALESCE($10, 'NEW'), $11)
       RETURNING *`,
      [
        data['company_id'],
        data['customer_id'],
        data['agent_id'],
        data['project_id'],
        data['unit_id'],
        data['unit_type'],
        data['discussion_notes'] || data['notes'],
        data['next_followup_date'],
        data['followup_status'],
        data['inquiry_status'],
        data['inquiry_date'],
      ],
    );
    return result.rows[0];
  }

  async listInquiries(companyId?: number, includeAll = false): Promise<any[]> {
    const selectInquiries = `
      SELECT i.*, c.full_name AS customer_name, p.project_name, u.unit_number
      FROM inquiries i
      LEFT JOIN customers c ON c.customer_id = i.customer_id
      LEFT JOIN projects p ON p.project_id = i.project_id
      LEFT JOIN units u ON u.unit_id = i.unit_id`;

    if (includeAll) {
      const result = await query(`${selectInquiries} ORDER BY i.inquiry_id DESC`);
      return result.rows;
    }

    if (!companyId || !Number.isInteger(companyId) || companyId < 1) {
      return [];
    }

    const result = await query(
      `${selectInquiries} WHERE i.company_id = $1 ORDER BY i.inquiry_id DESC`,
      [companyId],
    );
    return result.rows;
  }

  async addFollowup(inquiryId: number, data: Record<string, any>): Promise<any> {
    const result = await query(
      `INSERT INTO inquiry_followups (inquiry_id, company_id, notes, followup_date)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [inquiryId, data['company_id'], data['notes'], data['followup_date']],
    );
    await query(
      `UPDATE inquiries SET next_followup_date = $1, followup_status = 'PENDING' WHERE inquiry_id = $2`,
      [data['followup_date'], inquiryId],
    );
    return result.rows[0];
  }

  async convertInquiryToSale(inquiryId: number, data: { unit_id: number; sale_price: number; company_id: number }): Promise<any> {
    const inquiryResult = await query(
      `SELECT inquiry_id, company_id, customer_id, agent_id FROM inquiries WHERE inquiry_id = $1`,
      [inquiryId],
    );
    const inquiry = inquiryResult.rows[0];
    if (!inquiry) {
      throw new Error('Inquiry not found');
    }

    const saleResult = await query(
      `INSERT INTO sales (company_id, inquiry_id, unit_id, customer_id, agent_id, sale_price, sale_status)
       VALUES ($1, $2, $3, $4, $5, $6, 'BOOKED')
       RETURNING *`,
      [data['company_id'], inquiryId, data['unit_id'], inquiry.customer_id, inquiry.agent_id, data['sale_price']],
    );

    await query(
      `UPDATE inquiries SET inquiry_status = 'CONVERTED', followup_status = 'CONVERTED' WHERE inquiry_id = $1`,
      [inquiryId],
    );

    return saleResult.rows[0];
  }
}