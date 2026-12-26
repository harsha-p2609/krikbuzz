import type {
  BallEvent,
  ChatMessage,
  ChatReplyRef,
  InningsSummary,
  ReactionEmoji,
} from '../types/cricket';

export const CHAT_REACTIONS: ReactionEmoji[] = ['❤️', '🔥', '👏', '🏏', '😂'];

export type MatchMomentKind = 'six' | 'four' | 'wicket' | 'wide' | 'noball' | 'dot' | 'innings_break';

export interface BallTimelineEvent {
  kind: 'event';
  id: string;
  eventKind: MatchMomentKind;
  timestamp: string;
  seq?: number;
  title: string;
  subtitle: string;
  detail: string;
  overLabel?: string;
  replyRef?: ChatReplyRef;
}

export interface MessageTimelineItem {
  kind: 'message';
  id: string;
  timestamp: string;
  message: ChatMessage;
  isGrouped: boolean;
}

export type ChatTimelineEntry = BallTimelineEvent | MessageTimelineItem;

export function classifyBallMoment(ball: BallEvent): {
  eventKind: MatchMomentKind;
  title: string;
  subtitle: string;
} | null {
  if (ball.isWicket) {
    const dismissed = ball.dismissedBatter || ball.batter;
    return {
      eventKind: 'wicket',
      title: 'WICKET!',
      subtitle: `${dismissed} ${ball.wicketType ? `(${ball.wicketType})` : 'has to walk back'} off ${ball.bowler}`,
    };
  }
  if (ball.runsOffBat === 6) {
    return {
      eventKind: 'six',
      title: 'SIX!',
      subtitle: `${ball.batter} sends ${ball.bowler} over the boundary.`,
    };
  }
  if (ball.runsOffBat === 4) {
    return {
      eventKind: 'four',
      title: 'FOUR!',
      subtitle: `${ball.batter} finds the boundary off ${ball.bowler}.`,
    };
  }
  if (ball.extraType === 'wide') {
    return {
      eventKind: 'wide',
      title: 'WIDE BALL',
      subtitle: `${ball.bowler} concedes ${ball.extraRuns} extra run${ball.extraRuns === 1 ? '' : 's'}.`,
    };
  }
  if (ball.extraType === 'noball') {
    return {
      eventKind: 'noball',
      title: 'NO BALL',
      subtitle: `${ball.bowler} oversteps (${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'} added).`,
    };
  }
  if (ball.totalRuns === 0 && ball.isLegal) {
    return {
      eventKind: 'dot',
      title: 'DOT BALL',
      subtitle: `${ball.bowler} to ${ball.batter}, no run.`,
    };
  }
  return null;
}

/**
 * Merge real chat messages, persisted ball events, and innings summaries into
 * one deduplicated, chronologically ordered timeline.
 * Event IDs use deterministic keys (`ball-${seq}`, `summary-${innings}`) so
 * reconnect/replay never creates duplicate event cards.
 */
export function buildChatTimeline(
  messages: ChatMessage[],
  balls: BallEvent[],
  summaries: InningsSummary[],
): ChatTimelineEntry[] {
  const seenIds = new Set<string>();
  const raw: Array<BallTimelineEvent | { kind: 'message'; id: string; timestamp: string; message: ChatMessage }> = [];

  for (const ball of balls) {
    const info = classifyBallMoment(ball);
    if (!info) continue;
    const id = `ball-${ball.seq}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const overLabel = `${ball.over - 1}.${ball.ballInOver}`;
    raw.push({
      kind: 'event',
      id,
      eventKind: info.eventKind,
      timestamp: ball.timestamp,
      seq: ball.seq,
      title: info.title,
      subtitle: info.subtitle,
      detail: `${ball.battingTeam} · ${ball.bowler} to ${ball.batter}`,
      overLabel,
      replyRef: {
        kind: 'ball',
        id,
        seq: ball.seq,
        label: `${info.title} (${overLabel})`,
        snippet: info.subtitle,
      },
    });
  }

  for (const summary of summaries) {
    const id = `summary-${summary.innings}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    raw.push({
      kind: 'event',
      id,
      eventKind: 'innings_break',
      timestamp: summary.generatedAt,
      title: 'INNINGS BREAK',
      subtitle: `${summary.battingTeam} finished on ${summary.score}`,
      detail: summary.highlights[0] || 'End of innings.',
      replyRef: {
        kind: 'message',
        id,
        label: `Innings ${summary.innings} Break`,
        snippet: `${summary.battingTeam} ${summary.score}`,
      },
    });
  }

  for (const message of messages) {
    const id = `msg-${message.id}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    raw.push({
      kind: 'message',
      id,
      timestamp: message.timestamp,
      message,
    });
  }

  raw.sort((a, b) => {
    const tDiff = new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
    if (tDiff !== 0) return tDiff;
    if (a.kind === 'event' && b.kind === 'event') {
      return (a.seq ?? 0) - (b.seq ?? 0);
    }
    return a.id.localeCompare(b.id);
  });

  // Group consecutive chat messages from the same sender within 3 minutes.
  const finalEntries: ChatTimelineEntry[] = [];
  for (const entry of raw) {
    if (entry.kind === 'event') {
      finalEntries.push(entry);
      continue;
    }

    const prev = finalEntries[finalEntries.length - 1];
    const isGrouped =
      prev?.kind === 'message' &&
      prev.message.userId === entry.message.userId &&
      !entry.message.replyTo &&
      Math.abs(new Date(entry.timestamp).getTime() - new Date(prev.timestamp).getTime()) < 180_000;

    finalEntries.push({
      ...entry,
      isGrouped,
    });
  }

  return finalEntries;
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'F';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export type CrowdPulseLevel = 'QUIET' | 'BUILDING' | 'ELECTRIC';

export interface CrowdPulseState {
  level: CrowdPulseLevel;
  score: number;
  recentMessages: number;
  recentReactions: number;
  windowSeconds: number;
}

/**
 * Transparent excitement calculation driven strictly by real fan activity:
 *   score = (messages in last 60s * 2) + (total reactions on recent messages in last 60s * 1)
 *   QUIET    : score <= 4
 *   BUILDING : 5 <= score <= 11
 *   ELECTRIC : score >= 12
 */
export function computeCrowdPulse(
  messages: ChatMessage[],
  nowMs: number = Date.now(),
): CrowdPulseState {
  const windowMs = 60_000;
  let recentMessages = 0;
  let recentReactions = 0;

  for (const msg of messages) {
    const ts = new Date(msg.timestamp).getTime();
    if (Number.isFinite(ts) && nowMs - ts <= windowMs && nowMs - ts >= -5000) {
      recentMessages += 1;
      for (const r of msg.reactions || []) {
        recentReactions += r.count;
      }
    }
  }

  const score = recentMessages * 2 + recentReactions;
  const level: CrowdPulseLevel =
    score >= 12 ? 'ELECTRIC' : score >= 5 ? 'BUILDING' : 'QUIET';

  return {
    level,
    score,
    recentMessages,
    recentReactions,
    windowSeconds: 60,
  };
}
