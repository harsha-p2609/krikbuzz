import crypto from 'node:crypto';
import { MongoClient, type Collection, type Db } from 'mongodb';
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
import { hashPassword } from './auth.js';
import { scorePrediction } from './cricketMath.js';
import { DuplicateEntryError, isDuplicateEntryError, type IKrikbuzzDatabase } from './dbTypes.js';

interface CounterDoc {
  _id: string;
  seq: number;
}

interface UserDoc extends StoredUser {
  _id: string;
}

interface MatchDoc extends MatchSummary {
  _id: string;
}

interface BallDoc extends BallEvent {
  _id: string;
}

interface PredictionDoc extends PredictionRecord {
  _id: string;
}

interface ChatMessageDoc extends Omit<ChatMessage, 'reactions'> {
  _id: string;
}

interface ChatReactionDoc {
  _id: string;
  messageId: string;
  matchId: string;
  userId: string;
  emoji: ReactionEmoji;
  createdAt: string;
}

interface InningsSummaryDoc extends InningsSummary {
  _id: string;
  matchId: string;
}

export class MongoKrikbuzzDatabase implements IKrikbuzzDatabase {
  readonly driver = 'mongodb' as const;

  private readonly client: MongoClient;
  private db!: Db;
  private counters!: Collection<CounterDoc>;
  private users!: Collection<UserDoc>;
  private matches!: Collection<MatchDoc>;
  private balls!: Collection<BallDoc>;
  private predictions!: Collection<PredictionDoc>;
  private chatMessages!: Collection<ChatMessageDoc>;
  private chatReactions!: Collection<ChatReactionDoc>;
  private summaries!: Collection<InningsSummaryDoc>;

  constructor(
    private readonly uri: string,
    private readonly dbName = 'krikbuzz_live',
  ) {
    this.client = new MongoClient(this.uri, {
      maxPoolSize: 20,
      serverSelectionTimeoutMS: 8000,
    });
  }

  async connect(): Promise<void> {
    await this.client.connect();
    this.db = this.client.db(this.dbName);

    this.counters = this.db.collection<CounterDoc>('counters');
    this.users = this.db.collection<UserDoc>('users');
    this.matches = this.db.collection<MatchDoc>('matches');
    this.balls = this.db.collection<BallDoc>('balls');
    this.predictions = this.db.collection<PredictionDoc>('predictions');
    this.chatMessages = this.db.collection<ChatMessageDoc>('chat_messages');
    this.chatReactions = this.db.collection<ChatReactionDoc>('chat_reactions');
    this.summaries = this.db.collection<InningsSummaryDoc>('innings_summaries');

    await this.ensureIndexes();
  }

  private async ensureIndexes(): Promise<void> {
    await Promise.all([
      this.users.createIndex({ email: 1 }, { unique: true }),
      this.matches.createIndex({ isDemo: -1, startedAt: -1 }),
      this.balls.createIndex({ matchId: 1, seq: 1 }, { unique: true }),
      this.balls.createIndex({ matchId: 1, innings: 1, over: 1 }),
      this.predictions.createIndex(
        { matchId: 1, userId: 1, innings: 1, over: 1 },
        { unique: true },
      ),
      this.predictions.createIndex({ matchId: 1, status: 1 }),
      this.chatMessages.createIndex({ matchId: 1, timestamp: -1 }),
      this.chatReactions.createIndex(
        { messageId: 1, userId: 1, emoji: 1 },
        { unique: true },
      ),
      this.chatReactions.createIndex({ matchId: 1, messageId: 1, createdAt: 1 }),
      this.summaries.createIndex({ matchId: 1, innings: 1 }, { unique: true }),
    ]);
  }

  async close(): Promise<void> {
    await this.client.close();
  }

  // ---------------- Users ----------------

  async seedAdmin(name: string, email: string, password: string): Promise<void> {
    const cleanEmail = email.trim().toLowerCase();
    const existing = await this.findUserByEmail(cleanEmail);
    if (existing) return;
    await this.createUser({
      id: 'user-admin-seed',
      name: name.trim() || 'Match Admin',
      email: cleanEmail,
      password,
      role: 'admin',
    });
  }

  async seedDemoFan(name: string, email: string, password: string): Promise<void> {
    const cleanEmail = email.trim().toLowerCase();
    const existing = await this.findUserByEmail(cleanEmail);
    if (existing) return;
    await this.createUser({
      id: 'user-fan-seed',
      name: name.trim() || 'Demo Fan',
      email: cleanEmail,
      password,
      role: 'fan',
    });
  }

