import { personas } from '../../config/prompts.js';
import type { LLMMessage } from '../../shared/llm/types.js';

export interface KnownFactsPreamble {
  known: Array<{ field: string; value: string }>;
  stillNeeded: string[];
}

export interface IPromptBuilder {
  buildChatPrompt(opts: {
    history: { role: 'USER' | 'ASSISTANT' | 'SYSTEM'; content: string }[];
    userTurn: string;
    knownFacts?: KnownFactsPreamble;
  }): LLMMessage[];

  buildExtractionPrompt(transcript: string, knownFacts?: Record<string, string>): LLMMessage[];
  buildKnownFactsPrompt(docExcerpts: string): LLMMessage[];
  buildRagAnswerPrompt(excerpts: { docId: string; page: number | null; content: string }[], question: string): LLMMessage[];
}

export class PromptBuilder implements IPromptBuilder {
  buildChatPrompt(opts: {
    history: { role: 'USER' | 'ASSISTANT' | 'SYSTEM'; content: string }[];
    userTurn: string;
    knownFacts?: KnownFactsPreamble;
  }): LLMMessage[] {
    const messages: LLMMessage[] = [{ role: 'system', content: personas.evaluator }];
    if (opts.knownFacts && (opts.knownFacts.known.length || opts.knownFacts.stillNeeded.length)) {
      const knownLines = opts.knownFacts.known.map((k) => `- ${k.field}: ${k.value}`).join('\n');
      messages.push({
        role: 'system',
        content: `Known from uploaded documents (do NOT re-ask):\n${knownLines}\n\nStill needed: ${opts.knownFacts.stillNeeded.join(', ')}.\nAsk focused questions only on the missing items; briefly confirm the known ones.`,
      });
    }
    for (const h of opts.history) {
      messages.push({
        role: h.role === 'USER' ? 'user' : h.role === 'ASSISTANT' ? 'assistant' : 'system',
        content: h.content,
      });
    }
    messages.push({ role: 'user', content: opts.userTurn });
    return messages;
  }

  buildExtractionPrompt(
    transcript: string,
    knownFacts?: Record<string, string>,
  ): LLMMessage[] {
    const facts = knownFacts && Object.keys(knownFacts).length > 0
      ? Object.entries(knownFacts).map(([k, v]) => `- ${k}: ${v}`).join('\n')
      : null;
    const userBlock = facts
      ? `KNOWN_FACTS_FROM_DOCUMENTS (already verified by the founder — use as ground truth):\n${facts}\n\nTRANSCRIPT:\n${transcript}`
      : `TRANSCRIPT:\n${transcript}`;
    return [
      {
        role: 'system',
        content:
          personas.draftProfileExtractor +
          '\n[mode: structured-extraction]' +
          '\n\nLanguage policy: write every field value in the SAME LANGUAGE as the source. ' +
          'If transcript / known facts are in Turkish, respond in Turkish.' +
          '\n\nCoverage policy: KNOWN_FACTS_FROM_DOCUMENTS are verified ground truth — use them ' +
          'verbatim as the field value if the transcript does not enrich them. The transcript may ' +
          'extend a known fact with new detail; in that case combine both into a single sentence. ' +
          'Only set a field to null if neither the known facts nor the transcript mention it.',
      },
      { role: 'user', content: userBlock },
    ];
  }

  buildKnownFactsPrompt(docExcerpts: string): LLMMessage[] {
    const guide =
      personas.knownFactsExtractor +
      '\n[mode: structured-extraction]' +
      '\n\nLanguage policy: Write every "value" field in the SAME LANGUAGE as the source documents. ' +
      'If the documents are primarily Turkish (or contain Turkish), respond in Turkish. ' +
      'Do NOT translate to English unless the source is entirely English.' +
      '\n\nCoverage policy: Try to fill EVERY field (problem, solution, market, traction, ask) using ' +
      'whatever evidence is in the excerpts. Set a field to null ONLY if the documents contain no ' +
      'usable signal for it. Aim for 1-3 concise sentences per value.';
    return [
      { role: 'system', content: guide },
      { role: 'user', content: `DOCUMENT_EXCERPT\n\n${docExcerpts}` },
    ];
  }

  buildRagAnswerPrompt(
    excerpts: { docId: string; page: number | null; content: string }[],
    question: string,
  ): LLMMessage[] {
    const block = excerpts
      .map((e, i) => `[${i + 1}] doc=${e.docId} page=${e.page ?? '?'}\n${e.content}`)
      .join('\n\n');
    return [
      { role: 'system', content: personas.ragAnswerer },
      { role: 'user', content: `EXCERPTS:\n${block}\n\nQUESTION:\n${question}` },
    ];
  }
}

/** Scrub any system-marker-like content from outgoing assistant strings (C1). */
export function scrubAssistantOutput(s: string): string {
  return s
    .replace(/<\/?system[^>]*>/gi, '')
    .replace(/^\s*###\s*system[\s\S]*?(?=\n\n|$)/gim, '')
    .trim();
}

export const promptBuilder = new PromptBuilder();
