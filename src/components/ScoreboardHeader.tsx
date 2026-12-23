import { Bell, BellOff } from 'lucide-react';
import type { ComputedMatchState, ConnectionState, MatchSummary } from '../types/cricket';
import { ConnectionBadge } from './ConnectionBadge';
import { TeamCrest } from './TeamCrest';

interface ScoreboardHeaderProps {
  match: MatchSummary;
  state: ComputedMatchState;
  connectionState: ConnectionState;
  wicketAlertsEnabled: boolean;
  notificationsSupported: boolean;
  onToggleWicketAlerts: () => void;
  onReplay: () => void;
}

export function ScoreboardHeader({
  match,
  state,
  connectionState,
  wicketAlertsEnabled,
  notificationsSupported,
  onToggleWicketAlerts,
  onReplay,
}: ScoreboardHeaderProps) {
  const active = state.activeInnings;
  const battingTeamInfo = active
    ? active.battingTeam === match.teamA.code
      ? match.teamA
      : match.teamB
    : match.teamA;
  const bowlingTeamInfo = active
    ? active.bowlingTeam === match.teamA.code
      ? match.teamA
      : match.teamB
    : match.teamB;

  const firstInningsScore = state.innings1
    ? `${state.innings1.battingTeam} ${state.innings1.runs}/${state.innings1.wickets} (${state.innings1.overs})`
    : null;

  return (
    <section
      aria-label="Live scoreboard"
      className="overflow-hidden rounded-xl border border-[#1E2B24] bg-[#111815] text-white"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-300">
            <span className="font-medium text-white">{match.series}</span>
            <span aria-hidden="true">·</span>
            <span>{match.format}</span>
            <span aria-hidden="true">·</span>
            <span>{match.venue}</span>
          </div>
          <h1 className="mt-0.5 truncate text-base font-bold tracking-tight sm:text-lg">
            {match.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ConnectionBadge
            state={connectionState}
            lastSeq={state.lastSeq}
            dark
            onReplay={onReplay}
          />
          {notificationsSupported && (
            <button
              type="button"
              onClick={onToggleWicketAlerts}
              aria-pressed={wicketAlertsEnabled}
              aria-label={wicketAlertsEnabled ? 'Disable wicket alerts' : 'Enable wicket alerts'}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                wicketAlertsEnabled
                  ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                  : 'border-white/20 text-neutral-200 hover:bg-white/10'
              }`}
            >
              {wicketAlertsEnabled ? (
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {wicketAlertsEnabled ? 'Alerts on' : 'Wicket alerts'}
              </span>
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-5 px-4 py-4 sm:px-5 md:grid-cols-[1.2fr_1fr] md:items-center">
        <div>
          <div className="flex items-center gap-3">
            <TeamCrest code={battingTeamInfo.code} color={battingTeamInfo.color} />
            <div>
              <div className="flex items-baseline gap-3">
                <span className="text-sm font-semibold uppercase tracking-wide text-neutral-300">
                  {battingTeamInfo.code}
                </span>
                <span
                  className="text-3xl font-bold tracking-tight tabular-nums sm:text-4xl"
                  aria-live="polite"
                >
                  {active ? `${active.runs}/${active.wickets}` : '0/0'}
                </span>
                <span className="text-base font-medium text-neutral-300 tabular-nums sm:text-lg">
                  ({active ? active.overs : '0.0'} / {match.oversLimit})
                </span>
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-300 tabular-nums">
                <span>
                  CRR <strong className="font-semibold text-white">{active ? active.runRate.toFixed(2) : '0.00'}</strong>
                </span>
                {state.requiredRunRate !== null && !state.resultText && (
                  <span>
                    RRR <strong className="font-semibold text-white">{state.requiredRunRate.toFixed(2)}</strong>
                  </span>
                )}
                {state.target !== null && (
                  <span>
                    Target <strong className="font-semibold text-white">{state.target}</strong>
                  </span>
                )}
                {state.innings2 && firstInningsScore && (
                  <span>1st: {firstInningsScore}</span>
                )}
              </div>
            </div>
          </div>

          <p className="mt-3 text-sm text-emerald-300">
            {state.resultText
              ? state.resultText
              : state.runsRequired !== null && state.ballsRemaining !== null
                ? `${battingTeamInfo.code} need ${state.runsRequired} run${state.runsRequired === 1 ? '' : 's'} in ${state.ballsRemaining} ball${state.ballsRemaining === 1 ? '' : 's'}`
                : match.toss || `${battingTeamInfo.name} batting against ${bowlingTeamInfo.name}`}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 rounded-lg border border-white/10 bg-white/[0.04] p-3 text-xs sm:text-sm">
          {active?.striker ? (
            <div className="flex items-center justify-between gap-2 tabular-nums">
              <span className="truncate font-medium text-white">
                {active.striker.name}*
              </span>
              <span className="shrink-0 text-neutral-300">
                <strong className="font-semibold text-white">{active.striker.runs}</strong> ({active.striker.balls})
              </span>
            </div>
          ) : (
            <div className="text-neutral-400">Waiting for opening batter</div>
          )}

          {active?.nonStriker && (
            <div className="flex items-center justify-between gap-2 tabular-nums">
              <span className="truncate text-neutral-200">{active.nonStriker.name}</span>
              <span className="shrink-0 text-neutral-300">
                <strong className="font-semibold text-neutral-100">{active.nonStriker.runs}</strong> ({active.nonStriker.balls})
              </span>
            </div>
          )}

          {active?.currentBowler && (
            <div className="mt-1 flex items-center justify-between gap-2 border-t border-white/10 pt-2 tabular-nums">
              <span className="truncate text-neutral-300">
                Bowl: <span className="text-white">{active.currentBowler.name}</span>
              </span>
              <span className="shrink-0 text-neutral-300">
                <strong className="font-semibold text-white">
                  {active.currentBowler.wickets}/{active.currentBowler.runsConceded}
                </strong>{' '}
                ({active.currentBowler.overs})
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
