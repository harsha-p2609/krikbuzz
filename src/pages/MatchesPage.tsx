import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, KeyRound, Radio, RefreshCw, Trophy } from 'lucide-react';
import { useMatches } from '../hooks/useMatches';
import { api } from '../lib/api';
import type { RealCompetitionGroup, RealMatchesPayload } from '../types/cricket';
import { TeamCrest } from '../components/TeamCrest';
import { RealMatchCard } from '../components/RealMatchCard';
import { LoadingState } from '../components/LoadingState';
import { ErrorBanner } from '../components/ErrorBanner';
import { EmptyState } from '../components/EmptyState';

export function MatchesPage() {
  const { matches: demoMatches, loading: demoLoading, error: demoError, mode, refresh: refreshDemo } = useMatches();

  const [realPayload, setRealPayload] = useState<RealMatchesPayload | null>(null);
  const [realLoading, setRealLoading] = useState(true);
  const [realError, setRealError] = useState<string | null>(null);
  const [selectedCompetition, setSelectedCompetition] = useState<RealCompetitionGroup | 'All'>('All');

  const loadRealMatches = useCallback(async (forceRefresh = false) => {
    setRealLoading(true);
    setRealError(null);
    try {
      const payload = await api.getRealMatches(forceRefresh);
      setRealPayload(payload);
    } catch (err) {
      setRealError(err instanceof Error ? err.message : 'Unable to fetch real-time matches.');
    } finally {
      setRealLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRealMatches(false);
  }, [loadRealMatches]);

  const allRealMatches = realPayload?.matches || [];

  const competitionOptions = useMemo(() => {
    const present = new Set<RealCompetitionGroup>();
    for (const m of allRealMatches) present.add(m.competition);
    return ['All', ...Array.from(present)] as Array<'All' | RealCompetitionGroup>;
  }, [allRealMatches]);

  const filteredRealMatches = useMemo(() => {
    if (selectedCompetition === 'All') return allRealMatches;
    return allRealMatches.filter((m) => m.competition === selectedCompetition);
  }, [allRealMatches, selectedCompetition]);

  const liveReal = useMemo(
    () => filteredRealMatches.filter((m) => m.category === 'live'),
    [filteredRealMatches],
  );
  const upcomingReal = useMemo(
    () => filteredRealMatches.filter((m) => m.category === 'upcoming'),
    [filteredRealMatches],
  );
  const completedReal = useMemo(
    () => filteredRealMatches.filter((m) => m.category === 'completed'),
    [filteredRealMatches],
  );

  function handleRefreshAll() {
    void refreshDemo();
    void loadRealMatches(true);
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#2C2C2C] pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#FF7438]">
            Krikbuzz Live
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F5F5F2] sm:text-3xl">
            Matches
          </h1>
          <p className="mt-1.5 text-sm text-[#929292]">
            Real-time external fixtures and the always-live simulated demo match stay strictly separated.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {realPayload?.lastUpdated && (
            <span className="hidden text-xs text-[#929292] tabular-nums sm:inline">
              Updated {new Date(realPayload.lastUpdated).toLocaleTimeString()}
            </span>
          )}
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={demoLoading || realLoading}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2C2C2C] bg-[#1C1C1C] px-3 py-1.5 text-xs font-medium text-[#F5F5F2] transition-colors hover:border-[#3C3C3C] hover:bg-[#242424] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#929292] ${demoLoading || realLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Demo Match Section (strictly isolated) */}
      <section aria-label="Demo simulated match" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Radio className="h-4 w-4 text-[#FF7438]" aria-hidden="true" />
            <h2 className="text-sm font-bold uppercase tracking-[0.07em] text-[#F5F5F2]">
              Demo Match
            </h2>
            <span className="rounded border border-[#593221] bg-[#281B15] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[#FF7438]">
              Simulated · Demo
            </span>
          </div>
          <span className="text-xs text-[#929292]">
            Always-live simulator · WebSocket replay, predictions, leaderboard &amp; Q&amp;A
          </span>
        </div>

        {mode === 'mock' && (
          <div className="rounded-lg border border-[#2C2C2C] bg-[#1C1C1C] px-4 py-2.5 text-xs text-[#929292]">
            <strong className="font-semibold text-[#F5F5F2]">Local demo mode:</strong> No backend API responded at{' '}
            <code className="rounded bg-[#242424] px-1.5 py-0.5 text-[#F5F5F2]">/api/health</code>. Using the local browser simulator for match{' '}
            <code className="rounded bg-[#242424] px-1.5 py-0.5 text-[#F5F5F2]">demo</code>.
          </div>
        )}

        {demoError && <ErrorBanner message={demoError} onRetry={() => void refreshDemo()} />}

        {demoLoading && demoMatches.length === 0 ? (
          <LoadingState label="Loading demo match" />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {demoMatches.map((match) => (
              <Link
                key={match.id}
                to={`/matches/${encodeURIComponent(match.id)}`}
                className="group block rounded-xl border border-dashed border-[#593221] bg-[#1C1C1C] p-5 transition-colors hover:border-[#FF7438]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium uppercase tracking-[0.06em] text-[#929292]">
                    {match.series} · {match.format} · ID: <code className="text-[#F5F5F2]">{match.id}</code>
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#593221] bg-[#281B15] px-2.5 py-0.5 font-semibold text-[#FF7438]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#FF7438] animate-live-dot" aria-hidden="true" />
                    <span className="text-[10px] uppercase tracking-[0.08em]">Simulated</span>
                  </span>
                </div>

                <div className="mt-4 space-y-3">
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

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#2C2C2C] pt-3.5 text-xs text-[#929292]">
                  <span className="truncate">{match.venue}</span>
                  <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold uppercase tracking-[0.05em] text-[#FF7438] group-hover:underline">
                    Open demo desk
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Real-Time Matches Header & Competition Filters */}
      <div className="space-y-6 border-t border-[#2C2C2C] pt-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-4 w-4 text-[#FF7438]" aria-hidden="true" />
            <h2 className="text-sm font-bold uppercase tracking-[0.07em] text-[#F5F5F2]">
              Real-Time Matches
            </h2>
            {realPayload?.configured && (
              <span className="rounded border border-[#2C2C2C] bg-[#1C1C1C] px-2 py-0.5 text-[10px] font-medium text-[#929292]">
                Source: {realPayload.provider}
              </span>
            )}
          </div>

          {competitionOptions.length > 1 && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by competition">
              {competitionOptions.map((comp) => {
                const active = selectedCompetition === comp;
                return (
                  <button
                    key={comp}
                    type="button"
                    onClick={() => setSelectedCompetition(comp)}
                    aria-pressed={active}
                    className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-[#FF7438] bg-[#FF7438] text-[#151515]'
                        : 'border-[#2C2C2C] bg-[#1C1C1C] text-[#929292] hover:border-[#3C3C3C] hover:text-[#F5F5F2]'
                    }`}
                  >
                    {comp}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {(realError || (realPayload?.error && realPayload.configured)) && (
          <ErrorBanner
            message={realError || realPayload!.error!}
            tone={realPayload?.stale || realPayload?.rateLimited ? 'warning' : 'error'}
            onRetry={() => void loadRealMatches(true)}
          />
        )}

        {realLoading && !realPayload ? (
          <LoadingState label="Loading real-time cricket fixtures" />
        ) : !realPayload?.configured ? (
          <EmptyState
            title="Real-time cricket API key not configured"
            description="No fake live matches are shown. Add CRICKET_API_KEY (from cricketdata.org) to your backend .env file and restart the server to load real international, IPL, and domestic matches."
            icon={<KeyRound className="h-5 w-5 text-[#FF7438]" aria-hidden="true" />}
          />
        ) : allRealMatches.length === 0 ? (
          <EmptyState
            title="No real matches returned right now"
            description="The cricket data provider responded with zero active fixtures. Check back later or refresh."
            icon={<Calendar className="h-5 w-5" aria-hidden="true" />}
          />
        ) : (
          <div className="space-y-7">
            {/* Live Now */}
            <section aria-label="Live real matches" className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#FF7438] animate-live-dot" aria-hidden="true" />
                <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[#F5F5F2]">
                  Live Now
                </h3>
                <span className="text-xs text-[#929292] tabular-nums">({liveReal.length})</span>
              </div>
              {liveReal.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[#2C2C2C] bg-[#1C1C1C] px-4 py-4 text-xs text-[#929292]">
                  No live matches in this category right now.
                </p>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {liveReal.map((match) => (
                    <RealMatchCard key={match.id} match={match} />
                  ))}
                </div>
              )}
            </section>

            {/* Upcoming */}
            <section aria-label="Upcoming real matches" className="space-y-3">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[#F5F5F2]">
                  Upcoming
                </h3>
                <span className="text-xs text-[#929292] tabular-nums">({upcomingReal.length})</span>
              </div>
              {upcomingReal.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[#2C2C2C] bg-[#1C1C1C] px-4 py-4 text-xs text-[#929292]">
                  No upcoming fixtures in this filter.
                </p>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {upcomingReal.map((match) => (
                    <RealMatchCard key={match.id} match={match} />
                  ))}
                </div>
              )}
            </section>

            {/* Recently Completed */}
            <section aria-label="Recently completed real matches" className="space-y-3">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[#F5F5F2]">
                  Recently Completed
                </h3>
                <span className="text-xs text-[#929292] tabular-nums">({completedReal.length})</span>
              </div>
              {completedReal.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[#2C2C2C] bg-[#1C1C1C] px-4 py-4 text-xs text-[#929292]">
                  No recently completed matches in this filter.
                </p>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {completedReal.map((match) => (
                    <RealMatchCard key={match.id} match={match} />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
