import { Router } from 'express';
import { asyncHandler } from '../../shared/http/async-handler.js';
import { validate } from '../../shared/http/validate.js';
import { authRateLimit } from '../../shared/http/rate-limit.js';
import {
  LoginDto,
  RefreshDto,
  RegisterInvestorDto,
  RegisterStartupDto,
} from './auth.dto.js';
import { authService } from './auth.service.js';
import { requireAuth, type AuthedRequest } from './auth.middleware.js';

export const authRouter = Router();

authRouter.post(
  '/register/startup',
  authRateLimit,
  validate(RegisterStartupDto),
  asyncHandler(async (req, res) => {
    const result = await authService.registerStartup(req.body);
    res.status(201).json(result);
  }),
);

authRouter.post(
  '/register/investor',
  authRateLimit,
  validate(RegisterInvestorDto),
  asyncHandler(async (req, res) => {
    const result = await authService.registerInvestor(req.body);
    res.status(201).json(result);
  }),
);

authRouter.post(
  '/login',
  authRateLimit,
  validate(LoginDto),
  asyncHandler(async (req, res) => {
    const result = await authService.login(req.body);
    res.json(result);
  }),
);

authRouter.post(
  '/refresh',
  validate(RefreshDto),
  asyncHandler(async (req, res) => {
    const tokens = await authService.refresh(req.body.refreshToken);
    res.json({ tokens });
  }),
);

authRouter.post(
  '/logout',
  validate(RefreshDto),
  asyncHandler(async (req, res) => {
    await authService.logout(req.body.refreshToken);
    res.status(204).end();
  }),
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  }),
);
