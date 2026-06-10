import type { Request, Response, NextFunction, RequestHandler } from 'express';

/** Wraps an async controller so thrown errors land in the Express error chain. */
export const asyncHandler =
  <T extends Request = Request>(fn: (req: T, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req as T, res, next)).catch(next);
  };
