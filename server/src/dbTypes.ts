import type {
  BallEvent,
  ChatMessage,
  ChatReactionSummary,
  InningsSummary,
  LeaderboardEntry,
  MatchSummary,
  PredictionBucket,
  PredictionRecord,
  PublicUser,
  ReactionEmoji,
  StoredUser,
  UserRole,
} from './types.js';

export type DbDriver = 'mongodb' | 'sqlite';

export class DuplicateEntryError extends Error {
  constructor(message = 'Duplicate entry.') {
    super(message);
    this.name = 'DuplicateEntryError';
  }
}

export function isDuplicateEntryError(err: unknown): boolean {
  if (err instanceof DuplicateEntryError) return true;
  if (err && typeof err === 'object') {
    const rec = err as { code?: unknown; message?: unknown };
    if (rec.code === 11000) return true;
    if (typeof rec.message === 'string' && rec.message.includes('UNIQUE constraint')) return true;
  }
  return false;
}

export interface IKrikbuzzDatabase {
  readonly driver: DbDriver;
  close(): Promise<void>;

  // Users
  seedAdmin(name: string, email: string, password: string): Promise<void>;
  seedDemoFan(name: string, email: string, password: string): Promise<void>;
  createUser(input: {
    id?: string;
    name: string;
    email: string;
    password: string;
    role: UserRole;
  }): Promise<PublicUser>;
  findUserByEmail(email: string): Promise<StoredUser | null>;
  findUserById(id: string): Promise<PublicUser | null>;

  // Matches
  ensureDemoMatch(oversLimit: number): Promise<MatchSummary>;
  getMatches(): Promise<MatchSummary[]>;
  getMatch(matchId: string): Promise<MatchSummary | null>;
  resetDemoMatchState(matchId: string): Promise<void>;

  // Balls
  insertBall(ball: Omit<BallEvent, 'seq'>): Promise<BallEvent>;
  updateBallCommentary(matchId: string, seq: number, commentary: string): Promise<void>;
  getBallsSince(matchId: string, sinceSeq: number): Promise<BallEvent[]>;
  getAllBalls(matchId: string): Promise<BallEvent[]>;
  hasOverStarted(matchId: string, innings: 1 | 2, over: number): Promise<boolean>;
  getOverStats(
    matchId: string,
    innings: 1 | 2,
    over: number,
  ): Promise<{ runs: number; legalBalls: number }>;

  // Predictions & leaderboard
  createPrediction(input: {
    matchId: string;
    userId: string;
    userName: string;
    innings: 1 | 2;
    over: number;
    bucket: PredictionBucket;
  }): Promise<PredictionRecord>;
  getUserPredictions(matchId: string, userId: string): Promise<PredictionRecord[]>;
  scoreOverPredictions(matchId: string, innings: 1 | 2, over: number): Promise<number>;
  getLeaderboard(matchId: string): Promise<LeaderboardEntry[]>;

  // Chat & reactions
  insertChatMessage(input: Omit<ChatMessage, 'id' | 'timestamp' | 'reactions'>): Promise<ChatMessage>;
  getMessageReactions(matchId: string, messageId: string): Promise<ChatReactionSummary[]>;
  toggleChatReaction(
    matchId: string,
    messageId: string,
    userId: string,
    emoji: ReactionEmoji,
  ): Promise<ChatReactionSummary[] | null>;
  getChatHistory(matchId: string, limit?: number): Promise<ChatMessage[]>;

  // Innings summaries
  saveSummary(matchId: string, summary: InningsSummary): Promise<void>;
  getSummaries(matchId: string): Promise<InningsSummary[]>;
}
