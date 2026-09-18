import { query } from '../db';

export class SalesService {
  async createSale(data: Record<string, any>): Promise<any> {
    const result = await query(
      `INSERT INTO sales (company_id, inquiry_id, unit_id, customer_id, agent_id, sale_price, booking_date, booking_valid_till, sale_status, remarks)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9, 'BOOKED'), $10)
       RETURNING *`,
      [
        data['company_id'],
        data['inquiry_id'],
        data['unit_id'],
        data['customer_id'],
        data['agent_id'],
        data['sale_price'],
        data['booking_date'],
        data['booking_valid_till'],
        data['sale_status'],
        data['remarks'],
      ],
    );
    return result.rows[0];
  }

  async createSaleFromInquiry(data: { company_id: number; inquiry_id: number; unit_id: number; sale_price: number }): Promise<any> {
    const result = await query(
      `SELECT create_sale_from_inquiry($1, $2, $3, $4)`,
      [data['company_id'], data['inquiry_id'], data['unit_id'], data['sale_price']],
    );
    return result.command;
  }

  async listSales(companyId: number): Promise<any[]> {
    const result = await query(`SELECT * FROM sales WHERE company_id = $1 ORDER BY sale_id DESC`, [companyId]);
    return result.rows;
  }

  async updateSaleStatus(saleId: number, saleStatus: string): Promise<any | null> {
    const result = await query(
      `UPDATE sales SET sale_status = $1 WHERE sale_id = $2 RETURNING *`,
      [saleStatus, saleId],
    );
    return result.rows[0] ?? null;
  }

  async addMilestone(data: Record<string, any>): Promise<any> {
    const result = await query(
      `INSERT INTO sale_milestones (sale_id, company_id, milestone_name, amount, due_date, status)
       VALUES ($1, $2, $3, $4, $5, COALESCE($6, 'PENDING'))
       RETURNING *`,
      [data['sale_id'], data['company_id'], data['milestone_name'], data['amount'], data['due_date'], data['status']],
    );
    return result.rows[0];
  }
}