  async createUser(input: {
    id?: string;
    name: string;
    email: string;
    password: string;
    role: UserRole;
  }): Promise<PublicUser> {
    const id = input.id || `user-${crypto.randomUUID()}`;
    const cleanEmail = input.email.trim().toLowerCase();
    const cleanName = input.name.trim();
    const createdAt = new Date().toISOString();
    const passwordHash = hashPassword(input.password);

    try {
      await this.users.insertOne({
        _id: id,
        id,
        email: cleanEmail,
        name: cleanName,
        passwordHash,
        role: input.role,
        createdAt,
      });
    } catch (err) {
      if (isDuplicateEntryError(err)) {
        throw new DuplicateEntryError('An account with this email already exists.');
      }
      throw err;
    }

    return { id, email: cleanEmail, name: cleanName, role: input.role, createdAt };
  }

  async findUserByEmail(email: string): Promise<StoredUser | null> {
    const doc = await this.users.findOne({ email: email.trim().toLowerCase() });
    if (!doc) return null;
    return {
      id: doc.id,
      email: doc.email,
      name: doc.name,
      passwordHash: doc.passwordHash,
      role: doc.role,
      createdAt: doc.createdAt,
    };
  }

  async findUserById(id: string): Promise<PublicUser | null> {
    const doc = await this.users.findOne(
      { _id: id },
      { projection: { passwordHash: 0, _id: 0 } },
    );
    if (!doc) return null;
    return {
      id: doc.id,
      email: doc.email,
      name: doc.name,
      role: doc.role,
      createdAt: doc.createdAt,
    };
  }

  // ---------------- Matches ----------------

  async ensureDemoMatch(oversLimit: number): Promise<MatchSummary> {
    const existing = await this.getMatch('demo');
    if (existing) return existing;

    const demo: MatchSummary = {
      id: 'demo',
      title: 'Mumbai Strikers vs Bengaluru XI',
      series: 'Krikbuzz Live Demo Cup',
      venue: 'Wankhede Ground, Mumbai',
      format: 'T20',
      oversLimit,
      status: 'live',
      teamA: { code: 'MUM', name: 'Mumbai Strikers', color: '#1D4ED8' },
      teamB: { code: 'BLR', name: 'Bengaluru XI', color: '#B91C1C' },
      toss: 'Mumbai Strikers won the toss and chose to bat',
      startedAt: new Date().toISOString(),
      isDemo: true,
    };

    await this.matches.updateOne(
      { _id: demo.id },
      { $setOnInsert: { _id: demo.id, ...demo } },
      { upsert: true },
    );
    return (await this.getMatch('demo')) || demo;
  }

  private stripMatch(doc: MatchDoc): MatchSummary {
    return {
      id: doc.id,
      title: doc.title,
      series: doc.series,
      venue: doc.venue,
      format: doc.format,
      oversLimit: doc.oversLimit,
      status: doc.status,
      teamA: doc.teamA,
      teamB: doc.teamB,
      ...(doc.toss ? { toss: doc.toss } : {}),
      ...(doc.startedAt ? { startedAt: doc.startedAt } : {}),
      isDemo: Boolean(doc.isDemo),
    };
  }

  async getMatches(): Promise<MatchSummary[]> {
    const docs = await this.matches
      .find({})
      .sort({ isDemo: -1, startedAt: -1 })
      .toArray();
    return docs.map((d) => this.stripMatch(d));
  }

  async getMatch(matchId: string): Promise<MatchSummary | null> {
    const doc = await this.matches.findOne({ _id: matchId });
    return doc ? this.stripMatch(doc) : null;
  }

  async resetDemoMatchState(matchId: string): Promise<void> {
    await Promise.all([
      this.balls.deleteMany({ matchId }),
      this.predictions.deleteMany({ matchId }),
      this.summaries.deleteMany({ matchId }),
      this.counters.updateOne(
        { _id: `ball:${matchId}` },
        { $set: { seq: 0 } },
        { upsert: true },
      ),
      this.matches.updateOne(
        { _id: matchId },
        { $set: { status: 'live', startedAt: new Date().toISOString() } },
      ),
    ]);
  }

  // ---------------- Balls ----------------

  private stripBall(doc: BallDoc): BallEvent {
    const { _id: _omit, ...ball } = doc;
    return ball;
  }

