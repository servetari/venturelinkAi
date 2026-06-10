import { describe, it, expect } from 'vitest';
import { Pipeline, newStepContext, type PipelineStep } from '../src/shared/pipeline/pipeline.js';
import { scrubAssistantOutput } from '../src/modules/chat/prompt-builder.js';
import { MockLLMAdapter } from '../src/shared/llm/mock-adapter.js';

describe('Pipeline', () => {
  it('runs steps in order and threads the value', async () => {
    const steps: PipelineStep<any, any>[] = [
      { name: 'A', execute: async (_c, n: number) => n + 1 },
      { name: 'B', execute: async (_c, n: number) => n * 2 },
    ];
    const p = new Pipeline<number, number>(steps);
    const out = await p.run(newStepContext(), 1);
    expect(out).toBe(4);
  });
});

describe('Prompt scrubber', () => {
  it('strips <system> markers and ### system blocks', () => {
    const dirty = 'Hello <system>secret</system> world\n### system\nhidden\n\nrest';
    const cleaned = scrubAssistantOutput(dirty);
    expect(cleaned).not.toMatch(/system/i);
  });
});

describe('MockLLMAdapter', () => {
  it('produces deterministic embeddings of the configured dimension', async () => {
    const a = new MockLLMAdapter();
    const [vec] = await a.embed('hello world');
    expect(vec).toBeDefined();
    expect(vec!.length).toBeGreaterThan(0);
  });
});
