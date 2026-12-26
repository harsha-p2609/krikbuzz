import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarClock } from 'lucide-react';
import type { RealMatchSummary, RealTeamInfo } from '../types/cricket';

export function RealTeamBadge({ team }: { team: RealTeamInfo }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (team.img && !imgFailed) {
    return (
      <img
        src={team.img}
        alt={`${team.name} logo`}
        onError={() => setImgFailed(true)}
        className="h-8 w-8 shrink-0 rounded-md border border-[#2C2C2C] bg-[#151515] object-contain p-0.5"
        loading="lazy"
      />
    );
  }

  return (
    <span
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#353535] bg-[#242424] text-[10px] font-bold tracking-wider text-[#F5F5F2]"
      aria-hidden="true"
    >
      {team.shortName.slice(0, 3)}
    </span>
  );
}

export function RealMatchCard({ match }: { match: RealMatchSummary }) {
  const isLive = match.category === 'live';
  const isUpcoming = match.category === 'upcoming';

  const statusBadgeClass = isLive
    ? 'border-[#593221] bg-[#281B15] text-[#FF7438]'
    : isUpcoming
      ? 'border-[#333333] bg-[#242424] text-[#F5F5F2]'
      : 'border-[#2C2C2C] bg-[#181818] text-[#929292]';

  return (
    <Link
      to={`/real-matches/${encodeURIComponent(match.id)}`}
      className="group block rounded-xl border border-[#2C2C2C] bg-[#1C1C1C] p-5 transition-colors hover:border-[#FF7438]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex min-w-0 items-center gap-2">
          <span className="rounded border border-[#323232] bg-[#151515] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-[#F5F5F2]">
            Real
          </span>
          <span className="truncate font-medium uppercase tracking-[0.05em] text-[#929292]">
            {match.competition} · {match.matchType}
          </span>
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold ${statusBadgeClass}`}
        >
          {isLive && (
            <span
              className="h-1.5 w-1.5 rounded-full bg-[#FF7438] animate-live-dot"
              aria-hidden="true"
            />
          )}
          <span className="text-[10px] uppercase tracking-[0.08em]">
            {match.category}
          </span>
        </span>
      </div>

      <p className="mt-2 truncate text-xs text-[#929292]">{match.tournament}</p>

      <div className="mt-3.5 space-y-2.5">
        {match.teams.length > 0 ? (
          match.teams.map((team, idx) => {
            // Strictly match score to this team's inning name so one team's score
            // never leaks onto a team that has not batted yet.
            const teamScore = match.scores.find((s) =>
              s.inning.toLowerCase().includes(team.name.toLowerCase()),
            );
            return (
              <div key={`${team.name}-${idx}`} className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <RealTeamBadge team={team} />
                  <span className="truncate text-sm font-semibold text-[#F5F5F2]">
                    {team.name}
                  </span>
                </div>
                {teamScore ? (
                  <span className="shrink-0 text-sm font-bold text-[#F5F5F2] tabular-nums">
                    {teamScore.runs}/{teamScore.wickets}{' '}
                    <span className="text-xs font-normal text-[#929292]">
                      ({teamScore.overs})
                    </span>
                  </span>
                ) : match.category === 'live' ? (
                  <span className="shrink-0 text-[11px] text-[#737373]">Yet to bat</span>
                ) : null}
              </div>
            );
          })
        ) : (
          <p className="text-sm font-semibold text-[#F5F5F2]">{match.name}</p>
        )}
      </div>

      <p className="mt-3.5 text-xs font-medium text-[#FF7438]">{match.statusText}</p>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#2C2C2C] pt-3 text-xs text-[#929292]">
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          {isUpcoming && match.dateTimeGMT ? (
            <>
              <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate tabular-nums">
                {new Date(match.dateTimeGMT).toLocaleString([], {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </>
          ) : (
            <span className="truncate">{match.venue}</span>
          )}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 font-semibold uppercase tracking-[0.05em] text-[#FF7438] group-hover:underline">
          Match centre
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}