  async insertBall(ball: Omit<BallEvent, 'seq'>): Promise<BallEvent> {
    const counter = await this.counters.findOneAndUpdate(
      { _id: `ball:${ball.matchId}` },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: 'after' },
    );
    const nextSeq = counter?.seq ?? 1;
    const record: BallEvent = { ...ball, seq: nextSeq };
    await this.balls.insertOne({
      _id: `${ball.matchId}:${nextSeq}`,
      ...record,
    });
    return record;
  }

  async updateBallCommentary(matchId: string, seq: number, commentary: string): Promise<void> {
    await this.balls.updateOne(
      { matchId, seq },
      { $set: { commentary, commentaryStatus: 'ready' } },
    );
  }

  async getBallsSince(matchId: string, sinceSeq: number): Promise<BallEvent[]> {
    const safeSince = Math.max(0, Math.floor(Number.isFinite(sinceSeq) ? sinceSeq : 0));
    const docs = await this.balls
      .find({ matchId, seq: { $gt: safeSince } })
      .sort({ seq: 1 })
      .toArray();
    return docs.map((d) => this.stripBall(d));
  }

  async getAllBalls(matchId: string): Promise<BallEvent[]> {
    return this.getBallsSince(matchId, 0);
  }

  async hasOverStarted(matchId: string, innings: 1 | 2, over: number): Promise<boolean> {
    const doc = await this.balls.findOne(
      { matchId, innings, over },
      { projection: { _id: 1 } },
    );
    return Boolean(doc);
  }

  async getOverStats(
    matchId: string,
    innings: 1 | 2,
    over: number,
  ): Promise<{ runs: number; legalBalls: number }> {
    const result = await this.balls
      .aggregate<{ runs: number; legalBalls: number }>([
        { $match: { matchId, innings, over } },
        {
          $group: {
            _id: null,
            runs: { $sum: '$totalRuns' },
            legalBalls: {
              $sum: { $cond: ['$isLegal', 1, 0] },
            },
          },
        },
      ])
      .toArray();

    return {
      runs: result[0]?.runs ?? 0,
      legalBalls: result[0]?.legalBalls ?? 0,
    };
  }

  // ---------------- Predictions & Leaderboard ----------------

  private stripPrediction(doc: PredictionDoc): PredictionRecord {
    const { _id: _omit, ...rest } = doc;
    return rest;
  }

  async createPrediction(input: {
    matchId: string;
    userId: string;
    userName: string;
    innings: 1 | 2;
    over: number;
    bucket: PredictionBucket;
  }): Promise<PredictionRecord> {
    const id = `pred-${crypto.randomUUID()}`;
    const createdAt = new Date().toISOString();
    const record: PredictionRecord = {
      id,
      matchId: input.matchId,
      userId: input.userId,
      userName: input.userName,
      innings: input.innings,
      over: input.over,
      bucket: input.bucket,
      status: 'locked',
      createdAt,
    };

    try {
      await this.predictions.insertOne({ _id: id, ...record });
    } catch (err) {
      if (isDuplicateEntryError(err)) {
        throw new DuplicateEntryError(
          `You already submitted a prediction for Innings ${input.innings}, Over ${input.over}.`,
        );
      }
      throw err;
    }

    return record;
  }

  async getUserPredictions(matchId: string, userId: string): Promise<PredictionRecord[]> {
    const docs = await this.predictions
      .find({ matchId, userId })
      .sort({ innings: 1, over: 1 })
      .toArray();
    return docs.map((d) => this.stripPrediction(d));
  }

  async scoreOverPredictions(matchId: string, innings: 1 | 2, over: number): Promise<number> {
    const stats = await this.getOverStats(matchId, innings, over);
    if (stats.legalBalls < 6) return 0;

    const lockedDocs = await this.predictions
      .find({ matchId, innings, over, status: 'locked' })
      .toArray();
    if (lockedDocs.length === 0) return 0;

    const ops = lockedDocs.map((doc) => {
      const scored = scorePrediction(doc.bucket, stats.runs);
      return {
        updateOne: {
          filter: { _id: doc._id, status: 'locked' as const },
          update: {
            $set: {
              status: 'scored' as const,
              actualRuns: stats.runs,
              actualBucket: scored.actualBucket,
              points: scored.points,
            },
          },
        },
      };
    });

    const result = await this.predictions.bulkWrite(ops, { ordered: false });
    return result.modifiedCount;
  }

  async getLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
    const rows = await this.predictions
      .aggregate<{
        _id: { userId: string; userName: string };
        points: number;
        exactHits: number;
        adjacentHits: number;
        totalPredictions: number;
      }>([
        { $match: { matchId, status: 'scored' } },
        {
          $group: {
            _id: { userId: '$userId', userName: '$userName' },
            points: { $sum: { $ifNull: ['$points', 0] } },
            exactHits: { $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] } },
            adjacentHits: { $sum: { $cond: [{ $eq: ['$points', 3] }, 1, 0] } },
            totalPredictions: { $sum: 1 },
          },
        },
        { $sort: { points: -1, exactHits: -1, '_id.userName': 1 } },
      ])
      .toArray();

    return rows.map((row, idx) => ({
      rank: idx + 1,
      userId: row._id.userId,
      userName: row._id.userName,
      points: row.points,
      exactHits: row.exactHits,
      adjacentHits: row.adjacentHits,
      totalPredictions: row.totalPredictions,
    }));
  }

  // ---------------- Chat & Reactions ----------------

  async insertChatMessage(
    input: Omit<ChatMessage, 'id' | 'timestamp' | 'reactions'>,
  ): Promise<ChatMessage> {
    const id = `chat-${crypto.randomUUID()}`;
    const timestamp = new Date().toISOString();
    const doc: ChatMessageDoc = {
      _id: id,
      id,
      matchId: input.matchId,
      userId: input.userId,
      userName: input.userName,
      role: input.role,
      text: input.text,
      replyTo: input.replyTo ?? null,
      timestamp,
    };
    await this.chatMessages.insertOne(doc);
    const { _id: _omit, ...msg } = doc;
    return { ...msg, reactions: [] };
  }

  async getMessageReactions(matchId: string, messageId: string): Promise<ChatReactionSummary[]> {
    const docs = await this.chatReactions
      .find({ matchId, messageId })
      .sort({ createdAt: 1 })
      .toArray();

    const byEmoji = new Map<ReactionEmoji, string[]>();
    for (const d of docs) {
      const list = byEmoji.get(d.emoji) || [];
      list.push(d.userId);
      byEmoji.set(d.emoji, list);
    }

    return Array.from(byEmoji.entries()).map(([emoji, userIds]) => ({
      emoji,
      count: userIds.length,
      userIds,
    }));
  }

  async toggleChatReaction(
    matchId: string,
    messageId: string,
    userId: string,
    emoji: ReactionEmoji,
  ): Promise<ChatReactionSummary[] | null> {
    const exists = await this.chatMessages.findOne(
      { _id: messageId, matchId },
      { projection: { _id: 1 } },
    );
    if (!exists) return null;

    const deleted = await this.chatReactions.deleteOne({ messageId, userId, emoji });
    if (deleted.deletedCount === 0) {
      try {
        await this.chatReactions.insertOne({
          _id: `${messageId}:${userId}:${emoji}`,
          messageId,
          matchId,
          userId,
          emoji,
          createdAt: new Date().toISOString(),
        });
      } catch (err) {
        if (!isDuplicateEntryError(err)) throw err;
      }
    }

    return this.getMessageReactions(matchId, messageId);
  }

  async getChatHistory(matchId: string, limit = 100): Promise<ChatMessage[]> {
    const safeLimit = Math.min(200, Math.max(1, Math.floor(limit)));
    const docs = await this.chatMessages
      .find({ matchId })
      .sort({ timestamp: -1 })
      .limit(safeLimit)
      .toArray();

    if (docs.length === 0) return [];
    docs.reverse();

    const messageIds = docs.map((d) => d.id);
    const reactionDocs = await this.chatReactions
      .find({ matchId, messageId: { $in: messageIds } })
      .sort({ createdAt: 1 })
      .toArray();

    const reactionsByMsg = new Map<string, Map<ReactionEmoji, string[]>>();
    for (const r of reactionDocs) {
      let emojiMap = reactionsByMsg.get(r.messageId);
      if (!emojiMap) {
        emojiMap = new Map();
        reactionsByMsg.set(r.messageId, emojiMap);
      }
      const list = emojiMap.get(r.emoji) || [];
      list.push(r.userId);
      emojiMap.set(r.emoji, list);
    }

    return docs.map((doc) => {
      const emojiMap = reactionsByMsg.get(doc.id);
      const reactions: ChatReactionSummary[] = emojiMap
        ? Array.from(emojiMap.entries()).map(([emoji, userIds]) => ({
            emoji,
            count: userIds.length,
            userIds,
          }))
        : [];
      return {
        id: doc.id,
        matchId: doc.matchId,
        userId: doc.userId,
        userName: doc.userName,
        role: doc.role,
        text: doc.text,
        replyTo: doc.replyTo ?? null,
        reactions,
        timestamp: doc.timestamp,
      };
    });
  }

  // ---------------- Innings Summaries ----------------

  async saveSummary(matchId: string, summary: InningsSummary): Promise<void> {
    const id = `${matchId}:${summary.innings}`;
    await this.summaries.replaceOne(
      { _id: id },
      { matchId, ...summary },
      { upsert: true },
    );
  }

  async getSummaries(matchId: string): Promise<InningsSummary[]> {
    const docs = await this.summaries
      .find({ matchId })
      .sort({ innings: 1 })
      .toArray();
    return docs.map((d) => ({
      innings: d.innings,
      battingTeam: d.battingTeam,
      score: d.score,
      highlights: d.highlights,
      generatedAt: d.generatedAt,
    }));
  }
}
