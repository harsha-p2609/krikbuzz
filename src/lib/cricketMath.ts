import type {
  BallEvent,
  BatterStats,
  BowlerStats,
  ComputedMatchState,
  FallOfWicket,
  InningsState,
  MatchSummary,
  PredictionBucket,
} from '../types/cricket';

export const PREDICTION_BUCKETS: PredictionBucket[] = ['0-5', '6-10', '11+'];

export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safeBalls / 6);
  const remainder = safeBalls % 6;
  return `${completedOvers}.${remainder}`;
}

export function computeRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs / legalBalls) * 6).toFixed(2));
}

export function getBucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function scorePrediction(predicted: PredictionBucket, actualRuns: number): {
  points: number;
  actualBucket: PredictionBucket;
  outcome: 'exact' | 'adjacent' | 'miss';
} {
  const actualBucket = getBucketForRuns(actualRuns);
  const predIndex = PREDICTION_BUCKETS.indexOf(predicted);
  const actualIndex = PREDICTION_BUCKETS.indexOf(actualBucket);
  const diff = Math.abs(predIndex - actualIndex);

  if (diff === 0) return { points: 10, actualBucket, outcome: 'exact' };
  if (diff === 1) return { points: 3, actualBucket, outcome: 'adjacent' };
  return { points: 0, actualBucket, outcome: 'miss' };
}

/**
 * Deduplicate deliveries by sequence number and sort ascending so replayed
 * missed deliveries always precede live ones in exact chronological order.
 */
export function mergeAndSortBalls(existing: BallEvent[], incoming: BallEvent[]): BallEvent[] {
  const bySeq = new Map<number, BallEvent>();
  for (const ball of existing) {
    bySeq.set(ball.seq, ball);
  }
  for (const ball of incoming) {
    const prev = bySeq.get(ball.seq);
    // Preserve newer commentary if a patch frame arrives with the same seq.
    bySeq.set(ball.seq, prev ? { ...prev, ...ball, commentary: ball.commentary ?? prev.commentary } : ball);
  }
  return Array.from(bySeq.values()).sort((a, b) => a.seq - b.seq);
}

export function getBallBadgeLabel(ball: BallEvent): string {
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'wide') return ball.extraRuns > 1 ? `Wd+${ball.extraRuns - 1}` : 'Wd';
  if (ball.extraType === 'noball') return ball.runsOffBat > 0 ? `Nb+${ball.runsOffBat}` : 'Nb';
  if (ball.extraType === 'bye') return `${ball.extraRuns}B`;
  if (ball.extraType === 'legbye') return `${ball.extraRuns}Lb`;
  return String(ball.runsOffBat);
}

function formatDismissal(ball: BallEvent): string {
  const type = (ball.wicketType || 'out').toLowerCase();
  if (type === 'caught' && ball.fielder) {
    return `c ${ball.fielder} b ${ball.bowler}`;
  }
  if (type === 'bowled') return `b ${ball.bowler}`;
  if (type === 'lbw') return `lbw b ${ball.bowler}`;
  if (type === 'stumped' && ball.fielder) return `st ${ball.fielder} b ${ball.bowler}`;
  if (type === 'run out') return ball.fielder ? `run out (${ball.fielder})` : 'run out';
  return `${ball.wicketType || 'out'} b ${ball.bowler}`;
}

