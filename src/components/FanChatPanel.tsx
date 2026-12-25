import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Send, ShieldAlert } from 'lucide-react';
import type { ChatMessage, User } from '../types/cricket';
import { ApiError } from '../lib/api';
import { EmptyState } from './EmptyState';

interface FanChatPanelProps {
  messages: ChatMessage[];
  user: User | null;
  onSend: (text: string) => Promise<unknown>;
}

export function FanChatPanel({ messages, user, onSend }: FanChatPanelProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<{ message: string; isModeration: boolean; status?: number } | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'auto', block: 'nearest' });
  }, [messages.length]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setTimeout(() => setCooldownSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldownSeconds]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending || cooldownSeconds > 0) return;

    setSending(true);
    setError(null);
    try {
      await onSend(trimmed);
      setText('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          setCooldownSeconds(err.retryAfterSeconds || 5);
        }
        setError({
          message: err.message,
          isModeration: err.status === 422,
          status: err.status,
        });
      } else {
        setError({
          message: err instanceof Error ? err.message : 'Unable to send message.',
          isModeration: false,
        });
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <section
      aria-label="Fan chat"
      className="flex flex-col overflow-hidden rounded-lg border border-[#2C2C2C] bg-[#1C1C1C]"
    >
      <div className="flex items-center justify-between border-b border-[#2C2C2C] px-4 py-3">
        <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-[#F5F5F2]">
          <MessageSquare className="h-4 w-4 text-[#FF7939]" aria-hidden="true" />
          <span>Fan Chat</span>
        </h2>
        <span className="text-[11px] text-[#929292]">5 msgs / 10s · Moderated</span>
      </div>

      <div
        className="max-h-[360px] min-h-[200px] space-y-2.5 overflow-y-auto bg-[#151515] p-3.5"
        role="log"
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <EmptyState
            title="No messages yet"
            description="Keep it respectful and share your read on the match."
            icon={<MessageSquare className="h-5 w-5" aria-hidden="true" />}
          />
        ) : (
          messages.map((msg) => {
            const isMine = user && msg.userId === user.id;
            return (
              <div
                key={msg.id}
                className={`animate-feed-in rounded-md border px-3 py-2 text-sm ${
                  isMine
                    ? 'border-[#593221] bg-[#281B15]/70'
                    : 'border-[#2C2C2C] bg-[#1C1C1C]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#F5F5F2]">
                    {msg.userName}
                    {msg.role === 'admin' && (
                      <span className="ml-1.5 rounded bg-[#FF7939] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#151515]">
                        admin
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] text-[#737373] tabular-nums">
                    {new Date(msg.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="mt-1 break-words text-[#E2E2DD]">{msg.text}</p>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-[#2C2C2C] bg-[#1C1C1C] p-3">
        {error && (
          <div
            className={`mb-2.5 flex items-start gap-2 rounded-md border px-3 py-2 text-xs ${
              error.isModeration
                ? 'border-[#5C2323] bg-[#2A1414] text-[#F5F5F2]'
                : 'border-[#593221] bg-[#281B15] text-[#F5F5F2]'
            }`}
            role="alert"
          >
            <ShieldAlert
              className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                error.isModeration ? 'text-[#EF4444]' : 'text-[#FF7939]'
              }`}
              aria-hidden="true"
            />
            <span>
              {error.isModeration && (
                <strong className="text-[#EF4444]">Moderation (HTTP 422): </strong>
              )}
              {error.status === 429 && (
                <strong className="text-[#FF7939]">Rate limit (HTTP 429): </strong>
              )}
              {error.message}
            </span>
          </div>
        )}

        {!user ? (
          <p className="py-1 text-center text-xs text-[#929292]">
            <Link to="/login" className="font-semibold text-[#FF7939] hover:underline">
              Log in
            </Link>{' '}
            or{' '}
            <Link to="/signup" className="font-semibold text-[#FF7939] hover:underline">
              sign up
            </Link>{' '}
            to join fan chat.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="flex gap-2">
            <label htmlFor="fan-chat-input" className="sr-only">
              Chat message
            </label>
            <input
              id="fan-chat-input"
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={280}
              placeholder={
                cooldownSeconds > 0
                  ? `Wait ${cooldownSeconds}s to send again`
                  : 'Write a message about the match'
              }
              disabled={sending || cooldownSeconds > 0}
              className="min-w-0 flex-1 rounded-md border border-[#2C2C2C] bg-[#151515] px-3 py-2 text-sm text-[#F5F5F2] placeholder:text-[#6E6E6E] focus:border-[#FF7939] focus:outline-none disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={sending || cooldownSeconds > 0 || !text.trim()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#FF7939] px-3.5 py-2 text-xs font-bold uppercase tracking-[0.05em] text-[#151515] transition-colors hover:bg-[#E86629] disabled:opacity-50 cursor-pointer"
              aria-label="Send message"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                {cooldownSeconds > 0 ? `${cooldownSeconds}s` : 'Send'}
              </span>
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
