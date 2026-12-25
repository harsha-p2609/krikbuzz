import { useState } from 'react';
import { ShieldCheck, Play } from 'lucide-react';

interface AdminControlsProps {
  onSimulate: () => Promise<unknown>;
}

export function AdminControls({ onSimulate }: AdminControlsProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastTriggered, setLastTriggered] = useState<string | null>(null);

  async function handleSimulate() {
    setBusy(true);
    setError(null);
    try {
      await onSimulate();
      setLastTriggered(new Date().toLocaleTimeString());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to trigger simulation.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#593221] bg-[#1C1C1C] px-4 py-2.5 text-xs">
      <div className="flex items-center gap-2 text-[#F5F5F2]">
        <ShieldCheck className="h-4 w-4 text-[#FF7939]" aria-hidden="true" />
        <span className="font-semibold uppercase tracking-[0.05em]">Admin control</span>
        <span className="text-[#929292]">
          {error
            ? error
            : lastTriggered
              ? `Last manual ball sent at ${lastTriggered}`
              : 'POST /api/matches/:id/simulate'}
        </span>
      </div>

      <button
        type="button"
        onClick={handleSimulate}
        disabled={busy}
        className="inline-flex items-center gap-1.5 rounded-md bg-[#FF7939] px-3 py-1.5 text-xs font-bold text-[#151515] transition-colors hover:bg-[#E86629] disabled:opacity-60 cursor-pointer"
      >
        <Play className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{busy ? 'Simulating...' : 'Simulate next ball'}</span>
      </button>
    </div>
  );
}
