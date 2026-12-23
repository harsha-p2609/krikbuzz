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
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#0B6E4F]/30 bg-[#E6F3EE]/50 px-4 py-2.5 text-xs">
      <div className="flex items-center gap-2 text-[#111815]">
        <ShieldCheck className="h-4 w-4 text-[#0B6E4F]" aria-hidden="true" />
        <span className="font-semibold">Admin control</span>
        <span className="text-[#4B5550]">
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
        className="inline-flex items-center gap-1.5 rounded-md bg-[#0B6E4F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#09573F] disabled:opacity-60 cursor-pointer"
      >
        <Play className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{busy ? 'Simulating...' : 'Simulate next ball'}</span>
      </button>
    </div>
  );
}
