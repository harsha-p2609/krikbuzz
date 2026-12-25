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

  const scoreKey = active ? `${active.innings}-${active.runs}-${active.wickets}` : '0-0-0';

  return (
    <section
      aria-label="Live scoreboard"
      className="overflow-hidden rounded-xl border border-[#2C2C2C] bg-[#1C1C1C] text-[#F5F5F2]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2C2C2C] px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.06em] text-[#929292]">
            <span className="font-semibold text-[#F5F5F2]">{match.series}</span>
            <span className="text-[#3C3C3C]" aria-hidden="true">/</span>
            <span>{match.format}</span>
            <span className="text-[#3C3C3C]" aria-hidden="true">/</span>
            <span>{match.venue}</span>
          </div>
          <h1 className="mt-1 truncate text-base font-semibold tracking-tight text-[#F5F5F2] sm:text-lg">
            {match.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ConnectionBadge
            state={connectionState}
            lastSeq={state.lastSeq}
            onReplay={onReplay}
          />
          {notificationsSupported && (
            <button
              type="button"
              onClick={onToggleWicketAlerts}
              aria-pressed={wicketAlertsEnabled}
              aria-label={wicketAlertsEnabled ? 'Disable wicket alerts' : 'Enable wicket alerts'}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                wicketAlertsEnabled
                  ? 'border-[#593221] bg-[#281B15] text-[#FF7939]'
                  : 'border-[#2C2C2C] bg-[#242424] text-[#929292] hover:border-[#3C3C3C] hover:text-[#F5F5F2]'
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

      <div className="grid gap-6 px-4 py-5 sm:px-6 md:grid-cols-[1.35fr_1fr] md:items-center">
        <div>
          <div className="flex items-start gap-4">
            <TeamCrest code={battingTeamInfo.code} color={battingTeamInfo.color} />
            <div className="min-w-0">
              <div className="text-xs font-semibold uppercase tracking-[0.08em] text-[#929292]">
                {battingTeamInfo.name}
              </div>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
                <span
                  key={scoreKey}
                  className="animate-score-bump text-4xl font-bold leading-none tracking-[-0.03em] text-[#F5F5F2] tabular-nums sm:text-5xl md:text-[56px]"
                  aria-live="polite"
                >
                  {active ? `${active.runs}/${active.wickets}` : '0/0'}
                </span>
                <span className="text-lg font-medium text-[#929292] tabular-nums sm:text-xl">
                  {active ? active.overs : '0.0'}{' '}
                  <span className="text-sm text-[#6E6E6E]">/ {match.oversLimit} ov</span>
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#929292] tabular-nums">
                <span>
                  CRR{' '}
                  <strong className="ml-1 font-semibold text-[#F5F5F2]">
                    {active ? active.runRate.toFixed(2) : '0.00'}
                  </strong>
                </span>
                {state.requiredRunRate !== null && !state.resultText && (
                  <span>
                    RRR{' '}
                    <strong className="ml-1 font-semibold text-[#FF7939]">
                      {state.requiredRunRate.toFixed(2)}
                    </strong>
                  </span>
                )}
                {state.target !== null && (
                  <span>
                    Target{' '}
                    <strong className="ml-1 font-semibold text-[#F5F5F2]">
                      {state.target}
                    </strong>
                  </span>
                )}
                {state.innings2 && firstInningsScore && (
                  <span className="text-[#929292]">1st: {firstInningsScore}</span>
                )}
              </div>
            </div>
          </div>

          <p className="mt-4 border-l-2 border-[#FF7939] pl-3 text-sm font-medium text-[#F5F5F2]">
            {state.resultText
              ? state.resultText
              : state.runsRequired !== null && state.ballsRemaining !== null
                ? `${battingTeamInfo.code} need ${state.runsRequired} run${state.runsRequired === 1 ? '' : 's'} from ${state.ballsRemaining} ball${state.ballsRemaining === 1 ? '' : 's'}`
                : match.toss || `${battingTeamInfo.name} batting against ${bowlingTeamInfo.name}`}
          </p>
        </div>

        <div className="space-y-2.5 rounded-lg border border-[#2C2C2C] bg-[#151515] p-4 text-sm">
          {active?.striker ? (
            <div className="flex items-center justify-between gap-2 tabular-nums">
              <span className="truncate font-semibold text-[#F5F5F2]">
                {active.striker.name}
                <span className="ml-1 text-[#FF7939]">*</span>
              </span>
              <span className="shrink-0 text-[#929292]">
                <strong className="font-bold text-[#F5F5F2]">{active.striker.runs}</strong>{' '}
                <span className="text-xs">({active.striker.balls})</span>
              </span>
            </div>
          ) : (
            <div className="text-xs text-[#929292]">Waiting for opening batter</div>
          )}

          {active?.nonStriker && (
            <div className="flex items-center justify-between gap-2 tabular-nums">
              <span className="truncate text-[#C8C8C4]">{active.nonStriker.name}</span>
              <span className="shrink-0 text-[#929292]">
                <strong className="font-semibold text-[#F5F5F2]">{active.nonStriker.runs}</strong>{' '}
                <span className="text-xs">({active.nonStriker.balls})</span>
              </span>
            </div>
          )}

          {active?.currentBowler && (
            <div className="flex items-center justify-between gap-2 border-t border-[#2C2C2C] pt-2.5 text-xs tabular-nums">
              <span className="truncate uppercase tracking-[0.05em] text-[#929292]">
                Bowling{' '}
                <span className="ml-1 normal-case tracking-normal font-medium text-[#F5F5F2]">
                  {active.currentBowler.name}
                </span>
              </span>
              <span className="shrink-0 text-[#929292]">
                <strong className="font-semibold text-[#F5F5F2]">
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
