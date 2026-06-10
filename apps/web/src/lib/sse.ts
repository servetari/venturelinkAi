/**
 * Backend SSE POST için fetch + ReadableStream tabanlı yardımcı.
 * EventSource POST'u desteklemediği için bunu yazıyoruz (handoff §SSE chat akışı).
 *
 * Format:
 *   event: delta
 *   data: {"delta":"..."}
 *
 *   event: done
 *   data: {"assistant":"...","ended":false}
 *
 *   event: error
 *   data: {"message":"..."}
 */

import { useAuthStore } from '@/store/auth';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:3000';

export interface SSEHandlers<DoneT = unknown> {
  onDelta?: (delta: string) => void;
  onDone?: (payload: DoneT) => void;
  onError?: (err: Error) => void;
  /** AbortController.signal — caller iptal ederse stream durur */
  signal?: AbortSignal;
}

interface SSEEvent {
  event: string;
  data: string;
}

/**
 * Bir SSE chunk buffer'ından tam event'leri parse eder.
 * SSE spec'i: `\n\n` event'leri ayırır; her satır `event:` veya `data:` ile başlar.
 */
function parseEvents(buffer: string): { events: SSEEvent[]; rest: string } {
  const events: SSEEvent[] = [];
  let rest = buffer;
  while (true) {
    const sep = rest.indexOf('\n\n');
    if (sep === -1) break;
    const raw = rest.slice(0, sep);
    rest = rest.slice(sep + 2);
    const lines = raw.split('\n');
    let evt: SSEEvent = { event: 'message', data: '' };
    for (const line of lines) {
      if (line.startsWith('event:')) evt.event = line.slice(6).trim();
      else if (line.startsWith('data:')) {
        const part = line.slice(5).trim();
        evt.data = evt.data ? `${evt.data}\n${part}` : part;
      }
    }
    if (evt.data) events.push(evt);
  }
  return { events, rest };
}

export async function postSSE<DoneT>(
  path: string,
  body: unknown,
  handlers: SSEHandlers<DoneT>,
): Promise<void> {
  const token = useAuthStore.getState().accessToken;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const url = path.startsWith('http') ? path : `${BASE_URL}${path}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: handlers.signal,
    });
  } catch (err) {
    handlers.onError?.(err as Error);
    return;
  }
  if (!res.ok || !res.body) {
    let message = `HTTP ${res.status}`;
    try {
      const text = await res.text();
      message = text || message;
    } catch {
      /* swallow */
    }
    handlers.onError?.(new Error(message));
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const { events, rest } = parseEvents(buffer);
      buffer = rest;
      for (const e of events) {
        if (e.event === 'delta') {
          try {
            const parsed = JSON.parse(e.data) as { delta: string };
            handlers.onDelta?.(parsed.delta);
          } catch {
            /* ignore malformed */
          }
        } else if (e.event === 'done') {
          try {
            handlers.onDone?.(JSON.parse(e.data) as DoneT);
          } catch {
            /* ignore */
          }
        } else if (e.event === 'error') {
          try {
            const parsed = JSON.parse(e.data) as { message?: string };
            handlers.onError?.(new Error(parsed.message ?? 'stream error'));
          } catch {
            handlers.onError?.(new Error('stream error'));
          }
        }
      }
    }
  } catch (err) {
    if ((err as Error).name !== 'AbortError') {
      handlers.onError?.(err as Error);
    }
  }
}
