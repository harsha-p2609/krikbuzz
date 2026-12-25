import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, CheckCircle2, Target } from 'lucide-react';
import type {
  ComputedMatchState,
  MatchSummary,
  PredictionBucket,
  PredictionRecord,
  User,
} from '../types/cricket';
import { PREDICTION_BUCKETS, getNextPredictableOver } from '../lib/cricketMath';
import { describeBucketRange } from '../lib/mockService';
import { ErrorBanner } from './ErrorBanner';

interface PredictionsPanelProps {
  match: MatchSummary;
  state: ComputedMatchState;
  user: User | null;
  myPredictions: PredictionRecord[];
  onSubmit: (innings: 1 | 2, over: number, bucket: PredictionBucket) => Promise<unknown>;
}

export function PredictionsPanel({
  match,
  state,
  user,
  myPredictions,
  onSubmit,
}: PredictionsPanelProps) {
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const target = getNextPredictableOver(state, match.oversLimit);
  const existingForTarget = target
    ? myPredictions.find((p) => p.innings === target.innings && p.over === target.over)
    : undefined;

  async function handleSubmit() {
    if (!target || target.isLocked || existingForTarget) return;
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await onSubmit(target.innings, target.over, selectedBucket);
      setSuccessMsg(
        `Locked pick ${selectedBucket} for Innings ${target.innings}, Over ${target.over}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit prediction.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-[#2C2C2C] bg-[#1C1C1C] p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-[#F5F5F2]">
              <Target className="h-4 w-4 text-[#FF7939]" aria-hidden="true" />
              <span>Over Prediction</span>
            </h2>
            <p className="mt-1.5 text-xs text-[#929292]">
              Pick the runs bucket before the over begins. Exact hit: 10 pts. Adjacent: 3 pts.
            </p>
          </div>
          {target && (
            <span className="rounded border border-[#2C2C2C] bg-[#242424] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#F5F5F2] tabular-nums">
              Inn {target.innings} · Ov {target.over}
            </span>
          )}
        </div>

        {!user ? (
          <div className="mt-4 rounded-md border border-[#2C2C2C] bg-[#151515] p-3.5 text-sm text-[#929292]">
            <Link to="/login" className="font-semibold text-[#FF7939] hover:underline">
              Log in
            </Link>{' '}
            or{' '}
            <Link to="/signup" className="font-semibold text-[#FF7939] hover:underline">
              sign up
            </Link>{' '}
            to submit one prediction per over and score on the leaderboard.
          </div>
        ) : !target ? (
          <p className="mt-4 text-sm text-[#929292]">
            Match complete. Predictions are closed for this fixture.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="flex items-center gap-2 text-xs text-[#929292]">
              {target.isLocked ? (
                <Lock className="h-3.5 w-3.5 text-[#FF7939]" aria-hidden="true" />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full bg-[#FF7939]" aria-hidden="true" />
              )}
              <span>{target.statusText}</span>
            </div>

            {existingForTarget ? (
              <div className="animate-feed-in flex items-center gap-2.5 rounded-md border border-[#593221] bg-[#281B15] px-3.5 py-3 text-sm text-[#F5F5F2]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#FF7939]" aria-hidden="true" />
                <span>
                  Your pick for Over {existingForTarget.over} is locked:{' '}
                  <strong className="font-bold text-[#FF7939]">
                    {existingForTarget.bucket} runs
                  </strong>
                  . Result updates when the over ends.
                </span>
              </div>
            ) : (
              <>
                <div
                  className="grid grid-cols-3 gap-2"
                  role="radiogroup"
                  aria-label={`Runs bucket for Over ${target.over}`}
                >
                  {PREDICTION_BUCKETS.map((bucket) => {
                    const active = selectedBucket === bucket;
                    return (
                      <button
                        key={bucket}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        disabled={target.isLocked || submitting}
                        onClick={() => setSelectedBucket(bucket)}
                        className={`rounded-md border px-2 py-3 text-center transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                          active
                            ? 'border-[#FF7939] bg-[#281B15] text-[#FF7939]'
                            : 'border-[#2C2C2C] bg-[#151515] text-[#F5F5F2] hover:border-[#3C3C3C] hover:bg-[#242424]'
                        }`}
                      >
                        <div className="text-base font-bold tabular-nums">{bucket}</div>
                        <div className="mt-0.5 text-[11px] text-[#929292]">
                          {describeBucketRange(bucket)}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {error && <ErrorBanner message={error} />}
                {successMsg && (
                  <p className="text-xs font-medium text-[#FF7939]" role="status">
                    {successMsg}
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={target.isLocked || submitting}
                  className="w-full rounded-md bg-[#FF7939] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.06em] text-[#151515] transition-colors hover:bg-[#E86629] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  {submitting
                    ? 'Submitting...'
                    : `Lock ${selectedBucket} for Over ${target.over}`}
                </button>
              </>
            )}
          </div>
        )}
      </section>

      {user && myPredictions.length > 0 && (
        <section className="rounded-lg border border-[#2C2C2C] bg-[#1C1C1C] p-4">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#929292]">
            Your predictions
          </h3>
          <ul className="mt-2.5 divide-y divide-[#262626] text-sm">
            {[...myPredictions].reverse().map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div>
                  <span className="font-medium text-[#F5F5F2] tabular-nums">
                    Inn {p.innings} · Over {p.over}
                  </span>
                  <span className="ml-2 text-xs text-[#929292] tabular-nums">
                    Pick: {p.bucket}
                  </span>
                </div>
                {p.status === 'scored' ? (
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-semibold tabular-nums ${
                      (p.points ?? 0) === 10
                        ? 'border border-[#593221] bg-[#281B15] text-[#FF7939]'
                        : (p.points ?? 0) === 3
                          ? 'border border-[#3C3C3C] bg-[#242424] text-[#F5F5F2]'
                          : 'bg-[#151515] text-[#929292]'
                    }`}
                  >
                    Actual {p.actualRuns} ({p.actualBucket}) · +{p.points ?? 0} pts
                  </span>
                ) : (
                  <span className="text-xs font-medium text-[#929292]">Locked</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