export function computeInningsState(
  balls: BallEvent[],
  innings: 1 | 2,
  oversLimit: number,
  battingTeamFallback: string,
  bowlingTeamFallback: string,
): InningsState | null {
  const inningsBalls = balls.filter((b) => b.innings === innings).sort((a, b) => a.seq - b.seq);
  if (inningsBalls.length === 0) return null;

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  const extras = { total: 0, wides: 0, noballs: 0, byes: 0, legbyes: 0 };

  const batterMap = new Map<string, BatterStats>();
  const batterOrder: string[] = [];
  const bowlerMap = new Map<string, BowlerStats>();
  const bowlerOrder: string[] = [];
  const fallOfWickets: FallOfWicket[] = [];

  const overRunsByBowler = new Map<string, { bowler: string; runs: number; legalCount: number }>();

  const ensureBatter = (name: string): BatterStats => {
    let entry = batterMap.get(name);
    if (!entry) {
      entry = {
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isOut: false,
        dismissal: 'not out',
        isStriker: false,
        isNonStriker: false,
      };
      batterMap.set(name, entry);
      batterOrder.push(name);
    }
    return entry;
  };

  const ensureBowler = (name: string): BowlerStats => {
    let entry = bowlerMap.get(name);
    if (!entry) {
      entry = {
        name,
        legalBalls: 0,
        overs: '0.0',
        maidens: 0,
        runsConceded: 0,
        wickets: 0,
        economy: 0,
      };
      bowlerMap.set(name, entry);
      bowlerOrder.push(name);
    }
    return entry;
  };

  let lastStriker = '';
  let lastNonStriker = '';
  let lastBowler = '';

  for (const ball of inningsBalls) {
    runs += ball.totalRuns;
    if (ball.isLegal) {
      legalBalls += 1;
    }

    if (ball.extraType) {
      extras.total += ball.extraRuns;
      if (ball.extraType === 'wide') extras.wides += ball.extraRuns;
      if (ball.extraType === 'noball') extras.noballs += ball.extraRuns;
      if (ball.extraType === 'bye') extras.byes += ball.extraRuns;
      if (ball.extraType === 'legbye') extras.legbyes += ball.extraRuns;
    }

    const batter = ensureBatter(ball.batter);
    ensureBatter(ball.nonStriker);
    lastStriker = ball.batter;
    lastNonStriker = ball.nonStriker;

    // Wides do not count as balls faced by the batter; no-balls do.
    if (ball.extraType !== 'wide') {
      batter.balls += 1;
    }
    batter.runs += ball.runsOffBat;
    if (ball.runsOffBat === 4) batter.fours += 1;
    if (ball.runsOffBat === 6) batter.sixes += 1;

    const bowler = ensureBowler(ball.bowler);
    lastBowler = ball.bowler;
    if (ball.isLegal) {
      bowler.legalBalls += 1;
    }
    // Byes and leg-byes are not debited against the bowler.
    const chargedToBowler =
      ball.extraType === 'bye' || ball.extraType === 'legbye' ? ball.runsOffBat : ball.totalRuns;
    bowler.runsConceded += chargedToBowler;

    const overKey = `${ball.over}`;
    const overTrack = overRunsByBowler.get(overKey) || {
      bowler: ball.bowler,
      runs: 0,
      legalCount: 0,
    };
    overTrack.runs += chargedToBowler;
    if (ball.isLegal) overTrack.legalCount += 1;
    overRunsByBowler.set(overKey, overTrack);

    if (ball.isWicket) {
      wickets += 1;
      const dismissedName = ball.dismissedBatter || ball.batter;
      const dismissed = ensureBatter(dismissedName);
      dismissed.isOut = true;
      dismissed.dismissal = formatDismissal(ball);

      if ((ball.wicketType || '').toLowerCase() !== 'run out') {
        bowler.wickets += 1;
      }

      fallOfWickets.push({
        wicketNumber: wickets,
        runs,
        overs: formatOvers(legalBalls),
        batter: dismissedName,
        seq: ball.seq,
      });
    }
  }

  for (const track of overRunsByBowler.values()) {
    if (track.legalCount === 6 && track.runs === 0) {
      const b = bowlerMap.get(track.bowler);
      if (b) b.maidens += 1;
    }
  }

  const batters = batterOrder.map((name) => {
    const b = batterMap.get(name)!;
    return {
      ...b,
      strikeRate: b.balls > 0 ? Number(((b.runs / b.balls) * 100).toFixed(1)) : 0,
      isStriker: !b.isOut && name === lastStriker,
      isNonStriker: !b.isOut && name === lastNonStriker,
    };
  });

  const bowlers = bowlerOrder.map((name) => {
    const b = bowlerMap.get(name)!;
    return {
      ...b,
      overs: formatOvers(b.legalBalls),
      economy: b.legalBalls > 0 ? Number(((b.runsConceded / b.legalBalls) * 6).toFixed(2)) : 0,
    };
  });

  const maxLegalBalls = oversLimit * 6;
  const isComplete = wickets >= 10 || legalBalls >= maxLegalBalls;

  const activeOverNumber =
    legalBalls === 0
      ? 1
      : isComplete
        ? Math.ceil(legalBalls / 6)
        : Math.floor(legalBalls / 6) + 1;

  const currentOverBalls = inningsBalls.filter((b) => b.over === activeOverNumber);

  const lastBall = inningsBalls[inningsBalls.length - 1];

  return {
    innings,
    battingTeam: lastBall.battingTeam || battingTeamFallback,
    bowlingTeam: lastBall.bowlingTeam || bowlingTeamFallback,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: computeRunRate(runs, legalBalls),
    extras,
    currentOverBalls,
    currentOverNumber: activeOverNumber,
    striker: batters.find((b) => b.isStriker) || null,
    nonStriker: batters.find((b) => b.isNonStriker) || null,
    currentBowler: bowlers.find((b) => b.name === lastBowler) || null,
    batters,
    bowlers,
    fallOfWickets,
    isComplete,
  };
}

