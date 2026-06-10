import type { ILLMAdapter, LLMChunk, LLMRequest, LLMResponse } from './types.js';
import { logger } from '../http/logger.js';
import { RetryableError } from '../errors/index.js';

/** Logs every prompt/response with token counts. (GoF Decorator) */
export class LoggingLLMAdapter implements ILLMAdapter {
  readonly name: string;
  constructor(private readonly inner: ILLMAdapter) {
    this.name = `logging(${inner.name})`;
  }
  async invoke(req: LLMRequest): Promise<LLMResponse> {
    const start = Date.now();
    const res = await this.inner.invoke(req);
    logger.info(
      {
        adapter: this.inner.name,
        ms: Date.now() - start,
        prompt: req.messages.length,
        completion: res.completionTokens,
      },
      'llm.invoke',
    );
    return res;
  }
  stream(req: LLMRequest): AsyncIterable<LLMChunk> {
    return this.inner.stream(req);
  }
  embed(input: string | string[]): Promise<number[][]> {
    return this.inner.embed(input);
  }
}

/** Retries on RetryableError with exponential back-off. (GoF Decorator) */
export class RetryingLLMAdapter implements ILLMAdapter {
  readonly name: string;
  constructor(
    private readonly inner: ILLMAdapter,
    private readonly maxAttempts = 3,
  ) {
    this.name = `retrying(${inner.name})`;
  }

  async invoke(req: LLMRequest): Promise<LLMResponse> {
    let lastErr: unknown;
    for (let i = 0; i < this.maxAttempts; i++) {
      try {
        return await this.inner.invoke(req);
      } catch (err) {
        lastErr = err;
        if (!(err instanceof RetryableError)) throw err;
        await new Promise((r) => setTimeout(r, Math.min(8000, 250 * 2 ** i)));
      }
    }
    throw lastErr;
  }

  stream(req: LLMRequest): AsyncIterable<LLMChunk> {
    return this.inner.stream(req);
  }
  embed(input: string | string[]): Promise<number[][]> {
    return this.inner.embed(input);
  }
}

/** Simple in-memory token-bucket rate limiter. (GoF Decorator) */
export class RateLimitingLLMAdapter implements ILLMAdapter {
  readonly name: string;
  private tokens: number;
  private last = Date.now();
  constructor(
    private readonly inner: ILLMAdapter,
    private readonly ratePerSec = 4,
    private readonly burst = 8,
  ) {
    this.name = `rateLimit(${inner.name})`;
    this.tokens = burst;
  }
  private async take(): Promise<void> {
    while (true) {
      const now = Date.now();
      const elapsed = (now - this.last) / 1000;
      this.last = now;
      this.tokens = Math.min(this.burst, this.tokens + elapsed * this.ratePerSec);
      if (this.tokens >= 1) {
        this.tokens -= 1;
        return;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  async invoke(req: LLMRequest): Promise<LLMResponse> {
    await this.take();
    return this.inner.invoke(req);
  }
  async *stream(req: LLMRequest): AsyncIterable<LLMChunk> {
    await this.take();
    yield* this.inner.stream(req);
  }
  embed(input: string | string[]): Promise<number[][]> {
    return this.inner.embed(input);
  }
}
