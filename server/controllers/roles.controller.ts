import { Request, Response } from 'express';
import { asyncHandler } from '../utils';
import { RolesService } from '../services/roles.service';

export class RolesController {
  constructor(private readonly service = new RolesService()) {}

  public getRoles = asyncHandler(async (_req: Request, res: Response) => {
    const roles = await this.service.listRoles();
    res.status(200).json({ success: true, data: roles });
  });

  public createRole = asyncHandler(async (req: Request, res: Response) => {
    const role = await this.service.createRole(req.body);
    res.status(201).json({ success: true, data: role });
  });

  public getRole = asyncHandler(async (req: Request, res: Response) => {
    const role = await this.service.getRole(Number(req.params['id']));
    if (!role) {
      res.status(404).json({ success: false, message: 'Role not found' });
      return;
    }

    res.status(200).json({ success: true, data: role });
  });

  public updateRole = asyncHandler(async (req: Request, res: Response) => {
    const role = await this.service.updateRole(Number(req.params['id']), req.body);
    if (!role) {
      res.status(404).json({ success: false, message: 'Role not found' });
      return;
    }

    res.status(200).json({ success: true, data: role });
  });

  public deleteRole = asyncHandler(async (req: Request, res: Response) => {
    const deleted = await this.service.deleteRole(Number(req.params['id']));
    if (!deleted) {
      res.status(404).json({ success: false, message: 'Role not found' });
      return;
    }

    res.status(200).json({ success: true });
  });

  public getPermissions = asyncHandler(async (_req: Request, res: Response) => {
    const permissions = await this.service.listPermissions();
    res.status(200).json({ success: true, data: permissions });
  });

  public getUserRoles = asyncHandler(async (req: Request, res: Response) => {
    const roles = await this.service.getUserRoles(Number(req.params['id']));
    res.status(200).json({ success: true, data: roles });
  });

  public replaceUserRoles = asyncHandler(async (req: Request, res: Response) => {
    const roleIds = req.body.role_ids as number[];
    const roles = await this.service.replaceUserRoles(Number(req.params['id']), roleIds);
    res.status(200).json({ success: true, data: roles });
  });
}

export const rolesController = new RolesController();