export function computeMatchState(match: MatchSummary, balls: BallEvent[]): ComputedMatchState {
  const sorted = [...balls].sort((a, b) => a.seq - b.seq);
  const innings1 = computeInningsState(sorted, 1, match.oversLimit, match.teamA.code, match.teamB.code);
  const innings2 = computeInningsState(sorted, 2, match.oversLimit, match.teamB.code, match.teamA.code);

  const target = innings1 && innings1.isComplete ? innings1.runs + 1 : null;
  let runsRequired: number | null = null;
  let ballsRemaining: number | null = null;
  let requiredRunRate: number | null = null;
  let resultText: string | null = null;

  if (target !== null && innings2) {
    runsRequired = Math.max(0, target - innings2.runs);
    ballsRemaining = Math.max(0, match.oversLimit * 6 - innings2.legalBalls);
    requiredRunRate = ballsRemaining > 0 ? computeRunRate(runsRequired, ballsRemaining) : 0;

    if (innings2.runs >= target) {
      const wicketsLeft = 10 - innings2.wickets;
      resultText = `${innings2.battingTeam} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`;
    } else if (innings2.isComplete) {
      if (innings2.runs === target - 1) {
        resultText = 'Match tied';
      } else {
        const margin = target - 1 - innings2.runs;
        resultText = `${innings1!.battingTeam} won by ${margin} run${margin === 1 ? '' : 's'}`;
      }
    }
  } else if (target !== null && !innings2) {
    runsRequired = target;
    ballsRemaining = match.oversLimit * 6;
    requiredRunRate = computeRunRate(target, ballsRemaining);
  }

  const activeInnings = innings2 || innings1;
  const lastSeq = sorted.length > 0 ? sorted[sorted.length - 1].seq : 0;

  return {
    innings1,
    innings2,
    activeInnings,
    target,
    runsRequired,
    ballsRemaining,
    requiredRunRate,
    resultText,
    lastSeq,
    totalBalls: sorted.length,
  };
}

/**
 * Determine which over is currently open for fan predictions.
 * Before each over starts, fans predict the runs bucket for the next over.
 * Once the first ball of an over is bowled, that over is locked.
 */
export function getNextPredictableOver(
  state: ComputedMatchState,
  oversLimit: number,
): { innings: 1 | 2; over: number; isLocked: boolean; statusText: string } | null {
  if (state.resultText) return null;

  const active = state.activeInnings;
  if (!active) {
    return {
      innings: 1,
      over: 1,
      isLocked: false,
      statusText: 'Open before first ball',
    };
  }

  if (active.innings === 1 && active.isComplete) {
    return {
      innings: 2,
      over: 1,
      isLocked: false,
      statusText: 'Open before 2nd innings starts',
    };
  }

  if (active.isComplete) return null;

  const nextOver = Math.floor(active.legalBalls / 6) + 2;
  if (nextOver > oversLimit) {
    return {
      innings: active.innings,
      over: oversLimit,
      isLocked: true,
      statusText: 'Final over is in progress. Predictions are closed.',
    };
  }

  const ballsLeftInCurrentOver = 6 - (active.legalBalls % 6);
  return {
    innings: active.innings,
    over: nextOver,
    isLocked: false,
    statusText: `Locks when Over ${nextOver} begins (${ballsLeftInCurrentOver} legal ball${ballsLeftInCurrentOver === 1 ? '' : 's'} left in Over ${nextOver - 1})`,
  };
}

export function getOverRuns(balls: BallEvent[], innings: 1 | 2, over: number): number {
  return balls
    .filter((b) => b.innings === innings && b.over === over)
    .reduce((sum, b) => sum + b.totalRuns, 0);
}

export function isOverComplete(balls: BallEvent[], innings: 1 | 2, over: number): boolean {
  const legal = balls.filter((b) => b.innings === innings && b.over === over && b.isLegal).length;
  return legal >= 6;
}
