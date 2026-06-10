import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';
import {
  Archive,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Handshake,
  Inbox,
  Loader2,
  Lock,
  Send,
  ShieldCheck,
  UploadCloud,
  X,
  XCircle,
} from 'lucide-react';

import { Badge, Button, EmptyState, Modal, Spinner, TypingDots, useToast } from '@/components/ui';
import { dmApi } from '@/api/dm';
import { emitTyping, getSocket, joinThread, leaveThread } from '@/lib/ws';
import { getApiErrorMessage } from '@/api/client';
import { useAuthStore } from '@/store/auth';
import { cn } from '@/lib/cn';
import type {
  BadgeProps,
} from '@/components/ui';
import type { DmFounderDoc, DataRoomFile, DmMessage, DmThreadFull } from '@/types/api';

type Role = 'founder' | 'investor';

const STATUS_TONE: Record<DmThreadFull['status'], NonNullable<BadgeProps['tone']>> = {
  PENDING: 'warning',
  ACCEPTED: 'success',
  REJECTED: 'danger',
  CLOSED: 'neutral',
};

const STATUS_ICON: Record<DmThreadFull['status'], typeof Clock> = {
  PENDING: Clock,
  ACCEPTED: CheckCircle2,
  REJECTED: XCircle,
  CLOSED: Archive,
};

