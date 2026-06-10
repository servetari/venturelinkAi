import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { tokenIssuer, type AccessClaims } from '../../shared/crypto/token-issuer.js';
import { ForbiddenError, UnauthorizedError } from '../../shared/errors/index.js';

export interface AuthedRequest extends Request {
  user?: { id: string; role: AccessClaims['role'] };
}

export const requireAuth: RequestHandler = (req: AuthedRequest, _res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(new UnauthorizedError('missing bearer token'));
  const token = header.slice('Bearer '.length);
  try {
    const claims = tokenIssuer.verifyAccess(token);
    req.user = { id: claims.sub, role: claims.role };
    next();
  } catch (err) {
    next(err);
  }
};

export const requireRole =
  (...allowed: AccessClaims['role'][]): RequestHandler =>
  (req: AuthedRequest, _res, next) => {
    if (!req.user) return next(new UnauthorizedError());
    if (!allowed.includes(req.user.role)) return next(new ForbiddenError(`requires role: ${allowed.join('|')}`));
    next();
  };
