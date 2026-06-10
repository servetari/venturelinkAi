import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';
import ReactMarkdown from 'react-markdown';
import { ArrowDown, CheckCircle2, RefreshCw, Send } from 'lucide-react';

import { Badge, Button, Skeleton, Spinner, TypingDots, useToast } from '@/components/ui';
import { cn } from '@/lib/cn';
import { chatApi } from '@/api/chat';
import { onboardingApi } from '@/api/onboarding';
import { postSSE } from '@/lib/sse';
import { getApiErrorMessage } from '@/api/client';
import { useProfile } from '@/hooks/useProfile';
import type { ChatMessage, ChatPipelineOutput, ChatSessionSummary } from '@/types/api';

interface DisplayMessage extends ChatMessage {
  pending?: boolean;
}

export default function Chat() {
  const { sessionId: routeSessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const toast = useToast();
  const { profileId } = useProfile();

  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [input, setInput] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showJump, setShowJump] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [concluding, setConcluding] = useState(false);
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  // URL de sessionId yoksa profil icin acik olan session a sessizce redirect.
  useEffect(() => {
    if (routeSessionId || !profileId || resolving) return;
    setResolving(true);
    onboardingApi
      .startInterview(profileId)
      .then((sid) => navigate(`/founder/chat/${sid}`, { replace: true }))
      .catch((err) => {
        setLoadError(getApiErrorMessage(err));
        setResolving(false);
      });
  }, [routeSessionId, profileId, navigate, resolving]);

  const sessionId = routeSessionId;

  useEffect(() => {
    if (!sessionId) return;
    chatApi
      .getSession(sessionId)
      .then((list) => setMessages(list))
      .catch((err) => setLoadError(getApiErrorMessage(err)));
  }, [sessionId]);

  const loadSessions = useCallback(async () => {
    if (!profileId) return;
    try {
      setSessions(await chatApi.listSessions(profileId));
    } catch {
      // silently ignore — sidebar is best-effort
    }
  }, [profileId]);

  useEffect(() => {
    if (!profileId) return;
    setSessionsLoading(true);
    chatApi
      .listSessions(profileId)
      .then(setSessions)
      .catch(() => undefined)
      .finally(() => setSessionsLoading(false));
  }, [profileId]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  useEffect(() => {
    scrollToBottom('auto');
  }, [messages.length, scrollToBottom]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    setShowJump(!atBottom);
  };

  const autoResize = useCallback(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, []);

  const submit = async () => {
    if (!sessionId) return;
    const text = input.trim();
    if (!text || streaming) return;

    setInput('');
    autoResize();
    const userMsg: DisplayMessage = { role: 'USER', content: text, ts: new Date().toISOString() };
    const assistantMsg: DisplayMessage = {
      role: 'ASSISTANT',
      content: '',
      ts: new Date().toISOString(),
      pending: true,
    };
    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setStreaming(true);

    const ac = new AbortController();
    abortRef.current = ac;

    await postSSE<ChatPipelineOutput>(
      '/api/chat/message',
      { sessionId, message: text, stream: true },
      {
        signal: ac.signal,
        onDelta: (delta) => {
          setMessages((prev) => {
            const copy = [...prev];
            const last = copy[copy.length - 1];
            if (last && last.role === 'ASSISTANT' && last.pending) {
              copy[copy.length - 1] = { ...last, content: last.content + delta };
            }
            return copy;
          });
        },
        onDone: (result) => {
          setMessages((prev) => {
            const copy = [...prev];
            const last = copy[copy.length - 1];
            if (last && last.role === 'ASSISTANT' && last.pending) {
              copy[copy.length - 1] = { ...last, content: result.assistant, pending: false };
            }
            return copy;
          });
          if (result.ended) {
            toast.push({
              tone: 'success',
              title: t('founder.chat.ended.title'),
              description: t('founder.chat.ended.description'),
            });
            setTimeout(() => {
              if (profileId) navigate(`/founder/profile/${profileId}`);
            }, 1200);
          }
          // Refresh the sidebar — the just-finished turn may have produced
          // the first user message (and therefore the session's preview text).
          void loadSessions();
        },
        onError: (err) => {
          setMessages((prev) => {
            const copy = [...prev];
            const last = copy[copy.length - 1];
            if (last && last.role === 'ASSISTANT' && last.pending) {
              copy[copy.length - 1] = { ...last, pending: false };
            }
            return copy;
          });
          toast.push({
            tone: 'danger',
            title: t('founder.chat.errors.streamFailed'),
            description: err.message,
          });
        },
      },
    );
    setStreaming(false);
    abortRef.current = null;
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submit();
    }
  };

  const retry = async () => {
    if (!sessionId) return;
    setLoadError(null);
    try {
      const list = await chatApi.getSession(sessionId);
      setMessages(list);
    } catch (err) {
      setLoadError(getApiErrorMessage(err));
    }
  };

  // Manuel kacis kapisi. AI END token yazmadiysa kullanici tetiklesin.
  const onConclude = async () => {
    if (!sessionId || concluding) return;
    const ok = confirm(
      t(
        'founder.chat.confirmConclude',
        'Gorusmeyi bitirmek istedigine emin misin? Profil taslagi olusturulacak.',
      ),
    );
    if (!ok) return;
    setConcluding(true);
    try {
      await chatApi.conclude(sessionId);
      void loadSessions();
      toast.push({
        tone: 'success',
        title: t('founder.chat.ended.title'),
        description: t('founder.chat.ended.description'),
      });
      setTimeout(() => {
        if (profileId) navigate(`/founder/profile/${profileId}`);
      }, 800);
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
      setConcluding(false);
    }
  };

  return (
    <div className="h-[calc(100vh-8rem)] md:h-[calc(100vh-4rem)] flex gap-4">
      <SessionSidebar sessions={sessions} activeId={sessionId} loading={sessionsLoading} />
      {!sessionId ? (
        <div className="flex-1 grid place-items-center">
          <Spinner size={20} />
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-w-0">
      <header className="flex items-center justify-between pb-3 border-b border-ink-200">
        <div>
          <h1 className="text-lg font-semibold text-ink-900">
            {t('founder.chat.title')}
          </h1>
          <p className="text-xs text-ink-500">{t('founder.chat.preamble')}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="brand" size="md">
            {t('founder.chat.alreadyKnown')}
          </Badge>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void onConclude()}
            loading={concluding}
            disabled={streaming || concluding}
            leadingIcon={<CheckCircle2 className="h-4 w-4" />}
          >
            {t('founder.chat.conclude', 'Gorusmeyi bitir')}
          </Button>
        </div>
      </header>

      <div ref={scrollRef} onScroll={onScroll} className="flex-1 overflow-y-auto py-4 space-y-4 relative">
        {loadError && (
          <div className="rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700 flex items-center justify-between">
            <span>{loadError}</span>
            <Button size="sm" variant="ghost" leadingIcon={<RefreshCw className="h-4 w-4" />} onClick={retry}>
              {t('common.tryAgain')}
            </Button>
          </div>
        )}
        {messages.length === 0 && !loadError && (
          <div className="text-center text-sm text-ink-500 py-12">
            {t('founder.chat.emptyHint')}
          </div>
        )}
        {messages.map((m, idx) => (
          <Bubble key={idx} message={m} />
        ))}
      </div>

      {showJump && (
        <button
          type="button"
          onClick={() => scrollToBottom()}
          aria-label={t('founder.chat.jumpBottom')}
          className="absolute bottom-24 right-6 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white border border-ink-200 shadow-md text-ink-700"
        >
          <ArrowDown className="h-4 w-4" aria-hidden />
        </button>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="border-t border-ink-200 pt-3"
      >
        <div className="flex items-end gap-2">
          <textarea
            ref={taRef}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              autoResize();
            }}
            onKeyDown={onKeyDown}
            placeholder={t('founder.chat.composerPlaceholder')}
            rows={1}
            disabled={streaming}
            className="flex-1 resize-none rounded-md border border-ink-200 bg-white px-3 py-2.5 text-sm placeholder:text-ink-400 focus:border-brand-500"
          />
          <Button
            type="submit"
            size="md"
            loading={streaming}
            disabled={!input.trim() || streaming}
            leadingIcon={!streaming ? <Send className="h-4 w-4" /> : undefined}
          >
            {streaming ? t('founder.chat.sending') : t('founder.chat.send')}
          </Button>
        </div>
        <p className="mt-1.5 text-[11px] text-ink-400">{t('founder.chat.composerHint')}</p>
      </form>
        </div>
      )}
    </div>
  );
}

