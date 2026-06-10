import { env } from '../../config/env.js';
import type { ILLMAdapter } from './types.js';
import { MockLLMAdapter } from './mock-adapter.js';
import { OpenRouterAdapter } from './openrouter-adapter.js';
import { LoggingLLMAdapter, RateLimitingLLMAdapter, RetryingLLMAdapter } from './decorators.js';

export class LLMAdapterFactory {
  static create(): ILLMAdapter {
    const base = LLMAdapterFactory.base();
    return new LoggingLLMAdapter(new RetryingLLMAdapter(new RateLimitingLLMAdapter(base, 4, 8), env.LLM_MAX_RETRIES));
  }

  private static base(): ILLMAdapter {
    switch (env.LLM_PROVIDER) {
      case 'mock':
        return new MockLLMAdapter();
      case 'openrouter':
        return new OpenRouterAdapter();
      case 'groq':
        // Groq exposes an OpenAI-compatible /chat/completions API at groq.com.
        // For MVP we reuse the OpenRouter adapter and let the operator override
        // LLM base URL via env post-MVP. Until then, treat as openrouter.
        return new OpenRouterAdapter();
      default:
        return new MockLLMAdapter();
    }
  }
}

export const llm: ILLMAdapter = LLMAdapterFactory.create();
