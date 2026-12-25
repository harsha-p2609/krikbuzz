import { ClipboardList } from 'lucide-react';
import type { InningsSummary } from '../types/cricket';

export function InningsSummaryCard({ summary }: { summary: InningsSummary }) {
  return (
    <section
      aria-label={`Innings ${summary.innings} summary`}
      className="animate-feed-in rounded-lg border border-[#593221] bg-[#281B15]/70 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-[#FF7939]">
          <ClipboardList className="h-4 w-4" aria-hidden="true" />
          <span>Innings {summary.innings} Summary: {summary.battingTeam}</span>
        </div>
        <span className="text-xs font-bold text-[#F5F5F2] tabular-nums">
          {summary.score}
        </span>
      </div>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-[#F5F5F2]">
        {summary.highlights.map((item, idx) => (
          <li key={idx}>{item}</li>
        ))}
      </ul>
    </section>
  );
}
