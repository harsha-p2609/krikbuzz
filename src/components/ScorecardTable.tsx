import { useState } from 'react';
import type { ComputedMatchState, InningsState } from '../types/cricket';
import { EmptyState } from './EmptyState';

interface ScorecardTableProps {
  state: ComputedMatchState;
}

function InningsBlock({ innings }: { innings: InningsState }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-[#2C2C2C] bg-[#242424] px-4 py-3 text-[#F5F5F2]">
        <h3 className="text-xs font-semibold uppercase tracking-[0.08em]">
          {innings.battingTeam} Innings {innings.innings}
        </h3>
        <span className="text-sm font-bold tabular-nums">
          {innings.runs}/{innings.wickets}{' '}
          <span className="text-xs font-medium text-[#929292]">
            ({innings.overs} ov, RR {innings.runRate.toFixed(2)})
          </span>
        </span>
      </div>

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
            {innings.batters.map((batter) => (
              <tr key={batter.name} className="transition-colors hover:bg-[#222222]">
                <td className="px-3.5 py-2.5">
                  <div className="font-medium text-[#F5F5F2]">
                    {batter.name}
                    {batter.isStriker ? <span className="ml-0.5 text-[#FF7939]">*</span> : ''}
                  </div>
                  <div className="text-xs text-[#929292]">{batter.dismissal}</div>
                </td>
                <td className="px-2 py-2.5 text-right font-bold text-[#F5F5F2] tabular-nums">
                  {batter.runs}
                </td>
                <td className="px-2 py-2.5 text-right text-[#929292] tabular-nums">
                  {batter.balls}
                </td>
                <td className="px-2 py-2.5 text-right text-[#929292] tabular-nums">
                  {batter.fours}
                </td>
                <td className="px-2 py-2.5 text-right text-[#929292] tabular-nums">
                  {batter.sixes}
                </td>
                <td className="px-3.5 py-2.5 text-right text-[#929292] tabular-nums">
                  {batter.strikeRate.toFixed(1)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-[#2C2C2C] bg-[#181818] text-xs text-[#929292]">
              <td className="px-3.5 py-2.5" colSpan={6}>
                <strong className="font-semibold uppercase tracking-[0.04em] text-[#F5F5F2]">
                  Extras:
                </strong>{' '}
                <span className="tabular-nums">
                  {innings.extras.total} (wd {innings.extras.wides}, nb {innings.extras.noballs}, b{' '}
                  {innings.extras.byes}, lb {innings.extras.legbyes})
                </span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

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
            {innings.bowlers.map((bowler) => (
              <tr key={bowler.name} className="transition-colors hover:bg-[#222222]">
                <td className="px-3.5 py-2.5 font-medium text-[#F5F5F2]">{bowler.name}</td>
                <td className="px-2 py-2.5 text-right text-[#929292] tabular-nums">
                  {bowler.overs}
                </td>
                <td className="px-2 py-2.5 text-right text-[#929292] tabular-nums">
                  {bowler.maidens}
                </td>
                <td className="px-2 py-2.5 text-right text-[#929292] tabular-nums">
                  {bowler.runsConceded}
                </td>
                <td className="px-2 py-2.5 text-right font-bold text-[#F5F5F2] tabular-nums">
                  {bowler.wickets}
                </td>
                <td className="px-3.5 py-2.5 text-right text-[#929292] tabular-nums">
                  {bowler.economy.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {innings.fallOfWickets.length > 0 && (
        <div className="rounded-lg border border-[#2C2C2C] bg-[#1C1C1C] p-3.5">
          <h4 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#929292]">
            Fall of wickets
          </h4>
          <p className="mt-1.5 text-xs leading-relaxed text-[#E2E2DD] tabular-nums">
            {innings.fallOfWickets
              .map((f) => `${f.wicketNumber}-${f.runs} (${f.batter}, ${f.overs})`)
              .join('  ·  ')}
          </p>
        </div>
      )}
    </div>
  );
}

export function ScorecardTable({ state }: ScorecardTableProps) {
  const [selectedInnings, setSelectedInnings] = useState<1 | 2 | null>(null);

  if (!state.innings1 && !state.innings2) {
    return (
      <EmptyState
        title="Scorecard not started"
        description="Batting and bowling figures appear once the first ball is recorded."
      />
    );
  }

  const effectiveInnings: 1 | 2 =
    selectedInnings === 1 && state.innings1
      ? 1
      : selectedInnings === 2 && state.innings2
        ? 2
        : state.innings2
          ? 2
          : 1;

  const showing =
    effectiveInnings === 2 && state.innings2
      ? state.innings2
      : state.innings1 || state.innings2!;

  return (
    <div className="space-y-4">
      {state.innings1 && state.innings2 && (
        <div
          className="inline-flex rounded-md border border-[#2C2C2C] bg-[#1C1C1C] p-1"
          role="tablist"
          aria-label="Select innings"
        >
          {[state.innings1, state.innings2].map((inn) => {
            const active = showing.innings === inn.innings;
            return (
              <button
                key={inn.innings}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedInnings(inn.innings)}
                className={`rounded px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#FF7939] text-[#151515]'
                    : 'text-[#929292] hover:bg-[#242424] hover:text-[#F5F5F2]'
                }`}
              >
                {inn.battingTeam} {inn.runs}/{inn.wickets}
              </button>
            );
          })}
        </div>
      )}

      <InningsBlock innings={showing} />
    </div>
  );
}
