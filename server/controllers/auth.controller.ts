import { Request, Response } from 'express';
import { asyncHandler } from '../utils';
import { AuthService } from '../services/auth.service';

export class AuthController {
  constructor(private readonly authService = new AuthService()) {}

  public login = asyncHandler(async (req: Request, res: Response) => {
    const { username, password } = req.body;
    const result = await this.authService.login(username, password);
    res.status(200).json({
      success: true,
      token: result.token,
      role: result.role,
      company_id: result.company_id,
      user: result.user,
    });
  });

  public me = asyncHandler(async (req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      data: await this.authService.me(req.user!),
    });
  });

  public updateProfile = asyncHandler(async (req: Request, res: Response) => {
    const user = await this.authService.updateProfile(req.user!.user_id, req.body);
    res.status(200).json({ success: true, data: user });
  });

  public logout = asyncHandler(async (_req: Request, res: Response) => {
    res.status(200).json({ success: true, message: 'Logged out successfully' });
  });

  public refresh = asyncHandler(async (req: Request, res: Response) => {
    const result = await this.authService.refresh(req.user!);
    res.status(200).json({
      success: true,
      token: result.token,
      user: result.user,
    });
  });

  public logoutAll = asyncHandler(async (_req: Request, res: Response) => {
    res.status(200).json({ success: true, message: 'Logged out from all sessions successfully' });
  });

  public forgotPassword = asyncHandler(async (req: Request, res: Response) => {
    const identifier = req.body.identifier || req.body.username || req.body.email || '';
    await this.authService.forgotPassword(identifier);
    res.status(200).json({ success: true, message: 'If the account exists, reset instructions have been sent.' });
  });

  public resetPassword = asyncHandler(async (req: Request, res: Response) => {
    const { username, new_password } = req.body;
    await this.authService.resetPassword(username, new_password);
    res.status(200).json({ success: true, message: 'Password reset successfully' });
  });

  public changePassword = asyncHandler(async (req: Request, res: Response) => {
    const { current_password, new_password } = req.body;
    await this.authService.changePassword(req.user!.user_id, current_password, new_password);
    res.status(200).json({ success: true, message: 'Password changed successfully' });
  });
}

export const authController = new AuthController();