import { Link } from 'react-router-dom';
import { ArrowRight, RefreshCw, Calendar } from 'lucide-react';
import { useMatches } from '../hooks/useMatches';
import { TeamCrest } from '../components/TeamCrest';
import { LoadingState } from '../components/LoadingState';
import { ErrorBanner } from '../components/ErrorBanner';
import { EmptyState } from '../components/EmptyState';

export function MatchesPage() {
  const { matches, loading, error, mode, refresh } = useMatches();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#2C2C2C] pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#FF7939]">
            Match Centre
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F5F5F2] sm:text-3xl">
            Live &amp; Recent Fixtures
          </h1>
          <p className="mt-1.5 text-sm text-[#929292]">
            Ball-by-ball commentary, scorecard, over predictions, fan chat, and grounded match stats.
          </p>
        </div>

        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#2C2C2C] bg-[#1C1C1C] px-3 py-1.5 text-xs font-medium text-[#F5F5F2] transition-colors hover:border-[#3C3C3C] hover:bg-[#242424] disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 text-[#929292] ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      {mode === 'mock' && (
        <div className="rounded-lg border border-[#2C2C2C] bg-[#1C1C1C] px-4 py-3 text-xs text-[#929292]">
          <strong className="font-semibold text-[#F5F5F2]">Local demo mode:</strong> No backend API responded at{' '}
          <code className="rounded bg-[#242424] px-1.5 py-0.5 text-[#F5F5F2]">/api/health</code>. The match centre runs a local ball-by-ball simulator for match{' '}
          <code className="rounded bg-[#242424] px-1.5 py-0.5 text-[#F5F5F2]">demo</code> (1 ball every 3 seconds) and switches automatically once your backend is online.
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={refresh} />}

      {loading && matches.length === 0 ? (
        <LoadingState label="Loading matches" />
      ) : matches.length === 0 ? (
        <EmptyState
          title="No matches available"
          description="Check back once a live fixture is scheduled or start the backend demo simulator."
          icon={<Calendar className="h-5 w-5" aria-hidden="true" />}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {matches.map((match) => {
            const isLive = match.status === 'live';
            return (
              <Link
                key={match.id}
                to={`/matches/${encodeURIComponent(match.id)}`}
                className="group block rounded-xl border border-[#2C2C2C] bg-[#1C1C1C] p-5 transition-colors hover:border-[#FF7939]"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium uppercase tracking-[0.06em] text-[#929292]">
                    {match.series} · {match.format}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold ${
                      isLive
                        ? 'border-[#593221] bg-[#281B15] text-[#FF7939]'
                        : 'border-[#2C2C2C] bg-[#242424] text-[#929292]'
                    }`}
                  >
                    {isLive && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-[#FF7939] animate-live-dot"
                        aria-hidden="true"
                      />
                    )}
                    <span className="text-[10px] uppercase tracking-[0.08em]">
                      {match.status.replace('_', ' ')}
                    </span>
                  </span>
                </div>

                <div className="mt-5 space-y-3">
                  <div className="flex items-center gap-3">
                    <TeamCrest code={match.teamA.code} color={match.teamA.color} size="sm" />
                    <span className="text-base font-semibold tracking-tight text-[#F5F5F2]">
                      {match.teamA.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <TeamCrest code={match.teamB.code} color={match.teamB.color} size="sm" />
                    <span className="text-base font-semibold tracking-tight text-[#F5F5F2]">
                      {match.teamB.name}
                    </span>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#2C2C2C] pt-3.5 text-xs text-[#929292]">
                  <span className="truncate">{match.venue}</span>
                  <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold uppercase tracking-[0.05em] text-[#FF7939] group-hover:underline">
                    Open desk
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
