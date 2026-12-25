import { describe, expect, it } from 'vitest';
import type { BallEvent } from '../../types/cricket';
import { getDeliveryAnimationSpec } from '../ballAnimation';

function makeBall(overrides: Partial<BallEvent>): BallEvent {
  return {
    type: 'ball',
    matchId: 'demo',
    seq: 1,
    innings: 1,
    over: 1,
    ballInOver: 1,
    battingTeam: 'MUM',
    bowlingTeam: 'BLR',
    batter: 'R. Sharma',
    nonStriker: 'I. Kishan',
    bowler: 'M. Siraj',
    runsOffBat: 0,
    extraRuns: 0,
    totalRuns: 0,
    extraType: null,
    isLegal: true,
    isWicket: false,
    timestamp: '2026-12-25T15:00:00.000Z',
    ...overrides,
  };
}

describe('getDeliveryAnimationSpec', () => {
  it('maps dot ball to DOT BALL headline', () => {
    const spec = getDeliveryAnimationSpec(makeBall({}));
    expect(spec.kind).toBe('dot');
    expect(spec.headline).toBe('DOT BALL');
    expect(spec.reachesBoundary).toBe(false);
    expect(spec.disturbsStumps).toBe(false);
  });

  it('maps 1, 2, and 3 runs to singular/plural headlines', () => {
    expect(getDeliveryAnimationSpec(makeBall({ runsOffBat: 1, totalRuns: 1 })).headline).toBe('1 RUN');
    expect(getDeliveryAnimationSpec(makeBall({ runsOffBat: 2, totalRuns: 2 })).headline).toBe('2 RUNS');
    expect(getDeliveryAnimationSpec(makeBall({ runsOffBat: 3, totalRuns: 3 })).headline).toBe('3 RUNS');
  });

  it('maps four to FOUR! and six to SIX! with stands arc', () => {
    const four = getDeliveryAnimationSpec(makeBall({ runsOffBat: 4, totalRuns: 4 }));
    expect(four.kind).toBe('four');
    expect(four.headline).toBe('FOUR!');
    expect(four.reachesBoundary).toBe(true);
    expect(four.fliesIntoStands).toBe(false);

    const six = getDeliveryAnimationSpec(makeBall({ runsOffBat: 6, totalRuns: 6 }));
    expect(six.kind).toBe('six');
    expect(six.headline).toBe('SIX!');
    expect(six.reachesBoundary).toBe(true);
    expect(six.fliesIntoStands).toBe(true);
    expect(six.shotArcHeight).toBeGreaterThan(four.shotArcHeight);
  });

  it('maps wicket to WICKET! and disturbs stumps', () => {
    const wicket = getDeliveryAnimationSpec(
      makeBall({ isWicket: true, wicketType: 'bowled', dismissedBatter: 'R. Sharma' }),
    );
    expect(wicket.kind).toBe('wicket');
    expect(wicket.headline).toBe('WICKET!');
    expect(wicket.disturbsStumps).toBe(true);
  });

  it('maps wide and no-ball extras to WIDE BALL and NO BALL', () => {
    const wide = getDeliveryAnimationSpec(
      makeBall({ extraType: 'wide', extraRuns: 1, totalRuns: 1, isLegal: false }),
    );
    expect(wide.kind).toBe('wide');
    expect(wide.headline).toBe('WIDE BALL');

    const noball = getDeliveryAnimationSpec(
      makeBall({ extraType: 'noball', extraRuns: 1, totalRuns: 1, isLegal: false }),
    );
    expect(noball.kind).toBe('noball');
    expect(noball.headline).toBe('NO BALL');
  });
});
