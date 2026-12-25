import { BarChart3 } from 'lucide-react';
import type { BallEvent, InningsState } from '../types/cricket';

interface OverRunsChartProps {
  balls: BallEvent[];
  activeInnings: InningsState | null;
  oversLimit: number;
}

interface OverPoint {
  over: number;
  runs: number;
  wickets: number;
  isActive: boolean;
  hasData: boolean;
}

export function OverRunsChart({ balls, activeInnings, oversLimit }: OverRunsChartProps) {
  if (!activeInnings) return null;

  const inningsBalls = balls.filter((b) => b.innings === activeInnings.innings);
  if (inningsBalls.length === 0) return null;

  const points: OverPoint[] = [];
  for (let over = 1; over <= oversLimit; over += 1) {
    const overBalls = inningsBalls.filter((b) => b.over === over);
    const runs = overBalls.reduce((sum, b) => sum + b.totalRuns, 0);
    const wickets = overBalls.filter((b) => b.isWicket).length;
    points.push({
      over,
      runs,
      wickets,
      isActive: !activeInnings.isComplete && over === activeInnings.currentOverNumber && overBalls.length > 0,
      hasData: overBalls.length > 0,
    });
  }

  const maxRuns = Math.max(12, ...points.map((p) => p.runs));

  return (
    <section
      aria-label="Runs per over chart"
      className="rounded-lg border border-[#2C2C2C] bg-[#1C1C1C] px-4 py-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#929292]">
          <BarChart3 className="h-3.5 w-3.5 text-[#FF7939]" aria-hidden="true" />
          <span>Runs Per Over · {activeInnings.battingTeam}</span>
        </h2>
        <div className="flex items-center gap-3 text-[10px] uppercase tracking-[0.06em] text-[#929292]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-[#FF7939]" aria-hidden="true" />
            Current
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-[#4A4A4A]" aria-hidden="true" />
            Completed
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#EF4444]" aria-hidden="true" />
            Wicket
          </span>
        </div>
      </div>

      <div className="mt-3 grid gap-2" style={{ gridTemplateColumns: `repeat(${oversLimit}, minmax(0, 1fr))` }}>
        {points.map((p) => {
          const heightPct = p.hasData ? Math.max(12, Math.round((p.runs / maxRuns) * 100)) : 4;
          return (
            <div
              key={p.over}
              className="flex flex-col items-center gap-1.5"
              title={
                p.hasData
                  ? `Over ${p.over}: ${p.runs} run${p.runs === 1 ? '' : 's'}${p.wickets > 0 ? `, ${p.wickets} wicket${p.wickets === 1 ? '' : 's'}` : ''}`
                  : `Over ${p.over}: upcoming`
              }
            >
              <div className="relative flex h-16 w-full max-w-[44px] flex-col items-center justify-end rounded-sm bg-[#151515] px-1 pt-2">
                {p.hasData && (
                  <span className="mb-1 text-[10px] font-semibold leading-none text-white tabular-nums">
                    {p.runs}
                  </span>
                )}
                {p.wickets > 0 && (
                  <span
                    className="mb-1 flex items-center gap-0.5"
                    aria-label={`${p.wickets} wicket${p.wickets === 1 ? '' : 's'}`}
                  >
                    {Array.from({ length: Math.min(p.wickets, 3) }).map((_, i) => (
                      <span
                        key={i}
                        className="h-1.5 w-1.5 rounded-full bg-[#EF4444]"
                        aria-hidden="true"
                      />
                    ))}
                  </span>
                )}
                <div
                  className={`w-full rounded-t-xs transition-all duration-300 ${
                    !p.hasData
                      ? 'bg-[#2C2C2C]'
                      : p.isActive
                        ? 'bg-[#FF7939]'
                        : 'bg-[#4A4A4A]'
                  }`}
                  style={{ height: `${Math.min(72, heightPct)}%` }}
                />
              </div>
              <span
                className={`text-[10px] font-medium tabular-nums ${
                  p.isActive ? 'text-[#FF7939]' : 'text-[#929292]'
                }`}
              >
                O{p.over}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
