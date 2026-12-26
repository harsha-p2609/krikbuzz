import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowDown,
  CornerUpLeft,
  Flame,
  Loader2,
  MessageSquare,
  Radio,
  Reply,
  Send,
  ShieldAlert,
  ShieldCheck,
  SmilePlus,
  Users,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import type {
  BallEvent,
  ChatMessage,
  ChatReplyRef,
  ConnectionState,
  InningsSummary,
  ReactionEmoji,
  User,
} from '../types/cricket';
import { ApiError } from '../lib/api';
import {
  CHAT_REACTIONS,
  buildChatTimeline,
  computeCrowdPulse,
  getInitials,
  type BallTimelineEvent,
} from '../lib/fanChat';

interface FanChatPanelProps {
  messages: ChatMessage[];
  balls?: BallEvent[];
  summaries?: InningsSummary[];
  user: User | null;
  connectionState?: ConnectionState;
  connectedFans?: number | null;
  historyLoading?: boolean;
  historyError?: string | null;
  onRetryHistory?: () => void;
  onSend: (text: string, replyTo?: ChatReplyRef | null) => Promise<unknown>;
  onReact?: (messageId: string, emoji: ReactionEmoji) => Promise<unknown>;
}

const FRIENDLY_MODERATION_MSG =
  "Let's keep the conversation respectful. Try rephrasing your message.";
const FRIENDLY_RATE_LIMIT_MSG =
  "You're chatting too fast! Please wait a moment before sending another message.";

