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
  offline: 'Offline',
  simulation: 'Demo live',
};

export function ConnectionBadge({ state, lastSeq, onReplay }: ConnectionBadgeProps) {
  const isPulsing = state === 'live' || state === 'simulation';
  const dotColor =
    state === 'live' || state === 'simulation'
      ? 'bg-[#FF7939]'
      : state === 'replaying' || state === 'connecting' || state === 'reconnecting'
        ? 'bg-[#F5F5F2]'
        : 'bg-[#666666]';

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
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] ${
          isPulsing
            ? 'border-[#593221] bg-[#281B15] text-[#FF7939]'
            : 'border-[#2C2C2C] bg-[#242424] text-[#F5F5F2]'
        }`}
        role="status"
        aria-live="polite"
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${dotColor} ${isPulsing ? 'animate-live-dot' : ''}`}
          aria-hidden="true"
        />
        <Icon
          className={`h-3 w-3 ${state === 'replaying' || state === 'reconnecting' ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        <span>{LABELS[state]}</span>
        <span className="text-[#929292] font-medium normal-case tracking-normal tabular-nums">
          #{lastSeq}
        </span>
      </span>

      {onReplay && (
        <button
          type="button"
          onClick={onReplay}
          className="inline-flex items-center gap-1 rounded-full border border-[#2C2C2C] bg-[#242424] px-2.5 py-1 text-[11px] font-medium text-[#F5F5F2] transition-colors hover:border-[#3C3C3C] hover:bg-[#2C2C2C] cursor-pointer"
          title="Reconnect and replay any missed deliveries after current sequence number"
        >
          <RefreshCw className="h-3 w-3 text-[#929292]" aria-hidden="true" />
          <span>Sync</span>
        </button>
      )}
    </div>
  );
}
