import type { BallEvent, InningsState } from '../types/cricket';
import { getBallBadgeLabel } from '../lib/cricketMath';

interface ThisOverStripProps {
  innings: InningsState | null;
  allBalls: BallEvent[];
}

export function ballBadgeClass(ball: BallEvent): string {
  if (ball.isWicket) return 'bg-[#B91C1C] text-white border-[#991B1B]';
  if (ball.runsOffBat === 6) return 'bg-[#B45309] text-white border-[#92400E]';
  if (ball.runsOffBat === 4) return 'bg-[#0B6E4F] text-white border-[#09573F]';
  if (ball.extraType) return 'bg-[#ECEFEA] text-[#111815] border-[#CBD1C7]';
  if (ball.totalRuns === 0) return 'bg-white text-[#4B5550] border-[#D5DAD2]';
  return 'bg-[#E6F3EE] text-[#0B6E4F] border-[#B6DDD0]';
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
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E5E0] bg-white px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-[#4B5550]">
          Over {displayedOver}
        </span>
        <div className="flex flex-wrap items-center gap-1.5" aria-label={`Deliveries in over ${displayedOver}`}>
          {displayedBalls.length === 0 ? (
            <span className="text-xs text-[#4B5550]">Waiting for first delivery</span>
          ) : (
            displayedBalls.map((ball) => (
              <span
                key={ball.seq}
                className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full border px-1.5 text-xs font-semibold tabular-nums ${ballBadgeClass(ball)}`}
                title={`Seq ${ball.seq}: ${ball.commentary || `${ball.batter} off ${ball.bowler}`}`}
              >
                {getBallBadgeLabel(ball)}
              </span>
            ))
          )}
        </div>
      </div>

      <span className="text-xs font-medium text-[#4B5550] tabular-nums">
        This over: <strong className="font-semibold text-[#111815]">{overTotal}</strong> run{overTotal === 1 ? '' : 's'}
      </span>
    </div>
  );
}