function EventCard({
  event,
  onReply,
}: {
  event: BallTimelineEvent;
  onReply: (ref: ChatReplyRef) => void;
}) {
  const isSix = event.eventKind === 'six';
  const isFour = event.eventKind === 'four';
  const isWicket = event.eventKind === 'wicket';
  const isInnings = event.eventKind === 'innings_break';
  const isCompact =
    event.eventKind === 'dot' || event.eventKind === 'wide' || event.eventKind === 'noball';

  if (isCompact) {
    return (
      <div className="animate-feed-in group flex items-center justify-between gap-2 rounded-md border border-[#242424] bg-[#161616] px-2.5 py-1.5 text-[11px]">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`shrink-0 font-bold uppercase tracking-[0.06em] ${
              event.eventKind === 'dot' ? 'text-[#8D8D8D]' : 'text-[#FF7438]'
            }`}
          >
            {event.title}
          </span>
          {event.overLabel && (
            <span className="shrink-0 text-[#6F6F6F] tabular-nums">{event.overLabel}</span>
          )}
          <span className="truncate text-[#A3A3A3]">{event.subtitle}</span>
        </div>
        {event.replyRef && (
          <button
            type="button"
            onClick={() => onReply(event.replyRef!)}
            aria-label={`Reply to ${event.title}`}
            className="shrink-0 rounded p-1 text-[#737373] opacity-70 transition-colors hover:bg-[#232323] hover:text-[#FF7438] hover:opacity-100 cursor-pointer"
          >
            <Reply className="h-3 w-3" aria-hidden="true" />
          </button>
        )}
      </div>
    );
  }

  const cardClass = isWicket
    ? 'border-[#5B2323] bg-[#221212] border-l-[3px] border-l-[#EF4444]'
    : isSix
      ? 'border-[#643520] bg-[#221712] border-l-[3px] border-l-[#FF7438]'
      : isFour
        ? 'border-[#472A1C] bg-[#1D1613] border-l-[3px] border-l-[#FF7438]'
        : 'border-[#333333] bg-[#1B1B1B] border-l-[3px] border-l-[#F5F5F2]';

  const Icon = isWicket ? Zap : isSix ? Flame : Radio;

  return (
    <div
      className={`animate-feed-in rounded-lg border px-3 py-2.5 ${cardClass}`}
      role="status"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <div
            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
              isWicket
                ? 'bg-[#EF4444]/20 text-[#EF4444]'
                : isSix || isFour
                  ? 'bg-[#FF7438]/20 text-[#FF7438]'
                  : 'bg-white/10 text-[#F5F5F2]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-xs font-extrabold uppercase tracking-[0.08em] ${
                  isWicket
                    ? 'text-[#EF4444]'
                    : isSix || isFour
                      ? 'text-[#FF7438]'
                      : 'text-[#F5F5F2]'
                }`}
              >
                {event.title}
              </span>
              {event.overLabel && (
                <span className="rounded bg-black/35 px-1.5 py-0.5 text-[10px] font-semibold text-[#C8C8C8] tabular-nums">
                  Ov {event.overLabel}
                </span>
              )}
              {isInnings && (
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#F5F5F2]">
                  Summary
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs font-medium text-[#F5F5F2]">{event.subtitle}</p>
            <p className="mt-0.5 text-[11px] text-[#9A9A9A]">{event.detail}</p>
          </div>
        </div>

        {event.replyRef && (
          <button
            type="button"
            onClick={() => onReply(event.replyRef!)}
            aria-label={`Reply to ${event.title}`}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/10 bg-black/25 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.04em] text-[#C8C8C8] transition-colors hover:border-[#FF7438] hover:text-[#FF7438] cursor-pointer"
          >
            <Reply className="h-3 w-3" aria-hidden="true" />
            <span>Reply</span>
          </button>
        )}
      </div>
    </div>
  );
}

export function FanChatPanel({
  messages,
  balls = [],
  summaries = [],
  user,
  connectionState = 'live',
  connectedFans = null,
  historyLoading = false,
  historyError = null,
  onRetryHistory,
  onSend,
  onReact,
}: FanChatPanelProps) {
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatReplyRef | null>(null);
  const [sending, setSending] = useState(false);
  const [openPickerForId, setOpenPickerForId] = useState<string | null>(null);
  const [error, setError] = useState<{
    message: string;
    tone: 'moderation' | 'rate_limit' | 'error';
  } | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [hasNewBelow, setHasNewBelow] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const prevCountRef = useRef(0);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  // Refresh Crowd Pulse window every 15s using real timestamps only.
  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setTimeout(() => setCooldownSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldownSeconds]);

  const timeline = useMemo(
    () => buildChatTimeline(messages, balls, summaries),
    [messages, balls, summaries],
  );

  const pulse = useMemo(
    () => computeCrowdPulse(messages, nowTick),
    [messages, nowTick],
  );

  const scrollToBottom = (smooth = true) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
    isNearBottomRef.current = true;
    setHasNewBelow(false);
  };

  function handleScroll() {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distance < 80;
    isNearBottomRef.current = near;
    if (near) {
      setHasNewBelow(false);
    }
  }

  useEffect(() => {
    const prevCount = prevCountRef.current;
    prevCountRef.current = timeline.length;
    if (timeline.length <= prevCount) return;

    if (prevCount === 0) {
      bottomRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
      return;
    }

    if (isNearBottomRef.current) {
      scrollToBottom(false);
    } else {
      setHasNewBelow(true);
    }
  }, [timeline.length]);

  const handleSelectReply = (ref: ChatReplyRef) => {
    setReplyTo(ref);
    setOpenPickerForId(null);
    inputRef.current?.focus();
  };

  async function submitMessage() {
    const trimmed = text.trim();
    if (!trimmed || sending || cooldownSeconds > 0 || !user) return;

    setSending(true);
    setError(null);
    try {
      await onSend(trimmed, replyTo);
      setText('');
      setReplyTo(null);
      setNowTick(Date.now());
      window.requestAnimationFrame(() => scrollToBottom(true));
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          setCooldownSeconds(err.retryAfterSeconds || 5);
          setError({ message: FRIENDLY_RATE_LIMIT_MSG, tone: 'rate_limit' });
        } else if (err.status === 422) {
          setError({ message: FRIENDLY_MODERATION_MSG, tone: 'moderation' });
        } else {
          setError({
            message: 'Unable to deliver your message right now. Please try again.',
            tone: 'error',
          });
        }
      } else {
        setError({
          message: 'Unable to deliver your message right now. Please try again.',
          tone: 'error',
        });
      }
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitMessage();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitMessage();
    }
  }

  async function handleReactionClick(messageId: string, emoji: ReactionEmoji) {
    if (!user || !onReact) return;
    setOpenPickerForId(null);
    setError(null);
    try {
      await onReact(messageId, emoji);
      setNowTick(Date.now());
    } catch {
      setError({
        message: 'Could not update reaction right now. Please try again.',
        tone: 'error',
      });
    }
  }

  const isDisconnected = connectionState === 'offline' || connectionState === 'reconnecting';
  const showPulse = messages.length > 0;
  const charCount = text.length;

  return (
    <section
      aria-label="Fan chat"
      className="flex flex-col overflow-hidden rounded-xl border border-[#2B2B2B] bg-[#111111] text-[#F5F5F2]"
    >
      {/* Premium Live Chat Header */}
      <div className="border-b border-[#272727] bg-[#1B1B1B] px-3.5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#FF7438]/15 text-[#FF7438]">
              <Flame className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-extrabold uppercase tracking-[0.09em] text-white">
                  Fan Chat
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#5C311D] bg-[#281A14] px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-[#FF7438]">
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#FF7438] animate-live-dot"
                    aria-hidden="true"
                  />
                  Live
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] text-[#9A9A9A]">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3 w-3 text-[#FF7438]" aria-hidden="true" />
                  AI Moderated
                </span>
                <span aria-hidden="true">·</span>
                <span>5 msgs / 10s</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {connectedFans !== null && connectedFans > 0 && (
              <span
                className="inline-flex items-center gap-1 rounded-md border border-[#2C2C2C] bg-[#111111] px-2 py-1 text-[10px] font-semibold text-[#E5E5E5] tabular-nums"
                title="Connected WebSocket viewers for this match"
              >
                <Users className="h-3 w-3 text-[#FF7438]" aria-hidden="true" />
                {connectedFans}
              </span>
            )}
            {showPulse && (
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-bold uppercase tracking-[0.06em] ${
                  pulse.level === 'ELECTRIC'
                    ? 'border-[#FF7438] bg-[#2A1912] text-[#FF7438]'
                    : pulse.level === 'BUILDING'
                      ? 'border-[#5C311D] bg-[#221814] text-[#FF9B6E]'
                      : 'border-[#2C2C2C] bg-[#111111] text-[#9A9A9A]'
                }`}
                title={`Crowd Pulse: ${pulse.recentMessages} msg(s), ${pulse.recentReactions} reaction(s) in last ${pulse.windowSeconds}s`}
              >
                <Activity
                  className={`h-3 w-3 ${pulse.level === 'ELECTRIC' ? 'animate-live-dot' : ''}`}
                  aria-hidden="true"
                />
                {pulse.level}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Disconnected / Reconnecting Notice */}
      {isDisconnected && (
        <div
          className="flex items-center gap-2 border-b border-[#5C311D] bg-[#221712] px-3.5 py-2 text-[11px] text-[#F5F5F2]"
          role="status"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#FF7438]" aria-hidden="true" />
          <span>
            {connectionState === 'offline'
              ? 'Offline. Messages will resume when your connection returns.'
              : 'Reconnecting to live stadium chat...'}
          </span>
        </div>
      )}

      {/* Timeline Container with Smart Scrolling */}
      <div className="relative">
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="max-h-[420px] min-h-[260px] space-y-2.5 overflow-y-auto bg-[#111111] px-3.5 py-3"
          role="log"
          aria-live="polite"
        >
          {historyLoading ? (
            <div className="space-y-3 py-2" aria-label="Loading chat messages">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-start gap-2.5">
                  <div className="h-7 w-7 shrink-0 animate-pulse rounded-full bg-[#232323]" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 w-24 animate-pulse rounded bg-[#232323]" />
                    <div className="h-8 w-4/5 animate-pulse rounded-lg bg-[#1B1B1B]" />
                  </div>
                </div>
              ))}
            </div>
          ) : historyError ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-[#3C2222] bg-[#1C1212] px-4 py-8 text-center">
              <AlertCircle className="h-5 w-5 text-[#EF4444]" aria-hidden="true" />
              <p className="mt-2 text-xs text-[#F5F5F2]">{historyError}</p>
              {onRetryHistory && (
                <button
                  type="button"
                  onClick={onRetryHistory}
                  className="mt-3 rounded-md border border-[#3C3C3C] bg-[#1B1B1B] px-3 py-1 text-xs font-semibold text-[#F5F5F2] hover:border-[#FF7438] hover:text-[#FF7438] cursor-pointer"
                >
                  Retry
                </button>
              )}
            </div>
          ) : timeline.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#2C2C2C] bg-[#161616] px-5 py-12 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1B1B1B] text-[#FF7438]">
                <MessageSquare className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-medium text-[#F5F5F2]">
                No conversations yet. Be the first to talk cricket!
              </p>
              <p className="mt-1 text-xs text-[#8D8D8D]">
                Live fours, sixes, and wickets appear here automatically.
              </p>
            </div>
          ) : (
            timeline.map((item) => {
              if (item.kind === 'event') {
                return (
                  <EventCard
                    key={item.id}
                    event={item}
                    onReply={handleSelectReply}
                  />
                );
              }

              const msg = item.message;
              const isMine = Boolean(user && msg.userId === user.id);
              const reactions = msg.reactions || [];
              const pickerOpen = openPickerForId === msg.id;

              return (
                <div
                  key={item.id}
                  className={`animate-feed-in group flex items-start gap-2.5 ${
                    item.isGrouped ? '-mt-1.5' : ''
                  } ${isMine ? 'flex-row-reverse' : ''}`}
                >
                  {/* Initials Avatar (hidden on grouped follow-ups) */}
                  <div className="w-7 shrink-0">
                    {!item.isGrouped && (
                      <div
                        aria-hidden="true"
                        className={`flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold ${
                          isMine
                            ? 'bg-[#FF7438] text-[#111111]'
                            : msg.role === 'admin'
                              ? 'border border-[#FF7438] bg-[#281A14] text-[#FF7438]'
                              : 'border border-[#2C2C2C] bg-[#1B1B1B] text-[#E5E5E5]'
                        }`}
                      >
                        {getInitials(msg.userName)}
                      </div>
                    )}
                  </div>

                  <div className={`min-w-0 max-w-[82%] ${isMine ? 'items-end' : 'items-start'} flex flex-col`}>
                    {!item.isGrouped && (
                      <div
                        className={`mb-1 flex items-center gap-2 text-[11px] ${
                          isMine ? 'flex-row-reverse' : ''
                        }`}
                      >
                        <span className="font-semibold text-[#F5F5F2]">
                          {msg.userName}
                          {msg.role === 'admin' && (
                            <span className="ml-1.5 rounded bg-[#FF7438] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#111111]">
                              admin
                            </span>
                          )}
                        </span>
                        <span className="text-[10px] text-[#737373] tabular-nums">
                          {new Date(msg.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    )}

                    {/* Message Bubble */}
                    <div
                      className={`rounded-xl px-3 py-2 text-[13px] leading-relaxed ${
                        isMine
                          ? 'bg-[#291B14] text-[#F5F5F2] border border-[#5B311E]'
                          : 'bg-[#1B1B1B] text-[#EAEAE6] border border-[#262626]'
                      }`}
                    >
                      {msg.replyTo && (
                        <div className="mb-1.5 flex items-start gap-1.5 rounded-md border-l-2 border-[#FF7438] bg-black/30 px-2 py-1 text-[11px]">
                          <CornerUpLeft
                            className="mt-0.5 h-3 w-3 shrink-0 text-[#FF7438]"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-[#FF7438]">{msg.replyTo.label}</p>
                            <p className="truncate text-[#A3A3A3]">{msg.replyTo.snippet}</p>
                          </div>
                        </div>
                      )}
                      <p className="break-words whitespace-pre-wrap">{msg.text}</p>
                    </div>

                    {/* Reaction Chips + Action Controls */}
                    <div
                      className={`mt-1 flex flex-wrap items-center gap-1 ${
                        isMine ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {reactions.map((r) => {
                        const mineReacted = Boolean(user && r.userIds.includes(user.id));
                        return (
                          <button
                            key={r.emoji}
                            type="button"
                            disabled={!user || !onReact}
                            onClick={() => void handleReactionClick(msg.id, r.emoji)}
                            aria-pressed={mineReacted}
                            aria-label={`${r.emoji} ${r.count} reaction${r.count === 1 ? '' : 's'}`}
                            className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] tabular-nums transition-colors cursor-pointer disabled:cursor-default ${
                              mineReacted
                                ? 'border-[#FF7438] bg-[#2C1B14] text-[#FF7438]'
                                : 'border-[#2A2A2A] bg-[#181818] text-[#C8C8C8] hover:border-[#404040]'
                            }`}
                          >
                            <span>{r.emoji}</span>
                            <span className="text-[10px] font-semibold">{r.count}</span>
                          </button>
                        );
                      })}

                      {user && (
                        <div className="relative flex items-center gap-1 opacity-75 transition-opacity group-hover:opacity-100">
                          {onReact && (
                            <button
                              type="button"
                              onClick={() =>
                                setOpenPickerForId(pickerOpen ? null : msg.id)
                              }
                              aria-label="Add reaction"
                              aria-expanded={pickerOpen}
                              className="rounded-full p-1 text-[#8D8D8D] transition-colors hover:bg-[#1F1F1F] hover:text-[#FF7438] cursor-pointer"
                            >
                              <SmilePlus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectReply({
                                kind: 'message',
                                id: msg.id,
                                label: msg.userName,
                                snippet: msg.text.slice(0, 120),
                              })
                            }
                            aria-label={`Reply to ${msg.userName}`}
                            className="rounded-full p-1 text-[#8D8D8D] transition-colors hover:bg-[#1F1F1F] hover:text-[#FF7438] cursor-pointer"
                          >
                            <Reply className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>

                          {pickerOpen && (
                            <div
                              role="toolbar"
                              aria-label="Choose reaction"
                              className={`absolute bottom-full z-20 mb-1 flex items-center gap-0.5 rounded-full border border-[#333333] bg-[#1B1B1B] px-1.5 py-1 shadow-xl ${
                                isMine ? 'right-0' : 'left-0'
                              }`}
                            >
                              {CHAT_REACTIONS.map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => void handleReactionClick(msg.id, emoji)}
                                  className="rounded-full px-1.5 py-0.5 text-sm transition-transform hover:scale-125 hover:bg-[#282828] cursor-pointer"
                                  aria-label={`React with ${emoji}`}
                                >
                                  {emoji}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Floating "New messages" pill */}
        {hasNewBelow && (
          <button
            type="button"
            onClick={() => scrollToBottom(true)}
            className="animate-feed-in absolute bottom-3 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[#FF7438] bg-[#1B1B1B] px-3 py-1 text-[11px] font-bold text-[#FF7438] shadow-lg transition-colors hover:bg-[#281A14] cursor-pointer"
          >
            <span>New messages</span>
            <ArrowDown className="h-3 w-3" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Bottom Smart Composer */}
      <div className="border-t border-[#272727] bg-[#1B1B1B] p-3">
        {error && (
          <div
            className={`mb-2.5 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
              error.tone === 'moderation'
                ? 'border-[#5C2323] bg-[#261414] text-[#F5F5F2]'
                : 'border-[#5C311D] bg-[#261913] text-[#F5F5F2]'
            }`}
            role="alert"
          >
            <ShieldAlert
              className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                error.tone === 'moderation' ? 'text-[#EF4444]' : 'text-[#FF7438]'
              }`}
              aria-hidden="true"
            />
            <span>{error.message}</span>
          </div>
        )}

        {replyTo && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-md border-l-2 border-[#FF7438] bg-[#111111] px-2.5 py-1.5 text-xs">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-[#FF7438]">
                Replying to {replyTo.label}
              </p>
              <p className="truncate text-[#A3A3A3]">{replyTo.snippet}</p>
            </div>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              aria-label="Cancel reply"
              className="shrink-0 rounded p-1 text-[#8D8D8D] hover:bg-[#242424] hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {!user ? (
          <p className="py-1.5 text-center text-xs text-[#9A9A9A]">
            <Link to="/login" className="font-semibold text-[#FF7438] hover:underline">
              Log in
            </Link>{' '}
            or{' '}
            <Link to="/signup" className="font-semibold text-[#FF7438] hover:underline">
              sign up
            </Link>{' '}
            to chat, reply to big moments, and react.
          </p>
        ) : (
          <form onSubmit={handleFormSubmit} className="space-y-1.5">
            <div className="flex items-end gap-2">
              <label htmlFor="fan-chat-input" className="sr-only">
                Chat message
              </label>
              <textarea
                ref={inputRef}
                id="fan-chat-input"
                rows={1}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={handleKeyDown}
                maxLength={280}
                placeholder={
                  cooldownSeconds > 0
                    ? `Please wait ${cooldownSeconds}s...`
                    : 'Share your thoughts about the match...'
                }
                disabled={sending || cooldownSeconds > 0}
                className="max-h-24 min-h-[38px] min-w-0 flex-1 resize-none rounded-lg border border-[#2E2E2E] bg-[#111111] px-3 py-2 text-sm text-white placeholder:text-[#6E6E6E] transition-colors focus:border-[#FF7438] focus:outline-none disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={sending || cooldownSeconds > 0 || !text.trim()}
                className="inline-flex h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#FF7438] px-3.5 text-xs font-bold uppercase tracking-[0.05em] text-[#111111] transition-colors hover:bg-[#E86629] disabled:opacity-45 cursor-pointer"
                aria-label="Send message"
              >
                {sending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {cooldownSeconds > 0 ? `${cooldownSeconds}s` : 'Send'}
                </span>
              </button>
            </div>

            <div className="flex items-center justify-between px-0.5 text-[10px] text-[#7A7A7A]">
              <span>Enter to send · Shift + Enter for new line</span>
              <span className={`tabular-nums ${charCount >= 260 ? 'text-[#FF7438]' : ''}`}>
                {charCount}/280
              </span>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
