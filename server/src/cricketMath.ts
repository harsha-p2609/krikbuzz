import type {
  BallEvent,
  BatterStats,
  BowlerStats,
  ComputedMatchState,
  InningsState,
  MatchSummary,
  PredictionBucket,
} from './types.js';

export const PREDICTION_BUCKETS: PredictionBucket[] = ['0-5', '6-10', '11+'];

export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  return `${Math.floor(safeBalls / 6)}.${safeBalls % 6}`;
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
} {
  const actualBucket = getBucketForRuns(actualRuns);
  const diff = Math.abs(
    PREDICTION_BUCKETS.indexOf(predicted) - PREDICTION_BUCKETS.indexOf(actualBucket),
  );
  if (diff === 0) return { points: 10, actualBucket };
  if (diff === 1) return { points: 3, actualBucket };
  return { points: 0, actualBucket };
}

function formatDismissal(ball: BallEvent): string {
  const type = (ball.wicketType || 'out').toLowerCase();
  if (type === 'caught' && ball.fielder) return `c ${ball.fielder} b ${ball.bowler}`;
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
  const overTrackMap = new Map<number, { bowler: string; runs: number; legalCount: number }>();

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

  for (const ball of inningsBalls) {
    runs += ball.totalRuns;
    if (ball.isLegal) legalBalls += 1;

    if (ball.extraType) {
      extras.total += ball.extraRuns;
      if (ball.extraType === 'wide') extras.wides += ball.extraRuns;
      if (ball.extraType === 'noball') extras.noballs += ball.extraRuns;
      if (ball.extraType === 'bye') extras.byes += ball.extraRuns;
      if (ball.extraType === 'legbye') extras.legbyes += ball.extraRuns;
    }

    const batter = ensureBatter(ball.batter);
    ensureBatter(ball.nonStriker);
    if (ball.extraType !== 'wide') batter.balls += 1;
    batter.runs += ball.runsOffBat;
    if (ball.runsOffBat === 4) batter.fours += 1;
    if (ball.runsOffBat === 6) batter.sixes += 1;

    const bowler = ensureBowler(ball.bowler);
    if (ball.isLegal) bowler.legalBalls += 1;
    const chargedToBowler =
      ball.extraType === 'bye' || ball.extraType === 'legbye' ? ball.runsOffBat : ball.totalRuns;
    bowler.runsConceded += chargedToBowler;

    const track = overTrackMap.get(ball.over) || {
      bowler: ball.bowler,
      runs: 0,
      legalCount: 0,
    };
    track.runs += chargedToBowler;
    if (ball.isLegal) track.legalCount += 1;
    overTrackMap.set(ball.over, track);

    if (ball.isWicket) {
      wickets += 1;
      const dismissed = ensureBatter(ball.dismissedBatter || ball.batter);
      dismissed.isOut = true;
      dismissed.dismissal = formatDismissal(ball);
      if ((ball.wicketType || '').toLowerCase() !== 'run out') {
        bowler.wickets += 1;
      }
    }
  }

  for (const track of overTrackMap.values()) {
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
    batters,
    bowlers,
    isComplete: wickets >= 10 || legalBalls >= oversLimit * 6,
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
  } else if (target !== null) {
    runsRequired = target;
    ballsRemaining = match.oversLimit * 6;
    requiredRunRate = computeRunRate(target, ballsRemaining);
  }

  return {
    innings1,
    innings2,
    activeInnings: innings2 || innings1,
    target,
    runsRequired,
    ballsRemaining,
    requiredRunRate,
    resultText,
    lastSeq: sorted.length > 0 ? sorted[sorted.length - 1].seq : 0,
    totalBalls: sorted.length,
  };
}
