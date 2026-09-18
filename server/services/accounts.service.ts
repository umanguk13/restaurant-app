import { query } from '../db';

export class AccountsService {
  async addPayment(data: Record<string, any>): Promise<any> {
    const saleResult = await query(`SELECT sale_id, sale_price FROM sales WHERE sale_id = $1`, [data['sale_id']]);
    const sale = saleResult.rows[0];
    if (!sale) {
      throw new Error('Sale not found');
    }

    const paidResult = await query(
      `SELECT COALESCE(SUM(amount), 0) AS total_paid FROM payments WHERE sale_id = $1 AND COALESCE(payment_status, 'PENDING') <> 'REJECTED'`,
      [data['sale_id']],
    );
    const totalPaid = Number(paidResult.rows[0]?.total_paid || 0);
    const newAmount = Number(data['amount'] || 0);
    if (totalPaid + newAmount > Number(sale.sale_price || 0)) {
      throw new Error('Payment cannot exceed sale amount');
    }

    const result = await query(
      `INSERT INTO payments (company_id, sale_id, amount, payment_date, payment_mode, payment_status)
       VALUES ($1, $2, $3, $4, $5, COALESCE($6, 'PENDING'))
       RETURNING *`,
      [data['company_id'], data['sale_id'], data['amount'], data['payment_date'], data['payment_mode'], data['payment_status']],
    );
    return result.rows[0];
  }

  async listPayments(companyId: number): Promise<any[]> {
    const result = await query(`SELECT * FROM payments WHERE company_id = $1 ORDER BY payment_id DESC`, [companyId]);
    return result.rows;
  }

  async verifyPayment(paymentId: number): Promise<any | null> {
    const result = await query(
      `UPDATE payments SET payment_status = 'VERIFIED' WHERE payment_id = $1 RETURNING *`,
      [paymentId],
    );
    return result.rows[0] ?? null;
  }
}