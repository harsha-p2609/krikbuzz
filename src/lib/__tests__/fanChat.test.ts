import { describe, expect, it } from 'vitest';
import type { BallEvent, ChatMessage } from '../../types/cricket';
import {
  buildChatTimeline,
  classifyBallMoment,
  computeCrowdPulse,
  getInitials,
} from '../fanChat';

function makeBall(seq: number, overrides: Partial<BallEvent>): BallEvent {
  return {
    type: 'ball',
    matchId: 'demo',
    seq,
    innings: 1,
    over: 1,
    ballInOver: seq,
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
    timestamp: `2026-12-26T10:00:0${seq}.000Z`,
    ...overrides,
  };
}

function makeMsg(id: string, overrides: Partial<ChatMessage>): ChatMessage {
  return {
    id,
    matchId: 'demo',
    userId: 'u1',
    userName: 'Aarav Patel',
    role: 'fan',
    text: 'Shot!',
    timestamp: '2026-12-26T10:00:05.000Z',
    reactions: [],
    ...overrides,
  };
}

describe('fanChat helpers', () => {
  it('classifies notable match moments accurately', () => {
    expect(classifyBallMoment(makeBall(1, { runsOffBat: 6, totalRuns: 6 }))?.eventKind).toBe('six');
    expect(classifyBallMoment(makeBall(2, { runsOffBat: 4, totalRuns: 4 }))?.eventKind).toBe('four');
    expect(classifyBallMoment(makeBall(3, { isWicket: true, wicketType: 'bowled' }))?.eventKind).toBe('wicket');
    expect(classifyBallMoment(makeBall(4, { extraType: 'wide', extraRuns: 1, totalRuns: 1, isLegal: false }))?.eventKind).toBe('wide');
    expect(classifyBallMoment(makeBall(5, { extraType: 'noball', extraRuns: 1, totalRuns: 1, isLegal: false }))?.eventKind).toBe('noball');
    expect(classifyBallMoment(makeBall(6, { totalRuns: 0, isLegal: true }))?.eventKind).toBe('dot');
    expect(classifyBallMoment(makeBall(7, { runsOffBat: 1, totalRuns: 1 }))).toBeNull();
  });

  it('deduplicates replayed ball events by seq and groups consecutive sender messages', () => {
    const sixBall = makeBall(10, { runsOffBat: 6, totalRuns: 6, timestamp: '2026-12-26T10:00:01.000Z' });
    const timeline = buildChatTimeline(
      [
        makeMsg('m1', { userId: 'u1', userName: 'Aarav Patel', timestamp: '2026-12-26T10:00:02.000Z' }),
        makeMsg('m2', { userId: 'u1', userName: 'Aarav Patel', timestamp: '2026-12-26T10:00:04.000Z' }),
        makeMsg('m3', {
          userId: 'u1',
          userName: 'Aarav Patel',
          timestamp: '2026-12-26T10:00:06.000Z',
          replyTo: { kind: 'ball', id: 'ball-10', seq: 10, label: 'SIX!', snippet: 'Big hit' },
        }),
      ],
      [sixBall, sixBall],
      [],
    );

    const events = timeline.filter((t) => t.kind === 'event');
    expect(events).toHaveLength(1);

    const msgs = timeline.filter((t) => t.kind === 'message');
    expect(msgs).toHaveLength(3);
    expect(msgs[0].isGrouped).toBe(false);
    expect(msgs[1].isGrouped).toBe(true);
    expect(msgs[2].isGrouped).toBe(false);
  });

  it('computes initials cleanly from display name', () => {
    expect(getInitials('Aarav Patel')).toBe('AP');
    expect(getInitials('Virat')).toBe('VI');
    expect(getInitials('  ')).toBe('F');
  });

  it('computes Crowd Pulse transparently from recent activity only', () => {
    const now = new Date('2026-12-26T10:01:00.000Z').getTime();
    const quiet = computeCrowdPulse([makeMsg('m1', { timestamp: '2026-12-26T10:00:50.000Z' })], now);
    expect(quiet.level).toBe('QUIET');
    expect(quiet.score).toBe(2);

    const building = computeCrowdPulse(
      [
        makeMsg('m1', {
          timestamp: '2026-12-26T10:00:45.000Z',
          reactions: [{ emoji: '🔥', count: 3, userIds: ['a', 'b', 'c'] }],
        }),
        makeMsg('m2', { timestamp: '2026-12-26T10:00:50.000Z' }),
      ],
      now,
    );
    expect(building.level).toBe('BUILDING');
    expect(building.score).toBe(7);

    const electric = computeCrowdPulse(
      [
        makeMsg('m1', {
          timestamp: '2026-12-26T10:00:55.000Z',
          reactions: [{ emoji: '🔥', count: 6, userIds: ['1', '2', '3', '4', '5', '6'] }],
        }),
        makeMsg('m2', { timestamp: '2026-12-26T10:00:56.000Z' }),
        makeMsg('m3', { timestamp: '2026-12-26T10:00:57.000Z' }),
        makeMsg('old', {
          timestamp: '2026-12-26T09:50:00.000Z',
          reactions: [{ emoji: '❤️', count: 99, userIds: [] }],
        }),
      ],
      now,
    );
    expect(electric.level).toBe('ELECTRIC');
    expect(electric.recentMessages).toBe(3);
    expect(electric.recentReactions).toBe(6);
  });
});
