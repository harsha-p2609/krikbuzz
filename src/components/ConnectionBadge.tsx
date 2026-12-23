import { RefreshCw, Wifi, WifiOff, Radio } from 'lucide-react';
import type { ConnectionState } from '../types/cricket';

interface ConnectionBadgeProps {
  state: ConnectionState;
  lastSeq: number;
  dark?: boolean;
  onReplay?: () => void;
}

const LABELS: Record<ConnectionState, string> = {
  connecting: 'Connecting',
  live: 'Live',
  replaying: 'Catching up',
  reconnecting: 'Reconnecting',
  offline: 'Offline scorecard',
  simulation: 'Demo simulation',
};

export function ConnectionBadge({ state, lastSeq, dark = false, onReplay }: ConnectionBadgeProps) {
  const isPulsing = state === 'live' || state === 'simulation';
  const dotColor =
    state === 'live'
      ? 'bg-red-500'
      : state === 'simulation'
        ? 'bg-emerald-400'
        : state === 'replaying' || state === 'connecting' || state === 'reconnecting'
          ? 'bg-amber-400'
          : 'bg-neutral-400';

  const surfaceClass = dark
    ? 'border-white/15 bg-white/10 text-neutral-100'
    : 'border-[#E2E5E0] bg-white text-[#111815]';

  const Icon =
    state === 'offline'
      ? WifiOff
      : state === 'reconnecting' || state === 'replaying'
        ? RefreshCw
        : state === 'simulation'
          ? Radio
          : Wifi;

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${surfaceClass}`}
        role="status"
        aria-live="polite"
      >
        <span
          className={`h-2 w-2 rounded-full ${dotColor} ${isPulsing ? 'animate-live-dot' : ''}`}
          aria-hidden="true"
        />
        <Icon className={`h-3.5 w-3.5 ${state === 'replaying' || state === 'reconnecting' ? 'animate-spin' : ''}`} aria-hidden="true" />
        <span>{LABELS[state]}</span>
        <span className={`tabular-nums ${dark ? 'text-neutral-300' : 'text-[#4B5550]'}`}>
          seq {lastSeq}
        </span>
      </span>

      {onReplay && (
        <button
          type="button"
          onClick={onReplay}
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
            dark
              ? 'border-white/20 text-neutral-200 hover:bg-white/10'
              : 'border-[#E2E5E0] bg-white text-[#111815] hover:bg-[#ECEFEA]'
          }`}
          title="Reconnect and replay any missed deliveries after current sequence number"
        >
          <RefreshCw className="h-3 w-3" aria-hidden="true" />
          <span>Sync</span>
        </button>
      )}
    </div>
  );
}
