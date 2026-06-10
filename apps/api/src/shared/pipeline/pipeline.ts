import { PipelineError, RetryableError } from '../errors/index.js';
import { logger } from '../http/logger.js';

export interface StepContext {
  correlationId: string;
  attempt: number;
  maxAttempts: number;
  /** Free-form per-pipeline metadata (tenant ids, locale, etc.). */
  meta: Record<string, unknown>;
}

export interface PipelineStep<TIn, TOut> {
  readonly name: string;
  execute(ctx: StepContext, input: TIn): Promise<TOut>;
}

function backoff(attempt: number): Promise<void> {
  const ms = Math.min(8000, 250 * 2 ** attempt);
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * GoF Pipes-and-Filters (a.k.a. Chain of Responsibility for ordered steps).
 * The v2 in-process replacement for n8n workflows. Each step is independently
 * unit-testable; the whole pipeline integration-tests against MockLLMAdapter.
 */
export class Pipeline<TIn, TOut> {
  constructor(private readonly steps: PipelineStep<any, any>[]) {}

  async run(ctx: StepContext, input: TIn): Promise<TOut> {
    let value: any = input;
    for (const step of this.steps) {
      const start = Date.now();
      try {
        value = await step.execute(ctx, value);
        logger.debug(
          { step: step.name, ms: Date.now() - start, correlationId: ctx.correlationId },
          'pipeline step ok',
        );
      } catch (err) {
        if (err instanceof RetryableError && ctx.attempt < ctx.maxAttempts) {
          logger.warn(
            { step: step.name, err, attempt: ctx.attempt },
            'retryable step error; backing off',
          );
          await backoff(ctx.attempt);
          ctx.attempt += 1;
          return this.run(ctx, input);
        }
        throw new PipelineError(step.name, err);
      }
    }
    return value as TOut;
  }
}

export function newStepContext(opts: Partial<StepContext> = {}): StepContext {
  return {
    correlationId: opts.correlationId ?? cryptoRandomId(),
    attempt: opts.attempt ?? 0,
    maxAttempts: opts.maxAttempts ?? 3,
    meta: opts.meta ?? {},
  };
}

function cryptoRandomId(): string {
  // Lightweight (not security-grade) — enough for trace correlation
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}
