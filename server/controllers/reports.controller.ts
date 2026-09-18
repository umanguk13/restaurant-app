import { Request, Response } from 'express';
import { asyncHandler, extractCompanyId } from '../utils';
import { ReportsService } from '../services/reports.service';

export class ReportsController {
  constructor(private readonly service = new ReportsService()) {}

  public dashboard = asyncHandler(async (req: Request, res: Response) => {
    const companyId = extractCompanyId(req);
    const summary = await this.service.dashboard(companyId);
    res.status(200).json({ success: true, data: summary });
  });

  public salesReport = asyncHandler(async (req: Request, res: Response) => {
    const companyId = extractCompanyId(req);
    const report = await this.service.salesReport(companyId);
    res.status(200).json({ success: true, data: report });
  });

  public paymentsReport = asyncHandler(async (req: Request, res: Response) => {
    const companyId = extractCompanyId(req);
    const report = await this.service.paymentsReport(companyId);
    res.status(200).json({ success: true, data: report });
  });

  public agentPerformance = asyncHandler(async (req: Request, res: Response) => {
    const companyId = extractCompanyId(req);
    const report = await this.service.agentPerformance(companyId);
    res.status(200).json({ success: true, data: report });
  });
}

export const reportsController = new ReportsController();