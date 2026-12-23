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
      className="flex flex-col overflow-hidden rounded-lg border border-[#E2E5E0] bg-white"
    >
      <div className="flex items-center justify-between border-b border-[#E2E5E0] px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[#111815]">
          <MessageSquare className="h-4 w-4 text-[#0B6E4F]" aria-hidden="true" />
          <span>Fan Chat</span>
        </h2>
        <span className="text-[11px] text-[#4B5550]">Max 5 msgs / 10s · Moderated</span>
      </div>

      <div
        className="max-h-[360px] min-h-[200px] space-y-2.5 overflow-y-auto bg-[#FAFBF9] p-3.5"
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
                className={`rounded-md border px-3 py-2 text-sm ${
                  isMine
                    ? 'border-[#B6DDD0] bg-[#E6F3EE]/60'
                    : 'border-[#E2E5E0] bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#111815]">
                    {msg.userName}
                    {msg.role === 'admin' && (
                      <span className="ml-1.5 rounded bg-[#111815] px-1.5 py-0.5 text-[10px] font-medium text-white">
                        admin
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] text-[#6B746F] tabular-nums">
                    {new Date(msg.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="mt-1 break-words text-[#1F2723]">{msg.text}</p>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-[#E2E5E0] bg-white p-3">
        {error && (
          <div
            className={`mb-2.5 flex items-start gap-2 rounded-md border px-3 py-2 text-xs ${
              error.isModeration
                ? 'border-red-300 bg-red-50 text-red-900'
                : 'border-amber-300 bg-amber-50 text-amber-950'
            }`}
            role="alert"
          >
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {error.isModeration && <strong>Moderation (HTTP 422): </strong>}
              {error.status === 429 && <strong>Rate limit (HTTP 429): </strong>}
              {error.message}
            </span>
          </div>
        )}

        {!user ? (
          <p className="py-1 text-center text-xs text-[#4B5550]">
            <Link to="/login" className="font-semibold text-[#0B6E4F] hover:underline">
              Log in
            </Link>{' '}
            or{' '}
            <Link to="/signup" className="font-semibold text-[#0B6E4F] hover:underline">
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
              className="min-w-0 flex-1 rounded-md border border-[#CBD1C7] bg-white px-3 py-2 text-sm text-[#111815] placeholder:text-[#6B746F] focus:border-[#0B6E4F] focus:outline-none disabled:bg-[#F6F7F5]"
            />
            <button
              type="submit"
              disabled={sending || cooldownSeconds > 0 || !text.trim()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#0B6E4F] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#09573F] disabled:opacity-50 cursor-pointer"
              aria-label="Send message"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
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
