import { useState } from 'react';
import type { ComputedMatchState, InningsState } from '../types/cricket';
import { EmptyState } from './EmptyState';

interface ScorecardTableProps {
  state: ComputedMatchState;
}

function InningsBlock({ innings }: { innings: InningsState }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-[#111815] px-4 py-3 text-white">
        <h3 className="text-sm font-semibold">
          {innings.battingTeam} Innings {innings.innings}
        </h3>
        <span className="text-sm font-bold tabular-nums">
          {innings.runs}/{innings.wickets} ({innings.overs} ov, RR {innings.runRate.toFixed(2)})
        </span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-[#E2E5E0] bg-white">
        <table className="w-full min-w-[460px] text-left text-sm">
          <thead>
            <tr className="border-b border-[#E2E5E0] bg-[#F6F7F5] text-xs font-semibold text-[#4B5550]">
              <th className="px-3.5 py-2.5">Batter</th>
              <th className="px-2 py-2.5 text-right">R</th>
              <th className="px-2 py-2.5 text-right">B</th>
              <th className="px-2 py-2.5 text-right">4s</th>
              <th className="px-2 py-2.5 text-right">6s</th>
              <th className="px-3.5 py-2.5 text-right">SR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECEFEA]">
            {innings.batters.map((batter) => (
              <tr key={batter.name}>
                <td className="px-3.5 py-2.5">
                  <div className="font-medium text-[#111815]">
                    {batter.name}
                    {batter.isStriker ? '*' : ''}
                  </div>
                  <div className="text-xs text-[#6B746F]">{batter.dismissal}</div>
                </td>
                <td className="px-2 py-2.5 text-right font-semibold tabular-nums">
                  {batter.runs}
                </td>
                <td className="px-2 py-2.5 text-right text-[#4B5550] tabular-nums">
                  {batter.balls}
                </td>
                <td className="px-2 py-2.5 text-right text-[#4B5550] tabular-nums">
                  {batter.fours}
                </td>
                <td className="px-2 py-2.5 text-right text-[#4B5550] tabular-nums">
                  {batter.sixes}
                </td>
                <td className="px-3.5 py-2.5 text-right text-[#4B5550] tabular-nums">
                  {batter.strikeRate.toFixed(1)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-[#E2E5E0] bg-[#FAFBF9] text-xs text-[#4B5550]">
              <td className="px-3.5 py-2.5" colSpan={6}>
                <strong className="font-semibold text-[#111815]">Extras:</strong>{' '}
                <span className="tabular-nums">
                  {innings.extras.total} (wd {innings.extras.wides}, nb {innings.extras.noballs}, b{' '}
                  {innings.extras.byes}, lb {innings.extras.legbyes})
                </span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="overflow-x-auto rounded-lg border border-[#E2E5E0] bg-white">
        <table className="w-full min-w-[420px] text-left text-sm">
          <thead>
            <tr className="border-b border-[#E2E5E0] bg-[#F6F7F5] text-xs font-semibold text-[#4B5550]">
              <th className="px-3.5 py-2.5">Bowler</th>
              <th className="px-2 py-2.5 text-right">O</th>
              <th className="px-2 py-2.5 text-right">M</th>
              <th className="px-2 py-2.5 text-right">R</th>
              <th className="px-2 py-2.5 text-right">W</th>
              <th className="px-3.5 py-2.5 text-right">Econ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECEFEA]">
            {innings.bowlers.map((bowler) => (
              <tr key={bowler.name}>
                <td className="px-3.5 py-2.5 font-medium text-[#111815]">{bowler.name}</td>
                <td className="px-2 py-2.5 text-right text-[#4B5550] tabular-nums">
                  {bowler.overs}
                </td>
                <td className="px-2 py-2.5 text-right text-[#4B5550] tabular-nums">
                  {bowler.maidens}
                </td>
                <td className="px-2 py-2.5 text-right text-[#4B5550] tabular-nums">
                  {bowler.runsConceded}
                </td>
                <td className="px-2 py-2.5 text-right font-semibold tabular-nums">
                  {bowler.wickets}
                </td>
                <td className="px-3.5 py-2.5 text-right text-[#4B5550] tabular-nums">
                  {bowler.economy.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {innings.fallOfWickets.length > 0 && (
        <div className="rounded-lg border border-[#E2E5E0] bg-white p-3.5">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-[#4B5550]">
            Fall of wickets
          </h4>
          <p className="mt-1.5 text-xs leading-relaxed text-[#1F2723] tabular-nums">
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
        <div className="inline-flex rounded-md border border-[#E2E5E0] bg-white p-1" role="tablist" aria-label="Select innings">
          {[state.innings1, state.innings2].map((inn) => {
            const active = showing.innings === inn.innings;
            return (
              <button
                key={inn.innings}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedInnings(inn.innings)}
                className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0B6E4F] text-white'
                    : 'text-[#4B5550] hover:bg-[#F1F3EF] hover:text-[#111815]'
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
