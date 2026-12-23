import { Radio } from 'lucide-react';
import type { BallEvent } from '../types/cricket';
import { getBallBadgeLabel } from '../lib/cricketMath';
import { ballBadgeClass } from './ThisOverStrip';
import { EmptyState } from './EmptyState';

interface BallFeedProps {
  balls: BallEvent[];
}

export function BallFeed({ balls }: BallFeedProps) {
  if (balls.length === 0) {
    return (
      <EmptyState
        title="No deliveries yet"
        description="As soon as the first ball is bowled, every delivery and one-line commentary update appears here in order."
        icon={<Radio className="h-5 w-5" aria-hidden="true" />}
      />
    );
  }

  const ordered = [...balls].sort((a, b) => b.seq - a.seq);

  return (
    <div className="space-y-2.5" aria-label="Ball by ball commentary feed">
      {ordered.map((ball, index) => {
        const prev = index > 0 ? ordered[index - 1] : null;
        const showOverBreak =
          prev && (prev.innings !== ball.innings || prev.over !== ball.over);
        const overRuns = showOverBreak
          ? balls
              .filter((b) => b.innings === ball.innings && b.over === ball.over)
              .reduce((sum, b) => sum + b.totalRuns, 0)
          : 0;
        const overWickets = showOverBreak
          ? balls.filter(
              (b) => b.innings === ball.innings && b.over === ball.over && b.isWicket,
            ).length
          : 0;

        return (
          <div key={ball.seq} className="space-y-2.5">
            {showOverBreak && (
              <div className="flex items-center justify-between rounded-md bg-[#ECEFEA] px-3.5 py-2 text-xs font-semibold text-[#111815] tabular-nums">
                <span>
                  End of Over {ball.over} ({ball.battingTeam}, Innings {ball.innings})
                </span>
                <span>
                  {overRuns} run{overRuns === 1 ? '' : 's'}
                  {overWickets > 0 ? `, ${overWickets} wicket${overWickets === 1 ? '' : 's'}` : ''}
                </span>
              </div>
            )}

            <article
              className={`rounded-lg border bg-white p-3.5 transition-colors ${
                ball.isWicket
                  ? 'border-red-200 bg-red-50/40'
                  : ball.runsOffBat === 6
                    ? 'border-amber-200 bg-amber-50/30'
                    : ball.runsOffBat === 4
                      ? 'border-[#B6DDD0] bg-[#E6F3EE]/35'
                      : 'border-[#E2E5E0]'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="flex shrink-0 flex-col items-center gap-1 pt-0.5">
                  <span className="text-xs font-semibold text-[#4B5550] tabular-nums">
                    {ball.over - 1}.{ball.ballInOver}
                  </span>
                  <span
                    className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full border px-1.5 text-xs font-bold tabular-nums ${ballBadgeClass(ball)}`}
                  >
                    {getBallBadgeLabel(ball)}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#111815]">
                      {ball.bowler} to {ball.batter}
                    </p>
                    <span className="text-[11px] text-[#6B746F] tabular-nums">
                      seq {ball.seq}
                    </span>
                  </div>

                  <p className="mt-1 text-sm leading-relaxed text-[#1F2723]">
                    {ball.commentary ? (
                      ball.commentary
                    ) : (
                      <span className="text-[#6B746F]">
                        {ball.isWicket
                          ? `Wicket: ${ball.dismissedBatter || ball.batter} (${ball.wicketType || 'out'}). Generating commentary.`
                          : `${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'} on this delivery. Generating commentary.`}
                      </span>
                    )}
                  </p>
                </div>
              </div>
            </article>
          </div>
        );
      })}
    </div>
  );
}
