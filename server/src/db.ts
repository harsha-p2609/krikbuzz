import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type {
  BallEvent,
  ChatMessage,
  ChatReactionSummary,
  ChatReplyRef,
  ExtraType,
  InningsSummary,
  LeaderboardEntry,
  MatchSummary,
  PredictionBucket,
  PredictionRecord,
  PublicUser,
  ReactionEmoji,
  StoredUser,
  TeamInfo,
  UserRole,
} from './types.js';
import { hashPassword } from './auth.js';
import { scorePrediction } from './cricketMath.js';
import { DuplicateEntryError, isDuplicateEntryError, type IKrikbuzzDatabase } from './dbTypes.js';

interface SqlRow {
  [key: string]: unknown;
}

export class KrikbuzzDatabase implements IKrikbuzzDatabase {
  readonly driver = 'sqlite' as const;
  readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      const dir = path.dirname(path.resolve(dbPath));
      fs.mkdirSync(dir, { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.migrate();
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('fan', 'admin')),
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS matches (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        series TEXT NOT NULL,
        venue TEXT NOT NULL,
        format TEXT NOT NULL,
        overs_limit INTEGER NOT NULL,
        status TEXT NOT NULL,
        team_a_json TEXT NOT NULL,
        team_b_json TEXT NOT NULL,
        toss TEXT,
        started_at TEXT,
        is_demo INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS balls (
        match_id TEXT NOT NULL,
        seq INTEGER NOT NULL,
        innings INTEGER NOT NULL,
        over INTEGER NOT NULL,
        ball_in_over INTEGER NOT NULL,
        batting_team TEXT NOT NULL,
        bowling_team TEXT NOT NULL,
        batter TEXT NOT NULL,
        non_striker TEXT NOT NULL,
        bowler TEXT NOT NULL,
        runs_off_bat INTEGER NOT NULL,
        extra_runs INTEGER NOT NULL,
        total_runs INTEGER NOT NULL,
        extra_type TEXT,
        is_legal INTEGER NOT NULL,
        is_wicket INTEGER NOT NULL,
        wicket_type TEXT,
        dismissed_batter TEXT,
        fielder TEXT,
        commentary TEXT,
        commentary_status TEXT NOT NULL DEFAULT 'pending',
        timestamp TEXT NOT NULL,
        PRIMARY KEY (match_id, seq),
        FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_balls_match_innings_over
        ON balls (match_id, innings, over);

      CREATE TABLE IF NOT EXISTS predictions (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_name TEXT NOT NULL,
        innings INTEGER NOT NULL,
        over INTEGER NOT NULL,
        bucket TEXT NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
        status TEXT NOT NULL CHECK (status IN ('locked', 'scored')),
        actual_runs INTEGER,
        actual_bucket TEXT,
        points INTEGER,
        created_at TEXT NOT NULL,
        UNIQUE (match_id, user_id, innings, over),
        FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_predictions_match_status
        ON predictions (match_id, status);

      CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_name TEXT NOT NULL,
        role TEXT NOT NULL,
        text TEXT NOT NULL,
        reply_to_json TEXT,
        timestamp TEXT NOT NULL,
        FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_chat_match_time
        ON chat_messages (match_id, timestamp);

      CREATE TABLE IF NOT EXISTS chat_reactions (
        message_id TEXT NOT NULL,
        match_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        emoji TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (message_id, user_id, emoji),
        FOREIGN KEY (message_id) REFERENCES chat_messages(id) ON DELETE CASCADE,
        FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_chat_reactions_match_msg
        ON chat_reactions (match_id, message_id);

      CREATE TABLE IF NOT EXISTS innings_summaries (
        match_id TEXT NOT NULL,
        innings INTEGER NOT NULL,
        batting_team TEXT NOT NULL,
        score TEXT NOT NULL,
        highlights_json TEXT NOT NULL,
        generated_at TEXT NOT NULL,
        PRIMARY KEY (match_id, innings),
        FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
      );
    `);

    // Safe additive migration for pre-existing chat_messages tables.
    const cols = this.db.prepare(`PRAGMA table_info(chat_messages)`).all() as SqlRow[];
    if (!cols.some((c) => String(c.name) === 'reply_to_json')) {
      this.db.exec(`ALTER TABLE chat_messages ADD COLUMN reply_to_json TEXT;`);
    }
  }

  async close(): Promise<void> {
    this.db.close();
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
      this.db
        .prepare(
          `INSERT INTO users (id, email, name, password_hash, role, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(id, cleanEmail, cleanName, passwordHash, input.role, createdAt);
    } catch (err) {
      if (isDuplicateEntryError(err)) {
        throw new DuplicateEntryError('An account with this email already exists.');
      }
      throw err;
    }

    return { id, email: cleanEmail, name: cleanName, role: input.role, createdAt };
  }

  async findUserByEmail(email: string): Promise<StoredUser | null> {
    const row = this.db
      .prepare(`SELECT * FROM users WHERE email = ?`)
      .get(email.trim().toLowerCase()) as SqlRow | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      email: String(row.email),
      name: String(row.name),
      passwordHash: String(row.password_hash),
      role: String(row.role) as UserRole,
      createdAt: String(row.created_at),
    };
  }

  async findUserById(id: string): Promise<PublicUser | null> {
    const row = this.db
      .prepare(`SELECT id, email, name, role, created_at FROM users WHERE id = ?`)
      .get(id) as SqlRow | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      email: String(row.email),
      name: String(row.name),
      role: String(row.role) as UserRole,
      createdAt: String(row.created_at),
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

    this.db
      .prepare(
        `INSERT INTO matches (
          id, title, series, venue, format, overs_limit, status,
          team_a_json, team_b_json, toss, started_at, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        demo.id,
        demo.title,
        demo.series,
        demo.venue,
        demo.format,
        demo.oversLimit,
        demo.status,
        JSON.stringify(demo.teamA),
        JSON.stringify(demo.teamB),
        demo.toss || null,
        demo.startedAt || null,
        1,
      );

    return demo;
  }

  private mapMatch(row: SqlRow): MatchSummary {
    return {
      id: String(row.id),
      title: String(row.title),
      series: String(row.series),
      venue: String(row.venue),
      format: String(row.format),
      oversLimit: Number(row.overs_limit),
      status: String(row.status) as MatchSummary['status'],
      teamA: JSON.parse(String(row.team_a_json)) as TeamInfo,
      teamB: JSON.parse(String(row.team_b_json)) as TeamInfo,
      toss: row.toss ? String(row.toss) : undefined,
      startedAt: row.started_at ? String(row.started_at) : undefined,
      isDemo: Number(row.is_demo) === 1,
    };
  }

  async getMatches(): Promise<MatchSummary[]> {
    const rows = this.db
      .prepare(`SELECT * FROM matches ORDER BY is_demo DESC, started_at DESC`)
      .all() as SqlRow[];
    return rows.map((r) => this.mapMatch(r));
  }

  async getMatch(matchId: string): Promise<MatchSummary | null> {
    const row = this.db
      .prepare(`SELECT * FROM matches WHERE id = ?`)
      .get(matchId) as SqlRow | undefined;
    return row ? this.mapMatch(row) : null;
  }

  async resetDemoMatchState(matchId: string): Promise<void> {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare(`DELETE FROM balls WHERE match_id = ?`).run(matchId);
      this.db.prepare(`DELETE FROM predictions WHERE match_id = ?`).run(matchId);
      this.db.prepare(`DELETE FROM innings_summaries WHERE match_id = ?`).run(matchId);
      this.db
        .prepare(`UPDATE matches SET status = 'live', started_at = ? WHERE id = ?`)
        .run(new Date().toISOString(), matchId);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  // ---------------- Balls ----------------

  private mapBall(row: SqlRow): BallEvent {
    return {
      type: 'ball',
      matchId: String(row.match_id),
      seq: Number(row.seq),
      innings: Number(row.innings) as 1 | 2,
      over: Number(row.over),
      ballInOver: Number(row.ball_in_over),
      battingTeam: String(row.batting_team),
      bowlingTeam: String(row.bowling_team),
      batter: String(row.batter),
      nonStriker: String(row.non_striker),
      bowler: String(row.bowler),
      runsOffBat: Number(row.runs_off_bat),
      extraRuns: Number(row.extra_runs),
      totalRuns: Number(row.total_runs),
      extraType: row.extra_type ? (String(row.extra_type) as ExtraType) : null,
      isLegal: Number(row.is_legal) === 1,
      isWicket: Number(row.is_wicket) === 1,
      wicketType: row.wicket_type ? String(row.wicket_type) : null,
      dismissedBatter: row.dismissed_batter ? String(row.dismissed_batter) : null,
      fielder: row.fielder ? String(row.fielder) : null,
      commentary: row.commentary ? String(row.commentary) : null,
      commentaryStatus: String(row.commentary_status) === 'ready' ? 'ready' : 'pending',
      timestamp: String(row.timestamp),
    };
  }

  async insertBall(ball: Omit<BallEvent, 'seq'>): Promise<BallEvent> {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const row = this.db
        .prepare(`SELECT COALESCE(MAX(seq), 0) AS max_seq FROM balls WHERE match_id = ?`)
        .get(ball.matchId) as SqlRow;
      const nextSeq = Number(row.max_seq) + 1;

      this.db
        .prepare(
          `INSERT INTO balls (
            match_id, seq, innings, over, ball_in_over, batting_team, bowling_team,
            batter, non_striker, bowler, runs_off_bat, extra_runs, total_runs,
            extra_type, is_legal, is_wicket, wicket_type, dismissed_batter, fielder,
            commentary, commentary_status, timestamp
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          ball.matchId,
          nextSeq,
          ball.innings,
          ball.over,
          ball.ballInOver,
          ball.battingTeam,
          ball.bowlingTeam,
          ball.batter,
          ball.nonStriker,
          ball.bowler,
          ball.runsOffBat,
          ball.extraRuns,
          ball.totalRuns,
          ball.extraType,
          ball.isLegal ? 1 : 0,
          ball.isWicket ? 1 : 0,
          ball.wicketType,
          ball.dismissedBatter,
          ball.fielder,
          ball.commentary,
          ball.commentaryStatus,
          ball.timestamp,
        );

      this.db.exec('COMMIT');
      return { ...ball, seq: nextSeq };
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  async updateBallCommentary(matchId: string, seq: number, commentary: string): Promise<void> {
    this.db
      .prepare(
        `UPDATE balls SET commentary = ?, commentary_status = 'ready' WHERE match_id = ? AND seq = ?`,
      )
      .run(commentary, matchId, seq);
  }

  async getBallsSince(matchId: string, sinceSeq: number): Promise<BallEvent[]> {
    const safeSince = Math.max(0, Math.floor(Number.isFinite(sinceSeq) ? sinceSeq : 0));
    const rows = this.db
      .prepare(`SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC`)
      .all(matchId, safeSince) as SqlRow[];
    return rows.map((r) => this.mapBall(r));
  }

  async getAllBalls(matchId: string): Promise<BallEvent[]> {
    return this.getBallsSince(matchId, 0);
  }

  async hasOverStarted(matchId: string, innings: 1 | 2, over: number): Promise<boolean> {
    const row = this.db
      .prepare(
        `SELECT 1 AS found FROM balls WHERE match_id = ? AND innings = ? AND over = ? LIMIT 1`,
      )
      .get(matchId, innings, over) as SqlRow | undefined;
    return Boolean(row);
  }

  async getOverStats(
    matchId: string,
    innings: 1 | 2,
    over: number,
  ): Promise<{ runs: number; legalBalls: number }> {
    const row = this.db
      .prepare(
        `SELECT COALESCE(SUM(total_runs), 0) AS runs,
                COALESCE(SUM(CASE WHEN is_legal = 1 THEN 1 ELSE 0 END), 0) AS legal_balls
         FROM balls
         WHERE match_id = ? AND innings = ? AND over = ?`,
      )
      .get(matchId, innings, over) as SqlRow;
    return {
      runs: Number(row.runs),
      legalBalls: Number(row.legal_balls),
    };
  }

  // ---------------- Predictions & Leaderboard ----------------

  private mapPrediction(row: SqlRow): PredictionRecord {
    return {
      id: String(row.id),
      matchId: String(row.match_id),
      userId: String(row.user_id),
      userName: String(row.user_name),
      innings: Number(row.innings) as 1 | 2,
      over: Number(row.over),
      bucket: String(row.bucket) as PredictionBucket,
      status: String(row.status) as PredictionRecord['status'],
      actualRuns: row.actual_runs !== null && row.actual_runs !== undefined ? Number(row.actual_runs) : undefined,
      actualBucket: row.actual_bucket ? (String(row.actual_bucket) as PredictionBucket) : undefined,
      points: row.points !== null && row.points !== undefined ? Number(row.points) : undefined,
      createdAt: String(row.created_at),
    };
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

    try {
      this.db
        .prepare(
          `INSERT INTO predictions (
            id, match_id, user_id, user_name, innings, over, bucket, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'locked', ?)`,
        )
        .run(
          id,
          input.matchId,
          input.userId,
          input.userName,
          input.innings,
          input.over,
          input.bucket,
          createdAt,
        );
    } catch (err) {
      if (isDuplicateEntryError(err)) {
        throw new DuplicateEntryError(
          `You already submitted a prediction for Innings ${input.innings}, Over ${input.over}.`,
        );
      }
      throw err;
    }

    return {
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
  }

  async getUserPredictions(matchId: string, userId: string): Promise<PredictionRecord[]> {
    const rows = this.db
      .prepare(
        `SELECT * FROM predictions WHERE match_id = ? AND user_id = ? ORDER BY innings ASC, over ASC`,
      )
      .all(matchId, userId) as SqlRow[];
    return rows.map((r) => this.mapPrediction(r));
  }

  async scoreOverPredictions(matchId: string, innings: 1 | 2, over: number): Promise<number> {
    const stats = await this.getOverStats(matchId, innings, over);
    if (stats.legalBalls < 6) return 0;

    const lockedRows = this.db
      .prepare(
        `SELECT id, bucket FROM predictions
         WHERE match_id = ? AND innings = ? AND over = ? AND status = 'locked'`,
      )
      .all(matchId, innings, over) as SqlRow[];

    if (lockedRows.length === 0) return 0;

    const updateStmt = this.db.prepare(
      `UPDATE predictions
       SET status = 'scored', actual_runs = ?, actual_bucket = ?, points = ?
       WHERE id = ?`,
    );

    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const row of lockedRows) {
        const result = scorePrediction(String(row.bucket) as PredictionBucket, stats.runs);
        updateStmt.run(stats.runs, result.actualBucket, result.points, String(row.id));
      }
      this.db.exec('COMMIT');
      return lockedRows.length;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  async getLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
    const rows = this.db
      .prepare(
        `SELECT user_id,
                user_name,
                SUM(COALESCE(points, 0)) AS total_points,
                SUM(CASE WHEN points = 10 THEN 1 ELSE 0 END) AS exact_hits,
                SUM(CASE WHEN points = 3 THEN 1 ELSE 0 END) AS adjacent_hits,
                COUNT(*) AS total_predictions
         FROM predictions
         WHERE match_id = ? AND status = 'scored'
         GROUP BY user_id, user_name
         ORDER BY total_points DESC, exact_hits DESC, user_name ASC`,
      )
      .all(matchId) as SqlRow[];

    return rows.map((row, idx) => ({
      rank: idx + 1,
      userId: String(row.user_id),
      userName: String(row.user_name),
      points: Number(row.total_points),
      exactHits: Number(row.exact_hits),
      adjacentHits: Number(row.adjacent_hits),
      totalPredictions: Number(row.total_predictions),
    }));
  }

  // ---------------- Chat ----------------

  async insertChatMessage(
    input: Omit<ChatMessage, 'id' | 'timestamp' | 'reactions'>,
  ): Promise<ChatMessage> {
    const msg: ChatMessage = {
      ...input,
      id: `chat-${crypto.randomUUID()}`,
      replyTo: input.replyTo ?? null,
      reactions: [],
      timestamp: new Date().toISOString(),
    };
    this.db
      .prepare(
        `INSERT INTO chat_messages (
          id, match_id, user_id, user_name, role, text, reply_to_json, timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        msg.id,
        msg.matchId,
        msg.userId,
        msg.userName,
        msg.role,
        msg.text,
        msg.replyTo ? JSON.stringify(msg.replyTo) : null,
        msg.timestamp,
      );
    return msg;
  }

  async getMessageReactions(matchId: string, messageId: string): Promise<ChatReactionSummary[]> {
    const rows = this.db
      .prepare(
        `SELECT emoji, user_id FROM chat_reactions
         WHERE match_id = ? AND message_id = ?
         ORDER BY created_at ASC`,
      )
      .all(matchId, messageId) as SqlRow[];

    const byEmoji = new Map<ReactionEmoji, string[]>();
    for (const row of rows) {
      const emoji = String(row.emoji) as ReactionEmoji;
      const list = byEmoji.get(emoji) || [];
      list.push(String(row.user_id));
      byEmoji.set(emoji, list);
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
    const msgExists = this.db
      .prepare(`SELECT 1 AS found FROM chat_messages WHERE id = ? AND match_id = ? LIMIT 1`)
      .get(messageId, matchId) as SqlRow | undefined;
    if (!msgExists) return null;

    const existing = this.db
      .prepare(
        `SELECT 1 AS found FROM chat_reactions
         WHERE message_id = ? AND user_id = ? AND emoji = ? LIMIT 1`,
      )
      .get(messageId, userId, emoji) as SqlRow | undefined;

    if (existing) {
      this.db
        .prepare(
          `DELETE FROM chat_reactions WHERE message_id = ? AND user_id = ? AND emoji = ?`,
        )
        .run(messageId, userId, emoji);
    } else {
      this.db
        .prepare(
          `INSERT INTO chat_reactions (message_id, match_id, user_id, emoji, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .run(messageId, matchId, userId, emoji, new Date().toISOString());
    }

    return this.getMessageReactions(matchId, messageId);
  }

  async getChatHistory(matchId: string, limit = 100): Promise<ChatMessage[]> {
    const safeLimit = Math.min(200, Math.max(1, Math.floor(limit)));
    const rows = this.db
      .prepare(
        `SELECT * FROM (
           SELECT * FROM chat_messages WHERE match_id = ? ORDER BY timestamp DESC LIMIT ?
         ) ORDER BY timestamp ASC`,
      )
      .all(matchId, safeLimit) as SqlRow[];

    if (rows.length === 0) return [];

    const reactionRows = this.db
      .prepare(
        `SELECT message_id, emoji, user_id FROM chat_reactions
         WHERE match_id = ? ORDER BY created_at ASC`,
      )
      .all(matchId) as SqlRow[];

    const reactionsByMsg = new Map<string, Map<ReactionEmoji, string[]>>();
    for (const r of reactionRows) {
      const msgId = String(r.message_id);
      const emoji = String(r.emoji) as ReactionEmoji;
      let emojiMap = reactionsByMsg.get(msgId);
      if (!emojiMap) {
        emojiMap = new Map();
        reactionsByMsg.set(msgId, emojiMap);
      }
      const list = emojiMap.get(emoji) || [];
      list.push(String(r.user_id));
      emojiMap.set(emoji, list);
    }

    return rows.map((row) => {
      const id = String(row.id);
      const emojiMap = reactionsByMsg.get(id);
      const reactions: ChatReactionSummary[] = emojiMap
        ? Array.from(emojiMap.entries()).map(([emoji, userIds]) => ({
            emoji,
            count: userIds.length,
            userIds,
          }))
        : [];
      let replyTo: ChatReplyRef | null = null;
      if (row.reply_to_json) {
        try {
          replyTo = JSON.parse(String(row.reply_to_json)) as ChatReplyRef;
        } catch {
          replyTo = null;
        }
      }
      return {
        id,
        matchId: String(row.match_id),
        userId: String(row.user_id),
        userName: String(row.user_name),
        role: String(row.role) as UserRole,
        text: String(row.text),
        replyTo,
        reactions,
        timestamp: String(row.timestamp),
      };
    });
  }

  // ---------------- Innings Summaries ----------------

  async saveSummary(matchId: string, summary: InningsSummary): Promise<void> {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO innings_summaries (
          match_id, innings, batting_team, score, highlights_json, generated_at
        ) VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        matchId,
        summary.innings,
        summary.battingTeam,
        summary.score,
        JSON.stringify(summary.highlights),
        summary.generatedAt,
      );
  }

  async getSummaries(matchId: string): Promise<InningsSummary[]> {
    const rows = this.db
      .prepare(`SELECT * FROM innings_summaries WHERE match_id = ? ORDER BY innings ASC`)
      .all(matchId) as SqlRow[];

    return rows.map((row) => ({
      innings: Number(row.innings) as 1 | 2,
      battingTeam: String(row.batting_team),
      score: String(row.score),
      highlights: JSON.parse(String(row.highlights_json)) as string[],
      generatedAt: String(row.generated_at),
    }));
  }
}
