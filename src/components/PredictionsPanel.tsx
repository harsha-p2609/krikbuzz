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
      <section className="rounded-lg border border-[#E2E5E0] bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[#111815]">
              <Target className="h-4 w-4 text-[#0B6E4F]" aria-hidden="true" />
              <span>Over Prediction</span>
            </h2>
            <p className="mt-1 text-xs text-[#4B5550]">
              Pick the total runs bucket before the over starts. Exact hit: 10 pts. Adjacent bucket: 3 pts.
            </p>
          </div>
          {target && (
            <span className="rounded-md bg-[#F1F3EF] px-2.5 py-1 text-xs font-semibold text-[#111815] tabular-nums">
              Inn {target.innings} · Over {target.over}
            </span>
          )}
        </div>

        {!user ? (
          <div className="mt-4 rounded-md border border-[#E2E5E0] bg-[#FAFBF9] p-3.5 text-sm text-[#4B5550]">
            <Link to="/login" className="font-semibold text-[#0B6E4F] hover:underline">
              Log in
            </Link>{' '}
            or{' '}
            <Link to="/signup" className="font-semibold text-[#0B6E4F] hover:underline">
              sign up
            </Link>{' '}
            to submit one prediction per over and score on the leaderboard.
          </div>
        ) : !target ? (
          <p className="mt-4 text-sm text-[#4B5550]">
            Match complete. Predictions are closed for this fixture.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="flex items-center gap-1.5 text-xs text-[#4B5550]">
              {target.isLocked ? (
                <Lock className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
              ) : (
                <span className="h-2 w-2 rounded-full bg-[#0B6E4F]" aria-hidden="true" />
              )}
              <span>{target.statusText}</span>
            </div>

            {existingForTarget ? (
              <div className="flex items-center gap-2.5 rounded-md border border-[#B6DDD0] bg-[#E6F3EE]/60 px-3.5 py-3 text-sm text-[#111815]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0B6E4F]" aria-hidden="true" />
                <span>
                  Your pick for Over {existingForTarget.over} is locked:{' '}
                  <strong className="font-semibold">{existingForTarget.bucket} runs</strong>.
                  Result updates when the over ends.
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
                        className={`rounded-md border px-2 py-2.5 text-center transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                          active
                            ? 'border-[#0B6E4F] bg-[#E6F3EE] text-[#0B6E4F]'
                            : 'border-[#E2E5E0] bg-white text-[#111815] hover:bg-[#F6F7F5]'
                        }`}
                      >
                        <div className="text-sm font-bold tabular-nums">{bucket}</div>
                        <div className="mt-0.5 text-[11px] text-[#4B5550]">
                          {describeBucketRange(bucket)}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {error && <ErrorBanner message={error} />}
                {successMsg && (
                  <p className="text-xs font-medium text-[#0B6E4F]" role="status">
                    {successMsg}
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={target.isLocked || submitting}
                  className="w-full rounded-md bg-[#0B6E4F] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#09573F] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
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
        <section className="rounded-lg border border-[#E2E5E0] bg-white p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#4B5550]">
            Your predictions
          </h3>
          <ul className="mt-2.5 divide-y divide-[#ECEFEA] text-sm">
            {[...myPredictions].reverse().map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                <div>
                  <span className="font-medium text-[#111815] tabular-nums">
                    Inn {p.innings} · Over {p.over}
                  </span>
                  <span className="ml-2 text-xs text-[#4B5550] tabular-nums">
                    Pick: {p.bucket}
                  </span>
                </div>
                {p.status === 'scored' ? (
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ${
                      (p.points ?? 0) === 10
                        ? 'bg-[#E6F3EE] text-[#0B6E4F]'
                        : (p.points ?? 0) === 3
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-[#F1F3EF] text-[#4B5550]'
                    }`}
                  >
                    Actual {p.actualRuns} ({p.actualBucket}) · +{p.points ?? 0} pts
                  </span>
                ) : (
                  <span className="text-xs font-medium text-[#6B746F]">Locked</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
