import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { postSSE } from './sse';
import { useAuthStore } from '@/store/auth';

// fetch mock — ReadableStream chunks
function makeStream(chunks: string[]): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const c of chunks) controller.enqueue(enc.encode(c));
      controller.close();
    },
  });
}

function mockFetchOk(body: ReadableStream) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    body,
    status: 200,
    text: async () => '',
  } as unknown as Response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => {
  // Auth store'a token koy ki Authorization header eklensin.
  useAuthStore.setState({
    accessToken: 'TEST',
    refreshToken: 'R',
    user: null,
    isHydrated: true,
  });
});

const afterEachClear = () => useAuthStore.setState({ accessToken: null, refreshToken: null, user: null });

afterEach(() => {
  vi.unstubAllGlobals();
  afterEachClear();
});

describe('postSSE', () => {
  it('parses delta events and calls onDelta for each chunk', async () => {
    mockFetchOk(
      makeStream([
        'event: delta\ndata: {"delta":"hello "}\n\n',
        'event: delta\ndata: {"delta":"world"}\n\n',
        'event: done\ndata: {"assistant":"hello world","ended":false}\n\n',
      ]),
    );
    const deltas: string[] = [];
    const done = vi.fn();
    const error = vi.fn();
    await postSSE<{ assistant: string; ended: boolean }>('/api/chat/message', { x: 1 }, {
      onDelta: (d) => deltas.push(d),
      onDone: done,
      onError: error,
    });
    expect(deltas).toEqual(['hello ', 'world']);
    expect(done).toHaveBeenCalledWith({ assistant: 'hello world', ended: false });
    expect(error).not.toHaveBeenCalled();
  });

  it('splits events across chunk boundaries', async () => {
    mockFetchOk(
      makeStream([
        'event: delta\ndata: {"delta":"part-',
        'one"}\n\nevent: done\ndata: {"assistant":"part-one","ended":true}\n\n',
      ]),
    );
    const deltas: string[] = [];
    const done = vi.fn();
    await postSSE('/api/chat/message', {}, {
      onDelta: (d) => deltas.push(d),
      onDone: done,
    });
    expect(deltas).toEqual(['part-one']);
    expect(done).toHaveBeenCalledWith({ assistant: 'part-one', ended: true });
  });

  it('calls onError when stream emits an error event', async () => {
    mockFetchOk(makeStream(['event: error\ndata: {"message":"boom"}\n\n']));
    const onError = vi.fn();
    await postSSE('/api/chat/message', {}, { onError });
    expect(onError).toHaveBeenCalled();
    expect((onError.mock.calls[0]?.[0] as Error).message).toBe('boom');
  });

  it('calls onError when fetch returns non-OK', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      body: null,
      text: async () => 'server fail',
    });
    vi.stubGlobal('fetch', fetchMock);
    const onError = vi.fn();
    await postSSE('/api/chat/message', {}, { onError });
    expect(onError).toHaveBeenCalled();
  });

  it('attaches Authorization header when access token present', async () => {
    const fetchMock = mockFetchOk(makeStream(['']));
    await postSSE('/api/chat/message', { x: 1 }, {});
    const [, init] = fetchMock.mock.calls[0]!;
    expect((init as RequestInit).headers).toMatchObject({
      Authorization: 'Bearer TEST',
    });
  });
});
