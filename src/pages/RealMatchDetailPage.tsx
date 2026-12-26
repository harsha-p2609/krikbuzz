import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Info, KeyRound, Radio, RefreshCw } from 'lucide-react';
import { api } from '../lib/api';
import type { RealMatchDetailPayload } from '../types/cricket';
import { RealTeamBadge } from '../components/RealMatchCard';
import { LoadingState } from '../components/LoadingState';
import { ErrorBanner } from '../components/ErrorBanner';
import { EmptyState } from '../components/EmptyState';

export function RealMatchDetailPage() {
  const { id = '' } = useParams<{ id: string }>();

  const [payload, setPayload] = useState<RealMatchDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'scorecard' | 'bbb'>('scorecard');
  const [selectedInningIdx, setSelectedInningIdx] = useState(0);

  const loadDetail = useCallback(
    async (forceRefresh = false) => {
      if (!id) return;
      if (forceRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await api.getRealMatchDetail(id, forceRefresh);
        setPayload(res);
        setSelectedInningIdx((prev) =>
          res.scorecard.length > 0 ? Math.min(prev, res.scorecard.length - 1) : 0,
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load real match details.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id],
  );

  useEffect(() => {
    void loadDetail(false);
  }, [loadDetail]);

  // Poll strictly for LIVE real matches every 45s to stay gentle on provider API quota.
  useEffect(() => {
    if (!payload?.match || payload.match.category !== 'live') return;
    const timer = window.setInterval(() => {
      void loadDetail(false);
    }, 45_000);
    return () => window.clearInterval(timer);
  }, [payload?.match, loadDetail]);

  if (loading && !payload) {
    return (
      <div className="space-y-4">
        <Link
          to="/matches"
          className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.05em] text-[#929292] hover:text-[#F5F5F2]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          All matches
        </Link>
        <LoadingState label="Loading real match details" />
      </div>
    );
  }

  if (!payload?.configured) {
    return (
      <div className="space-y-4">
        <Link
          to="/matches"
          className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.05em] text-[#929292] hover:text-[#F5F5F2]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          All matches
        </Link>
        <EmptyState
          title="Real-time cricket API not configured"
          description={
            payload?.error ||
            'Add CRICKET_API_KEY to your backend .env file to view real match scorecards and ball-by-ball updates.'
          }
          icon={<KeyRound className="h-5 w-5 text-[#FF7438]" aria-hidden="true" />}
        />
      </div>
    );
  }

  const match = payload.match;
  const currentInning = payload.scorecard[selectedInningIdx] || null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#929292]">
        <Link
          to="/matches"
          className="inline-flex items-center gap-1.5 font-medium uppercase tracking-[0.05em] hover:text-[#F5F5F2]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          All matches
        </Link>

        <div className="flex items-center gap-3">
          {payload.lastUpdated && (
            <span className="tabular-nums">
              Provider: {payload.provider} · Updated{' '}
              {new Date(payload.lastUpdated).toLocaleTimeString()}
              {payload.stale ? ' (cached)' : ''}
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadDetail(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2C2C2C] bg-[#1C1C1C] px-2.5 py-1 text-xs font-medium text-[#F5F5F2] hover:border-[#3C3C3C] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {(error || payload.error) && (
        <ErrorBanner
          message={error || payload.error!}
          tone={payload.stale || payload.rateLimited ? 'warning' : 'error'}
          onRetry={() => void loadDetail(true)}
        />
      )}

      {!match ? (
        <EmptyState
          title="Real match unavailable"
          description="The cricket data provider did not return details for this match identifier."
        />
      ) : (
        <>
          <section
            aria-label="Real match scoreboard"
            className="overflow-hidden rounded-xl border border-[#2C2C2C] bg-[#1C1C1C]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2C2C2C] px-5 py-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.06em] text-[#929292]">
                  <span className="rounded border border-[#353535] bg-[#151515] px-1.5 py-0.5 text-[9px] font-bold text-[#F5F5F2]">
                    Real Data
                  </span>
                  <span>{match.competition}</span>
                  <span>·</span>
                  <span>{match.matchType}</span>
                  <span>·</span>
                  <span>{match.tournament}</span>
                </div>
                <h1 className="mt-1 text-lg font-bold tracking-tight text-[#F5F5F2]">
                  {match.name}
                </h1>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-[0.08em] ${
                  match.category === 'live'
                    ? 'border-[#593221] bg-[#281B15] text-[#FF7438]'
                    : 'border-[#2C2C2C] bg-[#242424] text-[#929292]'
                }`}
              >
                {match.category === 'live' && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#FF7438] animate-live-dot"
                    aria-hidden="true"
                  />
                )}
                {match.category}
              </span>
            </div>

            <div className="space-y-4 px-5 py-5">
              <div className="grid gap-3 sm:grid-cols-2">
                {match.teams.map((team, idx) => {
                  const score = match.scores.find((s) =>
                    s.inning.toLowerCase().includes(team.name.toLowerCase()),
                  );
                  return (
                    <div
                      key={`${team.name}-${idx}`}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[#2C2C2C] bg-[#151515] p-3.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <RealTeamBadge team={team} />
                        <span className="truncate text-sm font-semibold text-[#F5F5F2]">
                          {team.name}
                        </span>
                      </div>
                      {score ? (
                        <span className="shrink-0 text-xl font-bold text-[#F5F5F2] tabular-nums">
                          {score.runs}/{score.wickets}{' '}
                          <span className="text-xs font-normal text-[#929292]">
                            ({score.overs} ov)
                          </span>
                        </span>
                      ) : (
                        <span className="text-xs text-[#929292]">Yet to bat</span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <p className="border-l-2 border-[#FF7438] pl-3 font-medium text-[#F5F5F2]">
                  {match.statusText}
                </p>
                <span className="text-xs text-[#929292]">{match.venue}</span>
              </div>
            </div>
          </section>

          <div className="flex items-start gap-2.5 rounded-lg border border-[#2C2C2C] bg-[#1C1C1C] px-4 py-3 text-xs text-[#929292]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7438]" aria-hidden="true" />
            <span>
              This page shows external provider data only. Simulated demo predictions, leaderboard, and simulator controls remain isolated to the{' '}
              <Link to="/matches/demo" className="font-semibold text-[#FF7438] hover:underline">
                demo match
              </Link>
              .
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Real match sections"
            className="inline-flex rounded-lg border border-[#2C2C2C] bg-[#1C1C1C] p-1"
          >
            {(
              [
                ['scorecard', 'Scorecard'],
                ['bbb', 'Ball-by-ball'],
              ] as const
            ).map(([key, label]) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(key)}
                  className={`rounded-md px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FF7438] text-[#151515]'
                      : 'text-[#929292] hover:bg-[#242424] hover:text-[#F5F5F2]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {activeTab === 'scorecard' ? (
            payload.scorecard.length === 0 ? (
              <EmptyState
                title="Scorecard not available yet"
                description="Detailed batting and bowling tables appear once the provider publishes scorecard data for this match."
              />
            ) : (
              <div className="space-y-4">
                {payload.scorecard.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {payload.scorecard.map((inn, idx) => (
                      <button
                        key={`${inn.inning}-${idx}`}
                        type="button"
                        onClick={() => setSelectedInningIdx(idx)}
                        className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          selectedInningIdx === idx
                            ? 'border-[#FF7438] bg-[#281B15] text-[#FF7438]'
                            : 'border-[#2C2C2C] bg-[#1C1C1C] text-[#929292] hover:text-[#F5F5F2]'
                        }`}
                      >
                        {inn.inning}
                      </button>
                    ))}
                  </div>
                )}

                {currentInning && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#2C2C2C] bg-[#242424] px-4 py-3 text-sm text-[#F5F5F2]">
                      <h2 className="font-semibold">{currentInning.inning}</h2>
                      {currentInning.totalsText && (
                        <span className="font-bold tabular-nums">{currentInning.totalsText}</span>
                      )}
                    </div>

                    {currentInning.batting.length > 0 && (
                      <div className="overflow-x-auto rounded-lg border border-[#2C2C2C] bg-[#1C1C1C]">
                        <table className="w-full min-w-[460px] text-left text-sm">
                          <thead>
                            <tr className="border-b border-[#2C2C2C] bg-[#222222] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#929292]">
                              <th className="px-3.5 py-2.5">Batter</th>
                              <th className="px-2 py-2.5 text-right">R</th>
                              <th className="px-2 py-2.5 text-right">B</th>
                              <th className="px-2 py-2.5 text-right">4s</th>
                              <th className="px-2 py-2.5 text-right">6s</th>
                              <th className="px-3.5 py-2.5 text-right">SR</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#262626]">
                            {currentInning.batting.map((row, i) => (
                              <tr key={`${row.batter}-${i}`}>
                                <td className="px-3.5 py-2.5">
                                  <div className="font-medium text-[#F5F5F2]">{row.batter}</div>
                                  <div className="text-xs text-[#929292]">{row.dismissal}</div>
                                </td>
                                <td className="px-2 py-2.5 text-right font-bold tabular-nums">
                                  {row.runs}
                                </td>
                                <td className="px-2 py-2.5 text-right text-[#929292] tabular-nums">
                                  {row.balls}
                                </td>
                                <td className="px-2 py-2.5 text-right text-[#929292] tabular-nums">
                                  {row.fours}
                                </td>
                                <td className="px-2 py-2.5 text-right text-[#929292] tabular-nums">
                                  {row.sixes}
                                </td>
                                <td className="px-3.5 py-2.5 text-right text-[#929292] tabular-nums">
                                  {row.strikeRate.toFixed(1)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          {currentInning.extrasText && (
                            <tfoot>
                              <tr className="border-t border-[#2C2C2C] bg-[#181818] text-xs text-[#929292]">
                                <td className="px-3.5 py-2.5" colSpan={6}>
                                  <strong className="text-[#F5F5F2]">Extras:</strong>{' '}
                                  <span className="tabular-nums">{currentInning.extrasText}</span>
                                </td>
                              </tr>
                            </tfoot>
                          )}
                        </table>
                      </div>
                    )}

                    {currentInning.bowling.length > 0 && (
                      <div className="overflow-x-auto rounded-lg border border-[#2C2C2C] bg-[#1C1C1C]">
                        <table className="w-full min-w-[420px] text-left text-sm">
                          <thead>
                            <tr className="border-b border-[#2C2C2C] bg-[#222222] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#929292]">
                              <th className="px-3.5 py-2.5">Bowler</th>
                              <th className="px-2 py-2.5 text-right">O</th>
                              <th className="px-2 py-2.5 text-right">M</th>
                              <th className="px-2 py-2.5 text-right">R</th>
                              <th className="px-2 py-2.5 text-right">W</th>
                              <th className="px-3.5 py-2.5 text-right">Econ</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#262626]">
                            {currentInning.bowling.map((row, i) => (
                              <tr key={`${row.bowler}-${i}`}>
                                <td className="px-3.5 py-2.5 font-medium text-[#F5F5F2]">
                                  {row.bowler}
                                </td>
                                <td className="px-2 py-2.5 text-right text-[#929292] tabular-nums">
                                  {row.overs}
                                </td>
                                <td className="px-2 py-2.5 text-right text-[#929292] tabular-nums">
                                  {row.maidens}
                                </td>
                                <td className="px-2 py-2.5 text-right text-[#929292] tabular-nums">
                                  {row.runs}
                                </td>
                                <td className="px-2 py-2.5 text-right font-bold tabular-nums">
                                  {row.wickets}
                                </td>
                                <td className="px-3.5 py-2.5 text-right text-[#929292] tabular-nums">
                                  {row.economy.toFixed(2)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          ) : payload.balls.length === 0 ? (
            <EmptyState
              title="Ball-by-ball commentary unavailable"
              description="The configured provider did not return ball-by-ball records for this fixture. Real score updates still appear in the scorecard."
              icon={<Radio className="h-5 w-5" aria-hidden="true" />}
            />
          ) : (
            <div className="space-y-2">
              {payload.balls.map((ball) => (
                <article
                  key={ball.id}
                  className="rounded-lg border border-[#2C2C2C] bg-[#1C1C1C] px-4 py-3 text-sm"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-[#929292]">
                    <span className="font-semibold text-[#F5F5F2] tabular-nums">
                      {ball.over ? `Over ${ball.over}` : ball.inning || 'Delivery'}
                    </span>
                    {ball.runs && (
                      <span className="rounded bg-[#242424] px-1.5 py-0.5 font-bold text-[#FF7438] tabular-nums">
                        {ball.runs}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[#E2E2DD]">{ball.description}</p>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
