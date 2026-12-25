import { Trophy } from 'lucide-react';
import type { LeaderboardEntry } from '../types/cricket';
import { EmptyState } from './EmptyState';

interface LeaderboardPanelProps {
  entries: LeaderboardEntry[];
  currentUserId?: string;
}

export function LeaderboardPanel({ entries, currentUserId }: LeaderboardPanelProps) {
  if (entries.length === 0) {
    return (
      <EmptyState
        title="Leaderboard is empty"
        description="Scores appear here after an over finishes and submitted fan predictions are evaluated."
        icon={<Trophy className="h-5 w-5" aria-hidden="true" />}
      />
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-[#2C2C2C] bg-[#1C1C1C]">
      <div className="flex items-center justify-between border-b border-[#2C2C2C] px-4 py-3">
        <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-[#F5F5F2]">
          <Trophy className="h-4 w-4 text-[#FF7939]" aria-hidden="true" />
          <span>Prediction Leaderboard</span>
        </h2>
        <span className="text-xs text-[#929292] tabular-nums">
          {entries.length} ranked
        </span>
      </div>

      <table className="w-full min-w-[360px] text-left text-sm">
        <thead>
          <tr className="border-b border-[#2C2C2C] bg-[#222222] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#929292]">
            <th className="w-14 px-3.5 py-2.5">Rank</th>
            <th className="px-3 py-2.5">Fan</th>
            <th className="px-2 py-2.5 text-right">Exact</th>
            <th className="px-2 py-2.5 text-right">Near</th>
            <th className="px-3.5 py-2.5 text-right">Pts</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#262626]">
          {entries.map((entry) => {
            const isMe = currentUserId && entry.userId === currentUserId;
            return (
              <tr
                key={`${entry.userId}-${entry.points}-${entry.rank}`}
                className={`animate-row-settle ${isMe ? 'bg-[#281B15]/60' : ''}`}
              >
                <td className="px-3.5 py-2.5 font-bold text-[#929292] tabular-nums">
                  {entry.rank === 1 ? (
                    <span className="text-[#FF7939]">01</span>
                  ) : (
                    String(entry.rank).padStart(2, '0')
                  )}
                </td>
                <td className="px-3 py-2.5 font-medium text-[#F5F5F2]">
                  {entry.userName}
                  {isMe && (
                    <span className="ml-2 rounded bg-[#FF7939] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#151515]">
                      You
                    </span>
                  )}
                </td>
                <td className="px-2 py-2.5 text-right text-[#929292] tabular-nums">
                  {entry.exactHits}
                </td>
                <td className="px-2 py-2.5 text-right text-[#929292] tabular-nums">
                  {entry.adjacentHits}
                </td>
                <td className="px-3.5 py-2.5 text-right font-bold text-[#F5F5F2] tabular-nums">
                  {entry.points}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
