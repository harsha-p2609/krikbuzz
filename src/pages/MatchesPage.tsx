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
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E5E0] pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111815]">Matches</h1>
          <p className="mt-1 text-sm text-[#4B5550]">
            Open a match for live ball-by-ball commentary, scorecard, over predictions, fan chat, and Q&A.
          </p>
        </div>

        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E5E0] bg-white px-3 py-1.5 text-xs font-medium text-[#111815] hover:bg-[#F1F3EF] disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {mode === 'mock' && (
        <div className="rounded-lg border border-[#E2E5E0] bg-white px-4 py-3 text-xs text-[#4B5550]">
          <strong className="font-semibold text-[#111815]">Local demo mode:</strong> No backend API responded at{' '}
          <code className="rounded bg-[#F1F3EF] px-1 py-0.5">/api/health</code>. The match centre runs a local ball-by-ball simulator for match{' '}
          <code className="rounded bg-[#F1F3EF] px-1 py-0.5">demo</code> (1 ball every 3 seconds) and switches automatically once your backend is online.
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
                className="group block rounded-xl border border-[#E2E5E0] bg-white p-5 transition-colors hover:border-[#0B6E4F]"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#4B5550]">
                    {match.series} · {match.format}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-semibold ${
                      isLive
                        ? 'bg-red-50 text-red-700'
                        : 'bg-[#F1F3EF] text-[#4B5550]'
                    }`}
                  >
                    {isLive && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-red-600 animate-live-dot"
                        aria-hidden="true"
                      />
                    )}
                    <span className="uppercase tracking-wide text-[10px]">
                      {match.status.replace('_', ' ')}
                    </span>
                  </span>
                </div>

                <div className="mt-4 space-y-2.5">
                  <div className="flex items-center gap-3">
                    <TeamCrest code={match.teamA.code} color={match.teamA.color} size="sm" />
                    <span className="text-base font-semibold text-[#111815]">
                      {match.teamA.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <TeamCrest code={match.teamB.code} color={match.teamB.color} size="sm" />
                    <span className="text-base font-semibold text-[#111815]">
                      {match.teamB.name}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#ECEFEA] pt-3 text-xs text-[#4B5550]">
                  <span className="truncate">{match.venue}</span>
                  <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#0B6E4F] group-hover:underline">
                    Open match centre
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
