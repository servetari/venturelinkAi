import type { ILLMAdapter, LLMChunk, LLMRequest, LLMResponse } from './types.js';
import { env } from '../../config/env.js';
import { RetryableError } from '../errors/index.js';

/**
 * Minimal OpenRouter (OpenAI-compatible /chat/completions) adapter. Streaming
 * uses SSE. Embeddings hit /embeddings on the same provider.
 */
export class OpenRouterAdapter implements ILLMAdapter {
  readonly name = 'openrouter';
  private base = 'https://openrouter.ai/api/v1';

  /**
   * Build the auth header. Chat calls use LLM_API_KEY; embeddings prefer
   * LLM_EMBED_API_KEY when set so operators can route embed traffic through a
   * separate OpenRouter key (e.g. for billing / quota isolation), falling back
   * to LLM_API_KEY if no dedicated embed key is configured.
   */
  private headers(apiKey?: string): Record<string, string> {
    const key = apiKey ?? env.LLM_API_KEY;
    if (!key) throw new Error('LLM_API_KEY not configured for openrouter');
    return {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://venturelink.local',
      'X-Title': 'VentureLink AI',
    };
  }

  async invoke(req: LLMRequest): Promise<LLMResponse> {
    const ac = new AbortController();
    const to = setTimeout(() => ac.abort(), env.LLM_TIMEOUT_MS);
    try {
      const res = await fetch(`${this.base}/chat/completions`, {
        method: 'POST',
        headers: this.headers(),
        signal: ac.signal,
        body: JSON.stringify({
          model: req.model ?? env.LLM_MODEL,
          messages: req.messages,
          temperature: req.temperature ?? 0.4,
          max_tokens: req.maxTokens,
          stop: req.stopSequences,
          response_format: req.jsonMode ? { type: 'json_object' } : undefined,
        }),
      });
      if (res.status >= 500 || res.status === 429) {
        throw new RetryableError(`openrouter ${res.status}`);
      }
      if (!res.ok) throw new Error(`openrouter ${res.status} ${await res.text()}`);
      const data = (await res.json()) as any;
      const choice = data.choices?.[0];
      return {
        content: choice?.message?.content ?? '',
        finishReason: choice?.finish_reason ?? 'stop',
        promptTokens: data.usage?.prompt_tokens,
        completionTokens: data.usage?.completion_tokens,
        model: data.model,
      };
    } finally {
      clearTimeout(to);
    }
  }

  async *stream(req: LLMRequest): AsyncIterable<LLMChunk> {
    const ac = new AbortController();
    const to = setTimeout(() => ac.abort(), env.LLM_TIMEOUT_MS);
    try {
      const res = await fetch(`${this.base}/chat/completions`, {
        method: 'POST',
        headers: this.headers(),
        signal: ac.signal,
        body: JSON.stringify({
          model: req.model ?? env.LLM_MODEL,
          messages: req.messages,
          temperature: req.temperature ?? 0.4,
          max_tokens: req.maxTokens,
          stop: req.stopSequences,
          stream: true,
        }),
      });
      if (!res.ok || !res.body) throw new Error(`openrouter stream ${res.status}`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() ?? '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const data = trimmed.slice(5).trim();
          if (data === '[DONE]') {
            yield { delta: '', done: true };
            return;
          }
          try {
            const parsed = JSON.parse(data) as any;
            const delta: string = parsed.choices?.[0]?.delta?.content ?? '';
            if (delta) yield { delta, done: false };
          } catch {
            // ignore malformed keep-alive lines
          }
        }
      }
      yield { delta: '', done: true };
    } finally {
      clearTimeout(to);
    }
  }

  async embed(input: string | string[]): Promise<number[][]> {
    // dimensions: OpenAI text-embedding-3-* modelleri ozel; backend pgvector
    // kolonu vector(768) oldugu icin EMBED_DIM'i pass ediyoruz. Modeli desteklemeyen
    // provider'lar bu alani gormezden gelir (default boyut doner — o zaman mismatch).
    const body: Record<string, unknown> = {
      model: env.LLM_EMBED_MODEL,
      input,
    };
    if (env.LLM_EMBED_MODEL.startsWith('text-embedding-3')) {
      body.dimensions = env.LLM_EMBED_DIM;
    }
    const res = await fetch(`${this.base}/embeddings`, {
      method: 'POST',
      headers: this.headers(env.LLM_EMBED_API_KEY),
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`openrouter embed ${res.status}`);
    const data = (await res.json()) as any;
    return (data.data ?? []).map((d: any) => d.embedding as number[]);
  }
}
