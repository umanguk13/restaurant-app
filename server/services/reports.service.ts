import { query } from '../db';

export class ReportsService {
  async dashboard(companyId?: number): Promise<any> {
    const filter = companyId && Number.isInteger(companyId) && companyId > 0 ? ' WHERE company_id = $1' : '';
    const params = companyId && Number.isInteger(companyId) && companyId > 0 ? [companyId] : [];

    const [sales, payments, inquiries, customers, projects, units] = await Promise.all([
      query(`SELECT COUNT(*)::int AS count, COALESCE(SUM(sale_price), 0)::numeric AS total FROM sales${filter}`, params),
      query(`SELECT COUNT(*)::int AS count, COALESCE(SUM(amount), 0)::numeric AS total FROM payments${filter}`, params),
      query(`SELECT COUNT(*)::int AS count FROM inquiries${filter}`, params),
      query(`SELECT COUNT(*)::int AS count FROM customers${filter}`, params),
      query(`SELECT COUNT(*)::int AS count FROM projects${filter}`, params),
      query(`SELECT COUNT(*)::int AS count FROM units${filter}`, params),
    ]);

    return {
      sales: sales.rows[0],
      payments: payments.rows[0],
      inquiries: inquiries.rows[0],
      customers: customers.rows[0],
      projects: projects.rows[0],
      units: units.rows[0],
    };
  }

  async salesReport(companyId?: number): Promise<any[]> {
    if (companyId && Number.isInteger(companyId) && companyId > 0) {
      const result = await query(
        `SELECT sale_id, company_id, unit_id, customer_id, agent_id, sale_price, sale_status, booking_date, created_at
         FROM sales WHERE company_id = $1 ORDER BY sale_id DESC`,
        [companyId],
      );
      return result.rows;
    }
    const result = await query(
      `SELECT sale_id, company_id, unit_id, customer_id, agent_id, sale_price, sale_status, booking_date, created_at
       FROM sales ORDER BY sale_id DESC`,
    );
    return result.rows;
  }

  async paymentsReport(companyId?: number): Promise<any[]> {
    if (companyId && Number.isInteger(companyId) && companyId > 0) {
      const result = await query(
        `SELECT payment_id, company_id, sale_id, amount, payment_mode, payment_status, payment_date, created_at
         FROM payments WHERE company_id = $1 ORDER BY payment_id DESC`,
        [companyId],
      );
      return result.rows;
    }
    const result = await query(
      `SELECT payment_id, company_id, sale_id, amount, payment_mode, payment_status, payment_date, created_at
       FROM payments ORDER BY payment_id DESC`,
    );
    return result.rows;
  }

  async agentPerformance(companyId?: number): Promise<any[]> {
    if (companyId && Number.isInteger(companyId) && companyId > 0) {
      const result = await query(
        `SELECT a.agent_id, a.agent_name, COUNT(s.sale_id)::int AS sales_count, COALESCE(SUM(s.sale_price), 0)::numeric AS total_sales
         FROM agents a
         LEFT JOIN sales s ON s.agent_id = a.agent_id
         WHERE a.company_id = $1
         GROUP BY a.agent_id, a.agent_name
         ORDER BY total_sales DESC`,
        [companyId],
      );
      return result.rows;
    }
    const result = await query(
      `SELECT a.agent_id, a.agent_name, COUNT(s.sale_id)::int AS sales_count, COALESCE(SUM(s.sale_price), 0)::numeric AS total_sales
       FROM agents a
       LEFT JOIN sales s ON s.agent_id = a.agent_id
       GROUP BY a.agent_id, a.agent_name
       ORDER BY total_sales DESC`,
    );
    return result.rows;
  }
}