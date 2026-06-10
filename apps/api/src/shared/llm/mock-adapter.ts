import type { ILLMAdapter, LLMChunk, LLMRequest, LLMResponse } from './types.js';
import { env } from '../../config/env.js';

/**
 * Deterministic mock used in tests and when LLM_PROVIDER=mock. It echoes the
 * last user turn with a stock follow-up question and emits the end marker
 * after 5 turns so the extraction pipeline can be exercised end-to-end.
 */
export class MockLLMAdapter implements ILLMAdapter {
  readonly name = 'mock';

  async invoke(req: LLMRequest): Promise<LLMResponse> {
    const lastUser = [...req.messages].reverse().find((m) => m.role === 'user');
    const turnNo = req.messages.filter((m) => m.role === 'user').length;
    const isExtractionPrompt = (req.messages[0]?.content ?? '').includes('structured-extraction');
    if (isExtractionPrompt) {
      const json = JSON.stringify({
        problem: 'Auto-mock problem',
        solution: 'Auto-mock solution',
        market: null,
        traction: null,
        ask: '500k seed',
        sector: 'B2B SaaS',
        stage: 'pre-seed',
      });
      return { content: json, finishReason: 'stop', model: 'mock' };
    }
    if (turnNo >= 5) {
      return { content: '<END_OF_INTERVIEW/>', finishReason: 'stop', model: 'mock' };
    }
    return {
      content: `Anladım. ${lastUser?.content ?? ''} ile ilgili biraz daha detay verir misiniz?`,
      finishReason: 'stop',
      model: 'mock',
    };
  }

  async *stream(req: LLMRequest): AsyncIterable<LLMChunk> {
    const full = (await this.invoke(req)).content;
    for (const word of full.split(/(\s+)/)) {
      yield { delta: word, done: false };
      await new Promise((r) => setTimeout(r, 5));
    }
    yield { delta: '', done: true };
  }

  async embed(input: string | string[]): Promise<number[][]> {
    const arr = Array.isArray(input) ? input : [input];
    return arr.map((s) => deterministicVector(s, env.LLM_EMBED_DIM));
  }
}

function deterministicVector(text: string, dim: number): number[] {
  // Simple, deterministic, NOT semantic — fine for tests.
  const v: number[] = new Array(dim).fill(0);
  for (let i = 0; i < text.length; i++) {
    v[i % dim] += (text.charCodeAt(i) % 23) - 11;
  }
  // L2 normalise
  let norm = 0;
  for (const x of v) norm += x * x;
  norm = Math.sqrt(norm) || 1;
  return v.map((x) => x / norm);
}
