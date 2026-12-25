import type { BallEvent, InningsState } from '../types/cricket';
import { getBallBadgeLabel } from '../lib/cricketMath';

interface ThisOverStripProps {
  innings: InningsState | null;
  allBalls: BallEvent[];
}

export function ballBadgeClass(ball: BallEvent): string {
  if (ball.isWicket) return 'bg-[#EF4444] text-[#151515] border-[#EF4444] font-bold';
  if (ball.runsOffBat === 6) return 'bg-[#FF7939] text-[#151515] border-[#FF7939] font-bold';
  if (ball.runsOffBat === 4) return 'bg-[#F5F5F2] text-[#151515] border-[#F5F5F2] font-bold';
  if (ball.extraType) return 'bg-[#242424] text-[#F5F5F2] border-[#3C3C3C]';
  if (ball.totalRuns === 0) return 'bg-[#151515] text-[#929292] border-[#2C2C2C]';
  return 'bg-[#242424] text-[#F5F5F2] border-[#383838]';
}

export function ThisOverStrip({ innings, allBalls }: ThisOverStripProps) {
  if (!innings) return null;

  let displayedOver = innings.currentOverNumber;
  let displayedBalls = innings.currentOverBalls;

  if (displayedBalls.length === 0 && displayedOver > 1) {
    displayedOver = displayedOver - 1;
    displayedBalls = allBalls.filter(
      (b) => b.innings === innings.innings && b.over === displayedOver,
    );
  }

  const overTotal = displayedBalls.reduce((sum, b) => sum + b.totalRuns, 0);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#2C2C2C] bg-[#1C1C1C] px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#929292]">
          Over {displayedOver}
        </span>
        <div
          className="flex flex-wrap items-center gap-1.5"
          aria-label={`Deliveries in over ${displayedOver}`}
        >
          {displayedBalls.length === 0 ? (
            <span className="text-xs text-[#929292]">Waiting for first delivery</span>
          ) : (
            displayedBalls.map((ball, idx) => {
              const isLatestInOver =
                idx === displayedBalls.length - 1 &&
                allBalls.length > 0 &&
                ball.seq === allBalls[allBalls.length - 1].seq;
              return (
                <span
                  key={ball.seq}
                  className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full border px-1.5 text-xs font-semibold tabular-nums transition-transform ${
                    isLatestInOver ? 'animate-feed-in ring-2 ring-[#FF7939]/65 ring-offset-1 ring-offset-[#1C1C1C]' : ''
                  } ${ballBadgeClass(ball)}`}
                  title={`Seq ${ball.seq}: ${ball.commentary || `${ball.batter} off ${ball.bowler}`}`}
                >
                  {getBallBadgeLabel(ball)}
                </span>
              );
            })
          )}
        </div>
      </div>

      <span className="text-xs font-medium text-[#929292] tabular-nums">
        This over{' '}
        <strong className="ml-1 font-bold text-[#F5F5F2]">{overTotal}</strong>{' '}
        run{overTotal === 1 ? '' : 's'}
      </span>
    </div>
  );
}
