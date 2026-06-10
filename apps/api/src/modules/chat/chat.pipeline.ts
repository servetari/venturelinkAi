import {
  Pipeline,
  type PipelineStep,
  type StepContext,
} from '../../shared/pipeline/pipeline.js';
import type { ILLMAdapter, LLMMessage } from '../../shared/llm/types.js';
import { llm } from '../../shared/llm/factory.js';
import { promptBuilder, scrubAssistantOutput, type KnownFactsPreamble } from './prompt-builder.js';
import {
  PrismaChatMessageRepository,
  PrismaChatSessionRepository,
  type IChatMessageRepository,
  type IChatSessionRepository,
} from './chat.repository.js';
import { RollingWindowStrategy, type ICompactionStrategy } from './compaction.js';
import { eventBus } from '../../shared/events/event-bus.js';
import { queueRegistry, QueueNames } from '../../shared/queue/queues.js';
import { prisma } from '../../shared/persistence/prisma.js';

const END_TOKEN = '<END_OF_INTERVIEW/>';

export interface ChatPipelineInput {
  sessionId: string;
  userTurn: string;
  emitChunk?: (delta: string) => void;
}

export interface ChatPipelineOutput {
  assistant: string;
  ended: boolean;
}

interface IntermediateState {
  sessionId: string;
  userTurn: string;
  emitChunk?: (delta: string) => void;
  history: { role: 'USER' | 'ASSISTANT' | 'SYSTEM'; content: string }[];
  knownFacts?: KnownFactsPreamble;
  prompt?: LLMMessage[];
  assistant?: string;
  ended?: boolean;
}

class LoadContextStep implements PipelineStep<ChatPipelineInput, IntermediateState> {
  readonly name = 'LoadContext';
  constructor(private readonly messages: IChatMessageRepository) {}
  async execute(_ctx: StepContext, input: ChatPipelineInput): Promise<IntermediateState> {
    const rows = await this.messages.listBySession(input.sessionId, 200);
    return {
      sessionId: input.sessionId,
      userTurn: input.userTurn,
      emitChunk: input.emitChunk,
      history: rows.map((r) => ({ role: r.role, content: r.content })),
    };
  }
}

class InjectKnownFactsStep implements PipelineStep<IntermediateState, IntermediateState> {
  readonly name = 'InjectKnownFacts';
  async execute(_ctx: StepContext, state: IntermediateState): Promise<IntermediateState> {
    const session = await prisma.chatSession.findUnique({
      where: { id: state.sessionId },
      include: { profile: { include: { knownFacts: true } } },
    });
    const accepted = (session?.profile.knownFacts?.accepted ?? {}) as Record<
      string,
      { value?: string } | null
    >;
    const fields = ['problem', 'solution', 'market', 'traction', 'ask'];
    const known: KnownFactsPreamble['known'] = [];
    const stillNeeded: string[] = [];
    for (const f of fields) {
      const fact = accepted[f];
      if (fact && typeof fact === 'object' && fact.value) known.push({ field: f, value: fact.value });
      else stillNeeded.push(f);
    }
    if (known.length === 0 && stillNeeded.length === fields.length) {
      return state; // no facts uploaded — skip preamble
    }
    return { ...state, knownFacts: { known, stillNeeded } };
  }
}

class BuildPromptStep implements PipelineStep<IntermediateState, IntermediateState> {
  readonly name = 'BuildPrompt';
  async execute(_ctx: StepContext, state: IntermediateState): Promise<IntermediateState> {
    const prompt = promptBuilder.buildChatPrompt({
      history: state.history,
      userTurn: state.userTurn,
      knownFacts: state.knownFacts,
    });
    return { ...state, prompt };
  }
}

class CompactContextStep implements PipelineStep<IntermediateState, IntermediateState> {
  readonly name = 'CompactContext';
  constructor(private readonly strategy: ICompactionStrategy = new RollingWindowStrategy(16)) {}
  async execute(_ctx: StepContext, state: IntermediateState): Promise<IntermediateState> {
    if (!state.prompt) return state;
    // Drop oldest user/assistant turns past the window, keep system messages.
    const system = state.prompt.filter((m) => m.role === 'system');
    const turns = state.prompt.filter((m) => m.role !== 'system');
    const { kept } = this.strategy.compact(turns.map((m) => ({ role: m.role, content: m.content })));
    return {
      ...state,
      prompt: [...system, ...kept.map((k) => ({ role: k.role as 'user' | 'assistant', content: k.content }))],
    };
  }
}

class InvokeLLMStep implements PipelineStep<IntermediateState, IntermediateState> {
  readonly name = 'InvokeLLM';
  constructor(private readonly adapter: ILLMAdapter = llm) {}
  async execute(_ctx: StepContext, state: IntermediateState): Promise<IntermediateState> {
    if (!state.prompt) throw new Error('no prompt to invoke');
    let assistant = '';
    if (state.emitChunk) {
      for await (const chunk of this.adapter.stream({ messages: state.prompt })) {
        if (chunk.delta) {
          assistant += chunk.delta;
          state.emitChunk(chunk.delta);
        }
        if (chunk.done) break;
      }
    } else {
      const res = await this.adapter.invoke({ messages: state.prompt });
      assistant = res.content;
    }
    // Detect end-of-interview on the raw output, then strip the token so
    // nothing user-facing (DB row, returned response, replayed history) ever
    // contains the literal `<END_OF_INTERVIEW/>` marker.
    const ended = assistant.includes(END_TOKEN);
    const stripped = ended ? assistant.split(END_TOKEN).join('') : assistant;
    return { ...state, assistant: scrubAssistantOutput(stripped), ended };
  }
}

class AppendTurnStep implements PipelineStep<IntermediateState, IntermediateState> {
  readonly name = 'AppendTurn';
  constructor(private readonly messages: IChatMessageRepository) {}
  async execute(_ctx: StepContext, state: IntermediateState): Promise<IntermediateState> {
    if (!state.assistant) return state;
    await this.messages.append(state.sessionId, 'USER', state.userTurn);
    await this.messages.append(state.sessionId, 'ASSISTANT', state.assistant);
    return state;
  }
}

class DetectEndStep implements PipelineStep<IntermediateState, ChatPipelineOutput> {
  readonly name = 'DetectEnd';
  constructor(private readonly sessions: IChatSessionRepository) {}
  async execute(_ctx: StepContext, state: IntermediateState): Promise<ChatPipelineOutput> {
    const assistant = state.assistant ?? '';
    if (state.ended) {
      await this.sessions.setStatus(state.sessionId, 'CONCLUDED');
      await eventBus.publish('session.concluded', { sessionId: state.sessionId });
      await queueRegistry
        .get(QueueNames.Extract)
        .add('extract-profile', { sessionId: state.sessionId });
      return { assistant, ended: true };
    }
    return { assistant, ended: false };
  }
}

export function buildChatPipeline(): Pipeline<ChatPipelineInput, ChatPipelineOutput> {
  const sessions = new PrismaChatSessionRepository();
  const messages = new PrismaChatMessageRepository();
  return new Pipeline<ChatPipelineInput, ChatPipelineOutput>([
    new LoadContextStep(messages),
    new InjectKnownFactsStep(),
    new BuildPromptStep(),
    new CompactContextStep(),
    new InvokeLLMStep(),
    new AppendTurnStep(messages),
    new DetectEndStep(sessions),
  ]);
}
