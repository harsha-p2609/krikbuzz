import { describe, expect, it } from 'vitest';
import type { BallEvent, MatchSummary } from '../../types/cricket';
import {
  computeInningsState,
  computeMatchState,
  formatOvers,
  getNextPredictableOver,
  mergeAndSortBalls,
  scorePrediction,
} from '../cricketMath';

const match: MatchSummary = {
  id: 'demo',
  title: 'Team A vs Team B',
  series: 'Test Series',
  venue: 'Stadium',
  format: 'T20',
  oversLimit: 5,
  status: 'live',
  teamA: { code: 'TMA', name: 'Team A', color: '#111815' },
  teamB: { code: 'TMB', name: 'Team B', color: '#B91C1C' },
};

function makeBall(overrides: Partial<BallEvent>): BallEvent {
  return {
    type: 'ball',
    matchId: 'demo',
    seq: 1,
    innings: 1,
    over: 1,
    ballInOver: 1,
    battingTeam: 'TMA',
    bowlingTeam: 'TMB',
    batter: 'Batter 1',
    nonStriker: 'Batter 2',
    bowler: 'Bowler 1',
    runsOffBat: 0,
    extraRuns: 0,
    totalRuns: 0,
    extraType: null,
    isLegal: true,
    isWicket: false,
    timestamp: '2026-12-23T12:00:00.000Z',
    ...overrides,
  };
}

describe('cricketMath', () => {
  it('formats overs using legal balls only', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(14)).toBe('2.2');
  });

  it('excludes wides and no-balls from legal ball count while adding runs', () => {
    const balls: BallEvent[] = [
      makeBall({ seq: 1, ballInOver: 1, runsOffBat: 4, totalRuns: 4 }),
      makeBall({
        seq: 2,
        ballInOver: 1,
        extraType: 'wide',
        extraRuns: 1,
        totalRuns: 1,
        isLegal: false,
      }),
      makeBall({
        seq: 3,
        ballInOver: 1,
        extraType: 'noball',
        runsOffBat: 1,
        extraRuns: 1,
        totalRuns: 2,
        isLegal: false,
      }),
      makeBall({
        seq: 4,
        ballInOver: 2,
        extraType: 'legbye',
        extraRuns: 2,
        totalRuns: 2,
        isLegal: true,
      }),
      makeBall({
        seq: 5,
        ballInOver: 3,
        isWicket: true,
        wicketType: 'caught',
        dismissedBatter: 'Batter 1',
        fielder: 'Fielder X',
      }),
    ];

    const inn = computeInningsState(balls, 1, 5, 'TMA', 'TMB');
    expect(inn).not.toBeNull();
    expect(inn!.runs).toBe(9);
    expect(inn!.wickets).toBe(1);
    expect(inn!.legalBalls).toBe(3);
    expect(inn!.overs).toBe('0.3');
    expect(inn!.runRate).toBe(18);
    expect(inn!.extras.total).toBe(4);
    expect(inn!.extras.wides).toBe(1);
    expect(inn!.extras.noballs).toBe(1);
    expect(inn!.extras.legbyes).toBe(2);

    // Batter 1 faced legal ball 1, no-ball 3, legbye 4, wicket 5 (not wide 2).
    const b1 = inn!.batters.find((b) => b.name === 'Batter 1');
    expect(b1?.runs).toBe(5);
    expect(b1?.balls).toBe(4);
    expect(b1?.isOut).toBe(true);

    // Legbyes are not charged against the bowler.
    const bw1 = inn!.bowlers.find((b) => b.name === 'Bowler 1');
    expect(bw1?.runsConceded).toBe(7);
    expect(bw1?.wickets).toBe(1);
    expect(bw1?.overs).toBe('0.3');
  });

  it('deduplicates and orders replayed balls ahead of live balls', () => {
    const existing = [makeBall({ seq: 1 }), makeBall({ seq: 4 })];
    const incoming = [
      makeBall({ seq: 3 }),
      makeBall({ seq: 2 }),
      makeBall({ seq: 4, commentary: 'Updated commentary' }),
    ];

    const merged = mergeAndSortBalls(existing, incoming);
    expect(merged.map((b) => b.seq)).toEqual([1, 2, 3, 4]);
    expect(merged[3].commentary).toBe('Updated commentary');
  });

  it('scores predictions strictly: 10 exact, 3 adjacent, 0 miss', () => {
    expect(scorePrediction('0-5', 5)).toEqual({ points: 10, actualBucket: '0-5', outcome: 'exact' });
    expect(scorePrediction('0-5', 8)).toEqual({ points: 3, actualBucket: '6-10', outcome: 'adjacent' });
    expect(scorePrediction('0-5', 11)).toEqual({ points: 0, actualBucket: '11+', outcome: 'miss' });
    expect(scorePrediction('6-10', 14)).toEqual({ points: 3, actualBucket: '11+', outcome: 'adjacent' });
    expect(scorePrediction('11+', 15)).toEqual({ points: 10, actualBucket: '11+', outcome: 'exact' });
  });

  it('returns next predictable over correctly', () => {
    const balls = [makeBall({ seq: 1, innings: 1, over: 1, ballInOver: 1 })];
    const state = computeMatchState(match, balls);
    const next = getNextPredictableOver(state, match.oversLimit);
    expect(next?.innings).toBe(1);
    expect(next?.over).toBe(2);
    expect(next?.isLocked).toBe(false);
  });
});
