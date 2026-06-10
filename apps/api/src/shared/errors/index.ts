// Typed errors used across the API. The HTTP error mapper in shared/http/
// translates these to status codes; the Pipeline runner uses RetryableError
// to decide whether to retry a step.

export class AppError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: unknown;

  constructor(message: string, opts: { code: string; status: number; details?: unknown }) {
    super(message);
    this.name = this.constructor.name;
    this.code = opts.code;
    this.status = opts.status;
    this.details = opts.details;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, { code: 'validation_error', status: 400, details });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super(message, { code: 'unauthorized', status: 401 });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(message, { code: 'forbidden', status: 403 });
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Not found') {
    super(message, { code: 'not_found', status: 404 });
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, { code: 'conflict', status: 409 });
  }
}

export class RateLimitError extends AppError {
  constructor(message = 'Too many requests') {
    super(message, { code: 'rate_limited', status: 429 });
  }
}

export class RetryableError extends Error {
  constructor(
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'RetryableError';
  }
}

export class FatalError extends Error {
  constructor(
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'FatalError';
  }
}

export class PipelineError extends AppError {
  constructor(
    public readonly stepName: string,
    public readonly cause: unknown,
  ) {
    super(`Pipeline step "${stepName}" failed`, {
      code: 'pipeline_error',
      status: 503,
      details: cause instanceof Error ? { name: cause.name, message: cause.message } : cause,
    });
  }
}