function SessionSidebar({
  sessions,
  activeId,
  loading,
}: {
  sessions: ChatSessionSummary[];
  activeId?: string;
  loading: boolean;
}) {
  const { t } = useTranslation();
  return (
    <aside className="hidden lg:flex w-[260px] shrink-0 flex-col border-r border-ink-200 pr-3 min-h-0">
      <div className="px-1 py-2">
        <h2 className="text-sm font-semibold text-ink-800">{t('founder.chat.sessions.title')}</h2>
      </div>
      <div className="flex-1 overflow-y-auto -mx-1 px-1">
        {loading && sessions.length === 0 ? (
          <div className="space-y-2 pt-2">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : sessions.length === 0 ? (
          <p className="px-2 py-4 text-xs text-ink-500">{t('founder.chat.sessions.empty')}</p>
        ) : (
          <ul className="space-y-1">
            {sessions.map((s) => (
              <li key={s.id}>
                <Link
                  to={`/founder/chat/${s.id}`}
                  className={cn(
                    'block rounded-md px-3 py-2 text-sm transition-colors',
                    s.id === activeId
                      ? 'bg-brand-50 text-brand-800'
                      : 'text-ink-700 hover:bg-ink-50',
                  )}
                >
                  <div className="mb-0.5 flex items-center justify-between gap-1.5 text-[11px] text-ink-500">
                    <span>{format(new Date(s.startedAt), 'd MMM HH:mm')}</span>
                    {s.status !== 'OPEN' && (
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium',
                          s.status === 'CONCLUDED'
                            ? 'bg-success-50 text-success-700'
                            : 'bg-ink-100 text-ink-600',
                        )}
                      >
                        {t(`founder.chat.sessions.status.${s.status}`)}
                      </span>
                    )}
                  </div>
                  <p className="line-clamp-2 text-ink-900">
                    {s.preview || t('founder.chat.sessions.untitled')}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}

function Bubble({ message }: { message: DisplayMessage }) {
  const { t } = useTranslation();
  const isUser = message.role === 'USER';
  const isSystem = message.role === 'SYSTEM';

  if (isSystem) {
    return (
      <div className="text-center text-xs text-ink-400">
        <span className="inline-block px-3 py-1 rounded-full bg-ink-50">{message.content}</span>
      </div>
    );
  }

  return (
    <div className={cn('flex animate-fade-in-up', isUser ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[80%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap break-words',
          isUser ? 'bg-brand-600 text-white' : 'bg-white border border-ink-200 text-ink-900',
        )}
      >
        {isUser ? (
          message.content
        ) : (
          <div className="prose prose-sm max-w-none prose-p:my-1 prose-li:my-0.5 prose-headings:my-2">
            <ReactMarkdown>{message.content || ' '}</ReactMarkdown>
            {message.pending && (
              <span className="mt-1 inline-flex items-center gap-2 text-xs text-ink-500">
                <TypingDots className="text-ink-400" />
                {t('founder.chat.thinking')}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
