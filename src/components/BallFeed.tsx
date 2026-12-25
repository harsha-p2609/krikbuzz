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
        const isLatest = index === 0;

        return (
          <div key={ball.seq} className="space-y-2.5">
            {showOverBreak && (
              <div className="flex items-center justify-between rounded-md border border-[#2C2C2C] bg-[#242424] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#F5F5F2] tabular-nums">
                <span>
                  End of Over {ball.over} ({ball.battingTeam}, Inn {ball.innings})
                </span>
                <span className="text-[#FF7939]">
                  {overRuns} run{overRuns === 1 ? '' : 's'}
                  {overWickets > 0 ? `, ${overWickets} wkt${overWickets === 1 ? '' : 's'}` : ''}
                </span>
              </div>
            )}

            <article
              className={`rounded-lg border p-3.5 transition-colors ${
                isLatest ? 'animate-feed-in' : ''
              } ${
                ball.isWicket
                  ? `border-[#5C2323] bg-[#2A1414]/65 ${isLatest ? 'animate-wicket-flash' : ''}`
                  : ball.runsOffBat === 6
                    ? 'border-[#593221] bg-[#281B15]/55'
                    : ball.runsOffBat === 4
                      ? 'border-[#3C3C3C] bg-[#222222]'
                      : 'border-[#2C2C2C] bg-[#1C1C1C]'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="flex shrink-0 flex-col items-center gap-1.5 pt-0.5">
                  <span className="text-xs font-semibold text-[#929292] tabular-nums">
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
                    <p className="text-xs font-semibold text-[#F5F5F2]">
                      {ball.bowler}{' '}
                      <span className="font-normal text-[#929292]">to</span>{' '}
                      {ball.batter}
                    </p>
                    <span className="text-[11px] text-[#737373] tabular-nums">
                      #{ball.seq}
                    </span>
                  </div>

                  <p className="mt-1.5 text-sm leading-relaxed text-[#E2E2DD]">
                    {ball.commentary ? (
                      ball.commentary
                    ) : (
                      <span className="text-[#929292]">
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
