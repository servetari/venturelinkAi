export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMRequest {
  model?: string;
  messages: LLMMessage[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  stopSequences?: string[];
}

export interface LLMResponse {
  content: string;
  finishReason?: 'stop' | 'length' | 'tool' | 'error';
  promptTokens?: number;
  completionTokens?: number;
  model?: string;
}

export interface LLMChunk {
  delta: string;
  done: boolean;
}

export interface ILLMAdapter {
  readonly name: string;
  invoke(req: LLMRequest): Promise<LLMResponse>;
  stream(req: LLMRequest): AsyncIterable<LLMChunk>;
  embed(input: string | string[]): Promise<number[][]>;
}
