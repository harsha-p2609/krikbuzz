import { ClipboardList } from 'lucide-react';
import type { InningsSummary } from '../types/cricket';

export function InningsSummaryCard({ summary }: { summary: InningsSummary }) {
  return (
    <section
      aria-label={`Innings ${summary.innings} summary`}
      className="rounded-lg border border-[#B6DDD0] bg-[#E6F3EE]/60 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#0B6E4F]">
          <ClipboardList className="h-4 w-4" aria-hidden="true" />
          <span>Innings {summary.innings} Summary: {summary.battingTeam}</span>
        </div>
        <span className="text-xs font-semibold text-[#111815] tabular-nums">
          {summary.score}
        </span>
      </div>
      <ul className="mt-2.5 list-disc space-y-1 pl-5 text-sm text-[#1F2723]">
        {summary.highlights.map((item, idx) => (
          <li key={idx}>{item}</li>
        ))}
      </ul>
    </section>
  );
}
