import type { BallEvent } from '../types/cricket';
import { getBallBadgeLabel } from './cricketMath';

export type DeliveryKind = 'dot' | 'runs' | 'four' | 'six' | 'wicket' | 'wide' | 'noball';

export interface DeliveryAnimationSpec {
  kind: DeliveryKind;
  badge: string;
  headline: string;
  sublabel: string | null;
  durationMs: number;
  accentColor: string;
  /** End X position in SVG viewBox coordinates (0..720). */
  targetX: number;
  /** Peak arc height after bat contact (SVG px above ground). */
  shotArcHeight: number;
  /** Bounce X coordinate along the 22-yard pitch. */
  bounceX: number;
  isWide: boolean;
  isNoBall: boolean;
  disturbsStumps: boolean;
  reachesBoundary: boolean;
  fliesIntoStands: boolean;
}

/**
 * Derive a deterministic animation trajectory and broadcast headline strictly
 * from the persisted BallEvent. Never invents an outcome different from the backend.
 */
export function getDeliveryAnimationSpec(ball: BallEvent): DeliveryAnimationSpec {
  const badge = getBallBadgeLabel(ball);
  const isWide = ball.extraType === 'wide';
  const isNoBall = ball.extraType === 'noball';

  if (ball.isWicket) {
    return {
      kind: 'wicket',
      badge: 'W',
      headline: 'WICKET!',
      sublabel: ball.wicketType
        ? `${ball.dismissedBatter || ball.batter} · ${ball.wicketType.toUpperCase()}`
        : ball.dismissedBatter || ball.batter,
      durationMs: 2800,
      accentColor: '#EF4444',
      targetX: 432,
      shotArcHeight: 0,
      bounceX: 318,
      isWide: false,
      isNoBall,
      disturbsStumps: true,
      reachesBoundary: false,
      fliesIntoStands: false,
    };
  }

  if (ball.runsOffBat === 6) {
    return {
      kind: 'six',
      badge,
      headline: 'SIX!',
      sublabel: isNoBall ? 'NO BALL · INTO THE STANDS' : `${ball.batter.toUpperCase()} · MAXIMUM`,
      durationMs: 2950,
      accentColor: '#FF7939',
      targetX: 688,
      shotArcHeight: 86,
      bounceX: 325,
      isWide: false,
      isNoBall,
      disturbsStumps: false,
      reachesBoundary: true,
      fliesIntoStands: true,
    };
  }

  if (ball.runsOffBat === 4) {
    return {
      kind: 'four',
      badge,
      headline: 'FOUR!',
      sublabel: isNoBall ? 'NO BALL · BOUNDARY' : `${ball.batter.toUpperCase()} · BOUNDARY`,
      durationMs: 2700,
      accentColor: '#FF7939',
      targetX: 632,
      shotArcHeight: 18,
      bounceX: 310,
      isWide: false,
      isNoBall,
      disturbsStumps: false,
      reachesBoundary: true,
      fliesIntoStands: false,
    };
  }

  if (isWide) {
    return {
      kind: 'wide',
      badge,
      headline: 'WIDE BALL',
      sublabel: `+${ball.extraRuns} EXTRA`,
      durationMs: 2300,
      accentColor: '#FF7939',
      targetX: 468,
      shotArcHeight: 4,
      bounceX: 295,
      isWide: true,
      isNoBall: false,
      disturbsStumps: false,
      reachesBoundary: false,
      fliesIntoStands: false,
    };
  }

  if (isNoBall && ball.runsOffBat === 0) {
    return {
      kind: 'noball',
      badge,
      headline: 'NO BALL',
      sublabel: `+${ball.extraRuns} EXTRA`,
      durationMs: 2350,
      accentColor: '#FF7939',
      targetX: 430,
      shotArcHeight: 0,
      bounceX: 315,
      isWide: false,
      isNoBall: true,
      disturbsStumps: false,
      reachesBoundary: false,
      fliesIntoStands: false,
    };
  }

  if (ball.totalRuns > 0) {
    const distanceBoost = Math.min(ball.totalRuns, 3) * 34;
    const runWord = ball.totalRuns === 1 ? 'RUN' : 'RUNS';
    return {
      kind: 'runs',
      badge,
      headline: `${ball.totalRuns} ${runWord}`,
      sublabel: ball.extraType
        ? ball.extraType.toUpperCase()
        : isNoBall
          ? 'NO BALL'
          : null,
      durationMs: 2450,
      accentColor: '#F5F5F2',
      targetX: 472 + distanceBoost,
      shotArcHeight: 13,
      bounceX: 306,
      isWide: false,
      isNoBall,
      disturbsStumps: false,
      reachesBoundary: false,
      fliesIntoStands: false,
    };
  }

  return {
    kind: 'dot',
    badge: '0',
    headline: 'DOT BALL',
    sublabel: `${ball.bowler.toUpperCase()}`,
    durationMs: 2200,
    accentColor: '#929292',
    targetX: 416,
    shotArcHeight: 0,
    bounceX: 312,
    isWide: false,
    isNoBall: false,
    disturbsStumps: false,
    reachesBoundary: false,
    fliesIntoStands: false,
  };
}