function fmtSize(raw: number | string): string {
  const n = typeof raw === 'string' ? Number(raw) : raw;
  if (!Number.isFinite(n)) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export default function ThreadView({ role }: { role: Role }) {
  const { threadId = '' } = useParams<{ threadId: string }>();
  const { t } = useTranslation();
  const toast = useToast();
  const userId = useAuthStore((s) => s.user?.id);
  const isInvestor = role === 'investor';
  const base = isInvestor ? '/investor/dm' : '/founder/dm';

  const [thread, setThread] = useState<DmThreadFull | null>(null);
  const [messages, setMessages] = useState<DmMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [ndaOpen, setNdaOpen] = useState(false);
  const [signing, setSigning] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [responding, setResponding] = useState<'accept' | 'reject' | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [confirmingDeal, setConfirmingDeal] = useState<'confirm' | 'decline' | null>(null);
  const [otherTyping, setOtherTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingEmitRef = useRef(0);

  const scrollBottom = useCallback(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight });
  }, []);

  const refreshThread = useCallback(async () => {
    try {
      setThread(await dmApi.getThread(threadId));
    } catch {
      /* keep prior state */
    }
  }, [threadId]);

  // Load thread + messages
  useEffect(() => {
    if (!threadId) return;
    let aborted = false;
    setLoading(true);
    (async () => {
      try {
        const [tFull, list] = await Promise.all([
          dmApi.getThread(threadId),
          dmApi.listMessages(threadId),
        ]);
        if (aborted) return;
        setThread(tFull);
        setMessages(list);
      } catch (err) {
        if (!aborted) toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
      } finally {
        if (!aborted) setLoading(false);
      }
    })();
    return () => {
      aborted = true;
    };
  }, [threadId, toast]);

  // Socket: join + listen for messages / status / file changes
  useEffect(() => {
    if (!threadId) return;
    const sock = getSocket();
    joinThread(threadId);
    const onMsg = (m: DmMessage) => {
      if (m.threadId !== threadId) return;
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
    };
    const onStatus = (p: { threadId: string }) => {
      if (p.threadId === threadId) void refreshThread();
    };
    const onFile = (p: { threadId: string }) => {
      if (p.threadId === threadId) void refreshThread();
    };
    // Server-side `thread:` room membership is per-connection. After any
    // reconnect we must re-join it, otherwise live messages stop arriving.
    const onConnect = () => {
      joinThread(threadId);
      void dmApi.listMessages(threadId).then(setMessages).catch(() => undefined);
      void refreshThread();
    };
    const onTyping = (p: { threadId: string; userId: string }) => {
      if (p.threadId !== threadId || p.userId === userId) return;
      setOtherTyping(true);
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => setOtherTyping(false), 3000);
    };
    sock.on('dm:message', onMsg);
    sock.on('dm:status', onStatus);
    sock.on('dm:file', onFile);
    sock.on('dm:typing', onTyping);
    sock.on('connect', onConnect);
    return () => {
      sock.off('dm:message', onMsg);
      sock.off('dm:status', onStatus);
      sock.off('dm:file', onFile);
      sock.off('dm:typing', onTyping);
      sock.off('connect', onConnect);
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      leaveThread(threadId);
    };
  }, [threadId, refreshThread, userId]);

  useEffect(() => {
    scrollBottom();
  }, [messages.length, otherTyping, scrollBottom]);

  const onSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;
    if (isInvestor && !thread?.ndaSigned) {
      setNdaOpen(true);
      return;
    }
    setSending(true);
    try {
      const m = await dmApi.sendMessage(threadId, text);
      setInput('');
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
    } finally {
      setSending(false);
    }
  };

  const onSignNda = async () => {
    setSigning(true);
    try {
      const updated = await dmApi.signNda(threadId);
      setThread(updated);
      setNdaOpen(false);
      toast.push({ tone: 'success', title: t('investor.dm.nda.signed') });
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
    } finally {
      setSigning(false);
    }
  };

  const onRespond = async (accept: boolean) => {
    setResponding(accept ? 'accept' : 'reject');
    try {
      const updated = await dmApi.respond(threadId, accept);
      setThread(updated);
      toast.push({
        tone: accept ? 'success' : 'info',
        title: accept ? t('investor.dm.request.acceptedToast') : t('investor.dm.request.rejectedToast'),
      });
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
    } finally {
      setResponding(null);
    }
  };

  const onFile = async (file: File) => {
    if (thread?.status !== 'ACCEPTED') {
      toast.push({ tone: 'warning', title: t('investor.dm.dataroom.lockedGate') });
      return;
    }
    setUploadingFile(true);
    try {
      await dmApi.uploadFile(threadId, file);
      await refreshThread();
      toast.push({ tone: 'success', title: t('investor.dm.dataroom.uploaded', { name: file.name }) });
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
    } finally {
      setUploadingFile(false);
    }
  };

  const onDownloadFile = async (file: DataRoomFile) => {
    setDownloadingId(file.id);
    try {
      await dmApi.downloadFile(threadId, file.id, file.name);
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
    } finally {
      setDownloadingId(null);
    }
  };

  const onDownloadDoc = async (doc: DmFounderDoc) => {
    setDownloadingId(doc.id);
    try {
      await dmApi.downloadDoc(threadId, doc.id, doc.name);
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
    } finally {
      setDownloadingId(null);
    }
  };

  const onCloseThread = async () => {
    if (!window.confirm(t('investor.dm.close.confirm'))) return;
    setClosing(true);
    try {
      setThread(await dmApi.close(threadId));
      toast.push({ tone: 'info', title: t('investor.dm.close.done') });
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
    } finally {
      setClosing(false);
    }
  };

  const onConfirmDeal = async (confirm: boolean) => {
    setConfirmingDeal(confirm ? 'confirm' : 'decline');
    try {
      const updated = await dmApi.confirmDeal(threadId, confirm);
      setThread(updated);
      if (!confirm) {
        toast.push({ tone: 'info', title: t('investor.dm.deal.declinedToast') });
      } else if (updated.founderConfirmed && updated.investorConfirmed) {
        toast.push({ tone: 'success', title: t('investor.dm.deal.confirmedToast') });
      } else {
        toast.push({ tone: 'info', title: t('investor.dm.deal.waitingBody') });
      }
    } catch (err) {
      toast.push({ tone: 'danger', title: getApiErrorMessage(err) });
    } finally {
      setConfirmingDeal(null);
    }
  };

  if (loading) {
    return (
      <div className="grid place-items-center py-24">
        <Spinner size={20} />
      </div>
    );
  }
  if (!thread) {
    return (
      <EmptyState
        icon={<Lock className="h-5 w-5" />}
        title={t('investor.dm.notFound.title')}
        description={t('investor.dm.notFound.description')}
      />
    );
  }

  const status = thread.status;
  const StatusIcon = STATUS_ICON[status];
  const title = isInvestor
    ? thread.profile.problem ?? t('investor.dm.list.untitled')
    : thread.investor.companyName ?? t('investor.dm.list.untitled');

  const isAccepted = status === 'ACCEPTED';
  const isRejected = status === 'REJECTED';
  const isPending = status === 'PENDING';
  const isClosed = status === 'CLOSED';
  const isTerminal = isRejected || isClosed;
  // Founder may reply only after accepting; investor may write once the NDA is signed.
  const founderCanCompose = !isInvestor && isAccepted;
  const investorCanCompose = isInvestor && !isTerminal && !!thread.ndaSigned;
  const showComposer = founderCanCompose || investorCanCompose;
  const showNdaGate = isInvestor && !thread.ndaSigned && !isTerminal;
  const showFounderRequest = !isInvestor && isPending;
  const myConfirmed = isInvestor ? thread.investorConfirmed : thread.founderConfirmed;
  const theirConfirmed = isInvestor ? thread.founderConfirmed : thread.investorConfirmed;
  const bothConfirmed = thread.founderConfirmed && thread.investorConfirmed;

  return (
    <div className="h-[calc(100vh-8rem)] md:h-[calc(100vh-4rem)] flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 pb-3 border-b border-ink-200">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            to={base}
            className="p-2 -ml-2 text-ink-500 hover:text-ink-900"
            aria-label={t('common.back')}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
          </Link>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-ink-900 truncate">{title}</h1>
            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
              {thread.profile.sector && (
                <Badge tone="brand" size="sm">{thread.profile.sector}</Badge>
              )}
              {thread.profile.stage && (
                <Badge tone="neutral" size="sm">{thread.profile.stage}</Badge>
              )}
              <Badge tone={STATUS_TONE[status]} size="sm">
                <StatusIcon className="h-3 w-3" aria-hidden />
                {t(`investor.dm.statusLabel.${status}`)}
              </Badge>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isInvestor && !thread.ndaSigned && !isTerminal && (
            <Button
              size="sm"
              onClick={() => setNdaOpen(true)}
              leadingIcon={<ShieldCheck className="h-4 w-4" />}
            >
              {t('investor.dm.nda.openModal')}
            </Button>
          )}
          {isAccepted && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void onCloseThread()}
              loading={closing}
              leadingIcon={<XCircle className="h-4 w-4" />}
            >
              {t('investor.dm.close.action')}
            </Button>
          )}
        </div>
      </header>

      <div className="flex-1 grid lg:grid-cols-[1fr_300px] min-h-0">
        {/* Chat */}
        <div className="flex flex-col min-h-0">
          <div ref={scrollRef} className="flex-1 overflow-y-auto py-4 space-y-2">
            {messages.length === 0 && !otherTyping ? (
              <p className="text-center text-sm text-ink-500 py-8">{t('investor.dm.emptyHint')}</p>
            ) : (
              <>
                {messages.map((m) => (
                  <MsgBubble key={m.id} message={m} self={m.senderId === userId} />
                ))}
                {otherTyping && (
                  <div className="flex animate-fade-in-up justify-start">
                    <div className="rounded-2xl border border-ink-200 bg-white px-3 py-2 text-ink-500">
                      <TypingDots className="text-ink-400" />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* State banners */}
          {showFounderRequest && (
            <div className="border-t border-ink-200 pt-3">
              <div className="rounded-lg border border-warning-200 bg-warning-50 p-3">
                <div className="flex items-start gap-2">
                  <Inbox className="h-4 w-4 text-warning-700 mt-0.5 shrink-0" aria-hidden />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-warning-700">
                      {t('investor.dm.request.bannerTitle')}
                    </p>
                    <p className="mt-0.5 text-xs text-warning-700/80">
                      {t('investor.dm.request.bannerBody')}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => void onRespond(true)}
                    loading={responding === 'accept'}
                    disabled={responding !== null}
                    leadingIcon={<Check className="h-4 w-4" />}
                  >
                    {t('investor.dm.request.accept')}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void onRespond(false)}
                    loading={responding === 'reject'}
                    disabled={responding !== null}
                    leadingIcon={<X className="h-4 w-4" />}
                  >
                    {t('investor.dm.request.reject')}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {isInvestor && isPending && messages.length > 0 && (
            <div className="border-t border-ink-200 pt-3">
              <div className="rounded-md border border-ink-200 bg-ink-50 p-2.5 flex items-center gap-2 text-xs text-ink-600">
                <Clock className="h-4 w-4 shrink-0" aria-hidden />
                {t('investor.dm.request.waitingBody')}
              </div>
            </div>
          )}

          {isRejected && (
            <div className="border-t border-ink-200 pt-3">
              <div className="rounded-md border border-danger-200 bg-danger-50 p-2.5 flex items-center gap-2 text-xs text-danger-700">
                <XCircle className="h-4 w-4 shrink-0" aria-hidden />
                {isInvestor
                  ? t('investor.dm.request.rejectedInvestor')
                  : t('investor.dm.request.rejectedFounder')}
              </div>
            </div>
          )}

          {isClosed && (
            <div className="border-t border-ink-200 pt-3">
              <div className="rounded-md border border-ink-200 bg-ink-50 p-2.5 flex items-center gap-2 text-xs text-ink-600">
                <Archive className="h-4 w-4 shrink-0" aria-hidden />
                {t('investor.dm.close.banner')}
              </div>
            </div>
          )}

          {/* Mutual deal confirmation */}
          {isAccepted && (
            <DealBar
              both={bothConfirmed}
              mine={myConfirmed}
              theirs={theirConfirmed}
              busy={confirmingDeal}
              onConfirm={() => void onConfirmDeal(true)}
              onDecline={() => void onConfirmDeal(false)}
            />
          )}

          {/* NDA gate (investor, unsigned) */}
          {showNdaGate && (
            <div className="border-t border-ink-200 pt-3">
              <div className="rounded-md border border-warning-200 bg-warning-50 p-3 flex items-center justify-between gap-3">
                <span className="text-xs text-warning-700">
                  {t('investor.dm.nda.requiredToMessage')}
                </span>
                <Button
                  size="sm"
                  onClick={() => setNdaOpen(true)}
                  leadingIcon={<ShieldCheck className="h-4 w-4" />}
                >
                  {t('investor.dm.nda.openModal')}
                </Button>
              </div>
            </div>
          )}

          {/* Composer */}
          {showComposer && (
            <form onSubmit={onSend} className="border-t border-ink-200 pt-3">
              <div className="flex items-end gap-2">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    const now = Date.now();
                    if (now - lastTypingEmitRef.current > 1500) {
                      lastTypingEmitRef.current = now;
                      emitTyping(threadId);
                    }
                  }}
                  placeholder={t('investor.dm.composerPlaceholder')}
                  disabled={sending}
                  className="flex-1 h-11 rounded-md border border-ink-200 bg-white px-3 text-sm placeholder:text-ink-400 focus:border-brand-500"
                />
                <Button
                  type="submit"
                  loading={sending}
                  disabled={!input.trim()}
                  leadingIcon={!sending ? <Send className="h-4 w-4" /> : undefined}
                >
                  {sending ? t('founder.chat.sending') : t('founder.chat.send')}
                </Button>
              </div>
            </form>
          )}
        </div>

        {/* Data room */}
        <aside className="hidden lg:flex flex-col border-l border-ink-200 pl-4 ml-4 min-h-0">
          <div className="flex items-center justify-between mb-3 pt-1">
            <h2 className="text-sm font-semibold text-ink-800">{t('investor.dm.dataroom.title')}</h2>
            {isAccepted && (
              <Button
                size="sm"
                variant="ghost"
                leadingIcon={
                  uploadingFile ? (
                    <Loader2 className="h-4 w-4 animate-spin-slow" />
                  ) : (
                    <UploadCloud className="h-4 w-4" />
                  )
                }
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingFile}
              >
                {t('investor.dm.dataroom.upload')}
              </Button>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onFile(f);
              e.target.value = '';
            }}
          />

          {!isAccepted ? (
            <div className="rounded-md border border-warning-200 bg-warning-50 p-3 text-xs text-warning-700">
              <Lock className="h-4 w-4 mb-1.5" aria-hidden />
              {t(isClosed ? 'investor.dm.dataroom.closedGate' : 'investor.dm.dataroom.lockedGate')}
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-4">
              {/* Founder onboarding documents */}
              <section>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400 mb-1.5">
                  {t('investor.dm.dataroom.founderDocs')}
                </p>
                {thread.founderDocs.length === 0 ? (
                  <p className="text-xs text-ink-500">{t('investor.dm.dataroom.empty')}</p>
                ) : (
                  <ul className="space-y-1.5">
                    {thread.founderDocs.map((d) => (
                      <FileRow
                        key={d.id}
                        name={d.name}
                        size={fmtSize(d.sizeBytes)}
                        downloading={downloadingId === d.id}
                        downloadLabel={t('investor.dm.dataroom.download')}
                        onDownload={() => void onDownloadDoc(d)}
                      />
                    ))}
                  </ul>
                )}
              </section>

              {/* Files shared inside this thread */}
              <section>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400 mb-1.5">
                  {t('investor.dm.dataroom.sharedFiles')}
                </p>
                {thread.files.length === 0 ? (
                  <p className="text-xs text-ink-500">{t('investor.dm.dataroom.empty')}</p>
                ) : (
                  <ul className="space-y-1.5">
                    {thread.files.map((f) => (
                      <FileRow
                        key={f.id}
                        name={f.name}
                        size={fmtSize(f.sizeBytes)}
                        downloading={downloadingId === f.id}
                        downloadLabel={t('investor.dm.dataroom.download')}
                        onDownload={() => void onDownloadFile(f)}
                      />
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}
        </aside>
      </div>

      {/* NDA Modal */}
      {ndaOpen && (
        <Modal
          open
          onClose={() => setNdaOpen(false)}
          title={t('investor.dm.nda.modal.title')}
          description={t('investor.dm.nda.modal.description')}
          size="md"
          footer={
            <>
              <Button variant="secondary" onClick={() => setNdaOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                onClick={onSignNda}
                loading={signing}
                leadingIcon={!signing ? <ShieldCheck className="h-4 w-4" /> : undefined}
              >
                {t('investor.dm.nda.modal.signAndContinue')}
              </Button>
            </>
          }
        >
          <div className="space-y-3 text-sm text-ink-700">
            <p>{t('investor.dm.nda.modal.body1')}</p>
            <p>{t('investor.dm.nda.modal.body2')}</p>
            <ul className="list-disc pl-5 space-y-1 text-ink-600 text-xs">
              <li>{t('investor.dm.nda.modal.point1')}</li>
              <li>{t('investor.dm.nda.modal.point2')}</li>
              <li>{t('investor.dm.nda.modal.point3')}</li>
            </ul>
            <p className="text-xs text-ink-500">{t('investor.dm.nda.modal.disclaimer')}</p>
          </div>
        </Modal>
      )}
    </div>
  );
}

function MsgBubble({ message, self }: { message: DmMessage; self: boolean }) {
  return (
    <div className={cn('flex animate-fade-in-up', self ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[80%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap break-words',
          self ? 'bg-brand-600 text-white' : 'bg-white border border-ink-200 text-ink-900',
        )}
      >
        <div>{message.body}</div>
        <div className={cn('mt-0.5 text-[10px]', self ? 'text-brand-100' : 'text-ink-400')}>
          {format(new Date(message.sentAt), 'HH:mm')}
        </div>
      </div>
    </div>
  );
}

function FileRow({
  name,
  size,
  downloading,
  downloadLabel,
  onDownload,
}: {
  name: string;
  size: string;
  downloading: boolean;
  downloadLabel: string;
  onDownload: () => void;
}) {
  return (
    <li className="flex items-center gap-2 p-2 rounded-md hover:bg-ink-50">
      <FileText className="h-4 w-4 text-ink-400 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm text-ink-900 truncate" title={name}>{name}</p>
        <p className="text-[11px] text-ink-500">{size}</p>
      </div>
      <button
        type="button"
        onClick={onDownload}
        disabled={downloading}
        aria-label={downloadLabel}
        title={downloadLabel}
        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-900 disabled:opacity-50"
      >
        {downloading ? (
          <Loader2 className="h-4 w-4 animate-spin-slow" aria-hidden />
        ) : (
          <Download className="h-4 w-4" aria-hidden />
        )}
      </button>
    </li>
  );
}

function DealBar({
  both,
  mine,
  theirs,
  busy,
  onConfirm,
  onDecline,
}: {
  both: boolean;
  mine: boolean;
  theirs: boolean;
  busy: 'confirm' | 'decline' | null;
  onConfirm: () => void;
  onDecline: () => void;
}) {
  const { t } = useTranslation();

  // Both sides agreed — the listing is unpublished, conversation continues.
  if (both) {
    return (
      <div className="border-t border-ink-200 pt-3">
        <div className="rounded-md border border-success-200 bg-success-50 p-2.5 flex items-center gap-2 text-xs text-success-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
          {t('investor.dm.deal.confirmedBanner')}
        </div>
      </div>
    );
  }

  // The other side confirmed — show an accept/decline prompt.
  if (theirs && !mine) {
    return (
      <div className="border-t border-ink-200 pt-3">
        <div className="rounded-lg border border-warning-200 bg-warning-50 p-3">
          <div className="flex items-start gap-2">
            <Handshake className="h-4 w-4 text-warning-700 mt-0.5 shrink-0" aria-hidden />
            <div className="min-w-0">
              <p className="text-sm font-medium text-warning-700">
                {t('investor.dm.deal.incomingTitle')}
              </p>
              <p className="mt-0.5 text-xs text-warning-700/80">
                {t('investor.dm.deal.incomingBody')}
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <Button
              size="sm"
              onClick={onConfirm}
              loading={busy === 'confirm'}
              disabled={busy !== null}
              leadingIcon={<Check className="h-4 w-4" />}
            >
              {t('investor.dm.deal.confirm')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={onDecline}
              loading={busy === 'decline'}
              disabled={busy !== null}
              leadingIcon={<X className="h-4 w-4" />}
            >
              {t('investor.dm.deal.decline')}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // I confirmed — waiting for the other side.
  if (mine && !theirs) {
    return (
      <div className="border-t border-ink-200 pt-3">
        <div className="rounded-md border border-ink-200 bg-ink-50 p-2.5 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-xs text-ink-600">
            <Clock className="h-4 w-4 shrink-0" aria-hidden />
            {t('investor.dm.deal.waitingBody')}
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={onDecline}
            loading={busy === 'decline'}
            disabled={busy !== null}
          >
            {t('investor.dm.deal.retract')}
          </Button>
        </div>
      </div>
    );
  }

  // Neither side has confirmed yet.
  return (
    <div className="border-t border-ink-200 pt-3">
      <div className="rounded-md border border-ink-200 bg-white p-2.5 flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-xs text-ink-600">
          <Handshake className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
          {t('investor.dm.deal.idleHint')}
        </span>
        <Button
          size="sm"
          variant="secondary"
          onClick={onConfirm}
          loading={busy === 'confirm'}
          disabled={busy !== null}
          leadingIcon={<Handshake className="h-4 w-4" />}
        >
          {t('investor.dm.deal.confirmAction')}
        </Button>
      </div>
    </div>
  );
}
