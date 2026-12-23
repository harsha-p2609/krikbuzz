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
    <div className="overflow-x-auto rounded-lg border border-[#E2E5E0] bg-white">
      <div className="flex items-center justify-between border-b border-[#E2E5E0] px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[#111815]">
          <Trophy className="h-4 w-4 text-[#0B6E4F]" aria-hidden="true" />
          <span>Prediction Leaderboard</span>
        </h2>
        <span className="text-xs text-[#4B5550] tabular-nums">
          {entries.length} ranked
        </span>
      </div>

      <table className="w-full min-w-[360px] text-left text-sm">
        <thead>
          <tr className="border-b border-[#E2E5E0] bg-[#F6F7F5] text-xs font-semibold text-[#4B5550]">
            <th className="px-3.5 py-2.5 w-14">Rank</th>
            <th className="px-3 py-2.5">Fan</th>
            <th className="px-2 py-2.5 text-right">Exact</th>
            <th className="px-2 py-2.5 text-right">Near</th>
            <th className="px-3.5 py-2.5 text-right">Pts</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#ECEFEA]">
          {entries.map((entry) => {
            const isMe = currentUserId && entry.userId === currentUserId;
            return (
              <tr key={entry.userId} className={isMe ? 'bg-[#E6F3EE]/50' : ''}>
                <td className="px-3.5 py-2.5 font-semibold text-[#4B5550] tabular-nums">
                  {entry.rank}
                </td>
                <td className="px-3 py-2.5 font-medium text-[#111815]">
                  {entry.userName}
                  {isMe && (
                    <span className="ml-1.5 rounded bg-[#0B6E4F] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      You
                    </span>
                  )}
                </td>
                <td className="px-2 py-2.5 text-right text-[#4B5550] tabular-nums">
                  {entry.exactHits}
                </td>
                <td className="px-2 py-2.5 text-right text-[#4B5550] tabular-nums">
                  {entry.adjacentHits}
                </td>
                <td className="px-3.5 py-2.5 text-right font-bold text-[#111815] tabular-nums">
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
