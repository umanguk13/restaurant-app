import { query } from '../db';

export class DocumentsService {
  async uploadDocument(data: Record<string, any>): Promise<any> {
    const result = await query(
      `INSERT INTO documents (company_id, sale_id, document_name, document_type, document_url, notes)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [data['company_id'], data['sale_id'], data['document_name'], data['document_type'], data['document_url'], data['notes']],
    );
    return result.rows[0];
  }

  async listDocuments(companyId: number, saleId?: number): Promise<any[]> {
    const params: any[] = [companyId];
    const whereClause = saleId ? ' AND sale_id = $2' : '';
    if (saleId) {
      params.push(saleId);
    }
    const result = await query(
      `SELECT * FROM documents WHERE company_id = $1${whereClause} ORDER BY document_id DESC`,
      params,
    );
    return result.rows;
  }
}