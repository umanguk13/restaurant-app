import { Request, Response } from 'express';
import { asyncHandler } from '../utils';
import { CompanyAdminService } from '../services/company-admin.service';

function extractCompanyId(req: Request): number | undefined {
  const isSuperAdmin = req.user?.role_name === 'SUPER_ADMIN';

  const scopedSources = [
    req.body?.company_id,
    req.query['company_id'],
    req.headers['x-company-id'],
  ];

  const defaultSources = [
    req.user?.company_id,
    ...scopedSources,
  ];

  const sources = isSuperAdmin ? scopedSources : defaultSources;

  for (const source of sources) {
    if (source !== undefined && source !== null && source !== '') {
      const num = Number(source);
      if (Number.isInteger(num) && num > 0) {
        return num;
      }
    }
  }
  return undefined;
}

export class CompanyAdminController {
  constructor(private readonly service = new CompanyAdminService()) { }

  public createUser = asyncHandler(async (req: Request, res: Response) => {
    const companyId = extractCompanyId(req);
    const user = await this.service.createUser({ ...req.body, company_id: companyId });
    res.status(201).json({ success: true, data: user });
  });

  public getUser = asyncHandler(async (req: Request, res: Response) => {
    const user = await this.service.getUser(Number(req.params['id']), extractCompanyId(req));
    res.status(200).json({ success: true, data: user });
  });

  public updateUser = asyncHandler(async (req: Request, res: Response) => {
    const companyId = extractCompanyId(req);
    const scopeCompanyId = req.user?.role_name === 'SUPER_ADMIN' ? undefined : companyId;
    const user = await this.service.updateUser(Number(req.params['id']), { ...req.body, company_id: companyId }, scopeCompanyId);
    res.status(200).json({ success: true, data: user });
  });

  public deleteUser = asyncHandler(async (req: Request, res: Response) => {
    const deleted = await this.service.deleteUser(Number(req.params['id']), extractCompanyId(req));
    res.status(200).json({ success: deleted });
  });

  public getUsers = asyncHandler(async (req: Request, res: Response) => {
    const companyId = extractCompanyId(req);
    const users = await this.service.listUsers(companyId);
    res.status(200).json({ success: true, data: users });
  });

  public createAgent = asyncHandler(async (req: Request, res: Response) => {
    const companyId = extractCompanyId(req);
    const agent = await this.service.createAgent({ ...req.body, company_id: companyId });
    res.status(201).json({ success: true, data: agent });
  });

  public getAgents = asyncHandler(async (req: Request, res: Response) => {
    const companyId = extractCompanyId(req);
    const agents = await this.service.listAgents(companyId);
    res.status(200).json({ success: true, data: agents });
  });

  public createProject = asyncHandler(async (req: Request, res: Response) => {
    const companyId = extractCompanyId(req);
    const project = await this.service.createProject({ ...req.body, company_id: companyId });
    res.status(201).json({ success: true, data: project });
  });

  public getProjects = asyncHandler(async (req: Request, res: Response) => {
    const companyId = extractCompanyId(req);
    const projects = await this.service.listProjects(companyId);
    res.status(200).json({ success: true, data: projects });
  });

  public getProject = asyncHandler(async (req: Request, res: Response) => {
    const project = await this.service.getProject(Number(req.params['id']));
    res.status(200).json({ success: true, data: project });
  });

  public updateProject = asyncHandler(async (req: Request, res: Response) => {
    const project = await this.service.updateProject(Number(req.params['id']), req.body);
    res.status(200).json({ success: true, data: project });
  });

  public deleteProject = asyncHandler(async (req: Request, res: Response) => {
    const deleted = await this.service.deleteProject(Number(req.params['id']));
    res.status(200).json({ success: deleted });
  });

  public createUnit = asyncHandler(async (req: Request, res: Response) => {
    const companyId = extractCompanyId(req);
    const unit = await this.service.createUnit({ ...req.body, company_id: companyId });
    res.status(201).json({ success: true, data: unit });
  });

  public getUnits = asyncHandler(async (req: Request, res: Response) => {
    const companyId = extractCompanyId(req);
    const units = await this.service.listUnits(companyId);
    res.status(200).json({ success: true, data: units });
  });

  public addUnitDetails = asyncHandler(async (req: Request, res: Response) => {
    const details = await this.service.addUnitDetails(Number(req.params['id']), req.body);
    res.status(201).json({ success: true, data: details });
  });

  public updateUnitStatus = asyncHandler(async (req: Request, res: Response) => {
    const unit = await this.service.updateUnitStatus(Number(req.params['id']), req.body.status);
    res.status(200).json({ success: true, data: unit });
  });

  public updateUnitDetails = asyncHandler(async (req: Request, res: Response) => {
    const unit = await this.service.updateUnitDetails(Number(req.params['id']), req.body);
    res.status(200).json({ success: true, data: unit });
  });

  public createCustomer = asyncHandler(async (req: Request, res: Response) => {
    const companyId = extractCompanyId(req);
    const customer = await this.service.createCustomer({ ...req.body, company_id: companyId });
    res.status(201).json({ success: true, data: customer });
  });

  public getCustomers = asyncHandler(async (req: Request, res: Response) => {
    const companyId = extractCompanyId(req);
    const customers = await this.service.listCustomers(companyId);
    res.status(200).json({ success: true, data: customers });
  });

  public getCustomer = asyncHandler(async (req: Request, res: Response) => {
    const customer = await this.service.getCustomer(Number(req.params['id']));
    res.status(200).json({ success: true, data: customer });
  });

  public updateCustomer = asyncHandler(async (req: Request, res: Response) => {
    const customer = await this.service.updateCustomer(Number(req.params['id']), req.body);
    res.status(200).json({ success: true, data: customer });
  });

  public deleteCustomer = asyncHandler(async (req: Request, res: Response) => {
    const deleted = await this.service.deleteCustomer(Number(req.params['id']));
    res.status(200).json({ success: deleted });
  });
}

export const companyAdminController = new CompanyAdminController();