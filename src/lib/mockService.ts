import type {
  AskResponse,
  AuthResponse,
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
  ReactionEmoji,
  User,
} from '../types/cricket';
import {
  computeMatchState,
  getBucketForRuns,
  getOverRuns,
  isOverComplete,
  scorePrediction,
} from './cricketMath';

export class ApiError extends Error {
  status: number;
  code?: string;
  retryAfterSeconds?: number;

  constructor(message: string, status: number, code?: string, retryAfterSeconds?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const DEMO_MATCH: MatchSummary = {
  id: 'demo',
  title: 'Mumbai Strikers vs Bengaluru XI',
  series: 'Krikbuzz Live Demo Cup',
  venue: 'Wankhede Ground, Mumbai',
  format: 'T20',
  oversLimit: 5,
  status: 'live',
  teamA: { code: 'MUM', name: 'Mumbai Strikers', color: '#1D4ED8' },
  teamB: { code: 'BLR', name: 'Bengaluru XI', color: '#B91C1C' },
  toss: 'Mumbai Strikers won the toss and chose to bat',
  startedAt: new Date().toISOString(),
  isDemo: true,
};

const LINEUPS: Record<string, { batters: string[]; bowlers: string[]; fielders: string[] }> = {
  MUM: {
    batters: [
      'R. Sharma',
      'I. Kishan',
      'S. Yadav',
      'T. Varma',
      'H. Pandya',
      'T. David',
      'N. Dhir',
      'P. Chawla',
      'J. Bumrah',
      'G. Coetzee',
      'A. Madhwal',
    ],
    bowlers: ['J. Bumrah', 'H. Pandya', 'G. Coetzee', 'P. Chawla', 'A. Madhwal'],
    fielders: ['S. Yadav', 'T. Varma', 'I. Kishan', 'H. Pandya', 'T. David'],
  },
  BLR: {
    batters: [
      'V. Kohli',
      'F. du Plessis',
      'R. Patidar',
      'G. Maxwell',
      'C. Green',
      'D. Karthik',
      'M. Lomror',
      'K. Sharma',
      'M. Siraj',
      'Y. Dayal',
      'L. Ferguson',
    ],
    bowlers: ['M. Siraj', 'L. Ferguson', 'Y. Dayal', 'C. Green', 'K. Sharma'],
    fielders: ['V. Kohli', 'G. Maxwell', 'F. du Plessis', 'D. Karthik', 'R. Patidar'],
  },
};

const MODERATION_PATTERN = /\b(idiot|stupid|moron|dumb|trash|loser|shut\s+up|kill|die|hate\s+you|abuse|scammer|cheat)\b/i;

function buildFactualCommentary(ball: BallEvent): string {
  const overLabel = `${ball.over - 1}.${ball.ballInOver}`;
  if (ball.isWicket) {
    const dismissed = ball.dismissedBatter || ball.batter;
    const type = (ball.wicketType || 'out').toLowerCase();
    if (type === 'caught' && ball.fielder) {
      return `${overLabel}: Wicket. ${dismissed} caught by ${ball.fielder} off ${ball.bowler}.`;
    }
    if (type === 'run out') {
      return `${overLabel}: Wicket. ${dismissed} run out${ball.fielder ? ` by ${ball.fielder}` : ''}.`;
    }
    if (type === 'lbw') {
      return `${overLabel}: Wicket. ${dismissed} given lbw off ${ball.bowler}.`;
    }
    return `${overLabel}: Wicket. ${dismissed} bowled by ${ball.bowler}.`;
  }
  if (ball.extraType === 'wide') {
    return `${overLabel}: Wide ball from ${ball.bowler}, ${ball.extraRuns} extra run${ball.extraRuns === 1 ? '' : 's'} added.`;
  }
  if (ball.extraType === 'noball') {
    return ball.runsOffBat > 0
      ? `${overLabel}: No-ball from ${ball.bowler}. ${ball.batter} scores ${ball.runsOffBat} off the bat (${ball.totalRuns} total).`
      : `${overLabel}: No-ball from ${ball.bowler}, 1 extra run added.`;
  }
  if (ball.extraType === 'legbye') {
    return `${overLabel}: ${ball.extraRuns} leg-bye${ball.extraRuns === 1 ? '' : 's'} off ${ball.bowler}.`;
  }
  if (ball.extraType === 'bye') {
    return `${overLabel}: ${ball.extraRuns} bye${ball.extraRuns === 1 ? '' : 's'} off ${ball.bowler}.`;
  }
  if (ball.runsOffBat === 6) {
    return `${overLabel}: Six. ${ball.batter} clears the rope off ${ball.bowler}.`;
  }
  if (ball.runsOffBat === 4) {
    return `${overLabel}: Four. ${ball.batter} finds the boundary off ${ball.bowler}.`;
  }
  if (ball.runsOffBat === 0) {
    return `${overLabel}: Dot ball. ${ball.bowler} keeps ${ball.batter} quiet.`;
  }
  return `${overLabel}: ${ball.runsOffBat} run${ball.runsOffBat === 1 ? '' : 's'} taken by ${ball.batter} off ${ball.bowler}.`;
}

function createInningsSummary(
  match: MatchSummary,
  balls: BallEvent[],
  innings: 1 | 2,
): InningsSummary | null {
  const computed = computeMatchState(match, balls);
  const inn = innings === 1 ? computed.innings1 : computed.innings2;
  if (!inn) return null;

  const topBatter = [...inn.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const topBowler = [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)[0];
  const totalFours = inn.batters.reduce((sum, b) => sum + b.fours, 0);
  const totalSixes = inn.batters.reduce((sum, b) => sum + b.sixes, 0);

  const highlights: string[] = [
    `${inn.battingTeam} posted ${inn.runs}/${inn.wickets} in ${inn.overs} overs at ${inn.runRate.toFixed(2)} runs per over.`,
  ];

  if (topBatter) {
    highlights.push(
      `Top batter: ${topBatter.name} with ${topBatter.runs} off ${topBatter.balls} balls (${totalFours} fours and ${totalSixes} sixes by the team).`,
    );
  }
  if (topBowler) {
    highlights.push(
      `Leading bowler: ${topBowler.name} finished with ${topBowler.wickets}/${topBowler.runsConceded} in ${topBowler.overs} overs.`,
    );
  }

  return {
    innings,
    battingTeam: inn.battingTeam,
    score: `${inn.runs}/${inn.wickets} (${inn.overs})`,
    highlights: highlights.slice(0, 3),
    generatedAt: new Date().toISOString(),
  };
}

interface MockListener {
  onBall: (ball: BallEvent) => void;
  onChat: (message: ChatMessage) => void;
  onReaction?: (messageId: string, reactions: ChatReactionSummary[]) => void;
  onSummary: (summary: InningsSummary) => void;
  onLeaderboard: (entries: LeaderboardEntry[]) => void;
  onReset: () => void;
}

class LocalDemoEngine {
  private match: MatchSummary = DEMO_MATCH;
  private balls: BallEvent[] = [];
  private summaries: InningsSummary[] = [];
  private seq = 0;
  private innings: 1 | 2 = 1;
  private legalBallsInInnings = 0;
  private wicketsInInnings = 0;
  private strikerIdx = 0;
  private nonStrikerIdx = 1;
  private nextBatterIdx = 2;
  private bowlerCursor = 0;
  private seed = 42;
  private timer: number | null = null;
  private resetCooldownTicks = 0;

  private users: Array<User & { password: string }> = [
    {
      id: 'demo-admin',
      name: 'Match Admin',
      email: 'admin@krikbuzz.local',
      password: 'admin123',
      role: 'admin',
    },
  ];
  private tokens = new Map<string, string>();
  private predictions: PredictionRecord[] = [];
  private chatMessages: ChatMessage[] = [];
  private chatTimestampsByUser = new Map<string, number[]>();
  private listeners = new Set<MockListener>();

  constructor() {
    // Seed a crisp opening 8 deliveries so the match centre is immediately alive and readable.
    for (let i = 0; i < 8; i += 1) {
      this.generateNextBall(false);
    }
  }

  private rand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) % 4294967296;
    return this.seed / 4294967296;
  }

  private getTeams(): { batting: string; bowling: string } {
    if (this.innings === 1) {
      return { batting: this.match.teamA.code, bowling: this.match.teamB.code };
    }
    return { batting: this.match.teamB.code, bowling: this.match.teamA.code };
  }

  private startLoopIfNeeded(): void {
    if (this.timer !== null || typeof window === 'undefined') return;
    this.timer = window.setInterval(() => {
      if (this.listeners.size === 0) return;
      this.generateNextBall(true);
    }, 3000);
  }

  subscribe(listener: MockListener): () => void {
    this.listeners.add(listener);
    this.startLoopIfNeeded();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0 && this.timer !== null) {
        window.clearInterval(this.timer);
        this.timer = null;
      }
    };
  }

  getMatches(): MatchSummary[] {
    return [{ ...this.match }];
  }

  getBallsSince(matchId: string, sinceSeq: number): BallEvent[] {
    if (matchId !== this.match.id) return [];
    return this.balls.filter((b) => b.seq > sinceSeq);
  }

  getSummaries(): InningsSummary[] {
    return [...this.summaries];
  }

  getChatHistory(): ChatMessage[] {
    return [...this.chatMessages];
  }

  getLeaderboard(): LeaderboardEntry[] {
    const byUser = new Map<string, LeaderboardEntry>();
    for (const p of this.predictions) {
      if (p.status !== 'scored') continue;
      let entry = byUser.get(p.userId);
      if (!entry) {
        entry = {
          rank: 0,
          userId: p.userId,
          userName: p.userName,
          points: 0,
          exactHits: 0,
          adjacentHits: 0,
          totalPredictions: 0,
        };
        byUser.set(p.userId, entry);
      }
      entry.totalPredictions += 1;
      const pts = p.points ?? 0;
      entry.points += pts;
      if (pts === 10) entry.exactHits += 1;
      else if (pts === 3) entry.adjacentHits += 1;
    }

    return Array.from(byUser.values())
      .sort(
        (a, b) =>
          b.points - a.points ||
          b.exactHits - a.exactHits ||
          a.userName.localeCompare(b.userName),
      )
      .map((entry, idx) => ({ ...entry, rank: idx + 1 }));
  }

  getUserPredictions(userId: string): PredictionRecord[] {
    return this.predictions.filter((p) => p.userId === userId);
  }

  signup(email: string, password: string, name: string): AuthResponse {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new ApiError('Enter a valid email address.', 400);
    }
    if (password.length < 6) {
      throw new ApiError('Password must be at least 6 characters.', 400);
    }
    if (cleanName.length < 2) {
      throw new ApiError('Name must be at least 2 characters.', 400);
    }
    if (this.users.some((u) => u.email === cleanEmail)) {
      throw new ApiError('An account with this email already exists.', 409);
    }

    const newUser: User & { password: string } = {
      id: `user-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: cleanName,
      email: cleanEmail,
      password,
      role: 'fan',
    };
    this.users.push(newUser);
    const token = `mock.${newUser.id}.${Date.now()}`;
    this.tokens.set(token, newUser.id);
    const { password: _pw, ...publicUser } = newUser;
    return { token, user: publicUser };
  }

  login(email: string, password: string): AuthResponse {
    const cleanEmail = email.trim().toLowerCase();
    const found = this.users.find((u) => u.email === cleanEmail && u.password === password);
    if (!found) {
      throw new ApiError('Invalid email or password.', 401);
    }
    const token = `mock.${found.id}.${Date.now()}`;
    this.tokens.set(token, found.id);
    const { password: _pw, ...publicUser } = found;
    return { token, user: publicUser };
  }

  resolveUser(token: string | null): User | null {
    if (!token) return null;
    const userId = this.tokens.get(token);
    if (!userId) return null;
    const found = this.users.find((u) => u.id === userId);
    if (!found) return null;
    const { password: _pw, ...publicUser } = found;
    return publicUser;
  }

  submitPrediction(
    token: string | null,
    matchId: string,
    innings: 1 | 2,
    over: number,
    bucket: PredictionBucket,
  ): PredictionRecord {
    const user = this.resolveUser(token);
    if (!user) throw new ApiError('Sign in required to submit predictions.', 401);
    if (matchId !== this.match.id) throw new ApiError('Match not found.', 404);
    if (!['0-5', '6-10', '11+'].includes(bucket)) {
      throw new ApiError('Bucket must be 0-5, 6-10, or 11+.', 400);
    }
    if (over < 1 || over > this.match.oversLimit) {
      throw new ApiError(`Over must be between 1 and ${this.match.oversLimit}.`, 400);
    }

    const overStarted = this.balls.some((b) => b.innings === innings && b.over === over);
    if (overStarted) {
      throw new ApiError(`Over ${over} has already started and predictions are locked.`, 409);
    }

    const duplicate = this.predictions.some(
      (p) => p.userId === user.id && p.innings === innings && p.over === over,
    );
    if (duplicate) {
      throw new ApiError(`You already submitted a prediction for Innings ${innings}, Over ${over}.`, 409);
    }

    const record: PredictionRecord = {
      id: `pred-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      matchId,
      userId: user.id,
      userName: user.name,
      innings,
      over,
      bucket,
      status: 'locked',
      createdAt: new Date().toISOString(),
    };
    this.predictions.push(record);
    return record;
  }

  postChat(
    token: string | null,
    matchId: string,
    text: string,
    replyTo?: ChatReplyRef | null,
  ): ChatMessage {
    const user = this.resolveUser(token);
    if (!user) throw new ApiError('Sign in required to post in fan chat.', 401);
    if (matchId !== this.match.id) throw new ApiError('Match not found.', 404);

    const trimmed = text.trim();
    if (!trimmed) throw new ApiError('Message cannot be empty.', 400);
    if (trimmed.length > 280) throw new ApiError('Message must be 280 characters or fewer.', 400);

    const now = Date.now();
    const recent = (this.chatTimestampsByUser.get(user.id) || []).filter((t) => now - t < 10_000);
    if (recent.length >= 5) {
      const oldest = recent[0];
      const retryAfter = Math.max(1, Math.ceil((10_000 - (now - oldest)) / 1000));
      throw new ApiError(
        `Rate limit reached: max 5 messages per 10 seconds. Try again in ${retryAfter}s.`,
        429,
        'RATE_LIMIT',
        retryAfter,
      );
    }

    if (MODERATION_PATTERN.test(trimmed)) {
      throw new ApiError(
        'Message blocked by moderation policy. Keep discussion respectful and focused on the match.',
        422,
        'MODERATION_BLOCKED',
      );
    }

    recent.push(now);
    this.chatTimestampsByUser.set(user.id, recent);

    const msg: ChatMessage = {
      id: `chat-${now}-${Math.floor(Math.random() * 1000)}`,
      matchId,
      userId: user.id,
      userName: user.name,
      role: user.role,
      text: trimmed,
      replyTo: replyTo ?? null,
      reactions: [],
      timestamp: new Date(now).toISOString(),
    };
    this.chatMessages.push(msg);
    if (this.chatMessages.length > 200) {
      this.chatMessages = this.chatMessages.slice(-200);
    }

    for (const listener of this.listeners) {
      listener.onChat(msg);
    }
    return msg;
  }

  toggleChatReaction(
    token: string | null,
    matchId: string,
    messageId: string,
    emoji: ReactionEmoji,
  ): { messageId: string; reactions: ChatReactionSummary[] } {
    const user = this.resolveUser(token);
    if (!user) throw new ApiError('Sign in required to react to messages.', 401);
    if (matchId !== this.match.id) throw new ApiError('Match not found.', 404);
    const valid: ReactionEmoji[] = ['❤️', '🔥', '👏', '🏏', '😂'];
    if (!valid.includes(emoji)) throw new ApiError('Unsupported reaction emoji.', 400);

    const msg = this.chatMessages.find((m) => m.id === messageId);
    if (!msg) throw new ApiError('Message not found.', 404);

    const current = msg.reactions ? msg.reactions.map((r) => ({ ...r, userIds: [...r.userIds] })) : [];
    const existing = current.find((r) => r.emoji === emoji);
    if (existing) {
      if (existing.userIds.includes(user.id)) {
        existing.userIds = existing.userIds.filter((id) => id !== user.id);
      } else {
        existing.userIds.push(user.id);
      }
      existing.count = existing.userIds.length;
    } else {
      current.push({ emoji, count: 1, userIds: [user.id] });
    }
    const cleaned = current.filter((r) => r.count > 0);
    msg.reactions = cleaned;

    for (const listener of this.listeners) {
      listener.onReaction?.(messageId, cleaned);
    }
    return { messageId, reactions: cleaned };
  }

  askMatch(matchId: string, question: string): AskResponse {
    if (matchId !== this.match.id) throw new ApiError('Match not found.', 404);
    const q = question.trim().toLowerCase();
    if (!q) throw new ApiError('Enter a question about the match.', 400);

    const state = computeMatchState(this.match, this.balls);
    const active = state.activeInnings;
    if (!active) {
      return {
        answer: 'No deliveries have been recorded yet, so I cannot answer match statistics yet.',
        grounded: true,
        refused: true,
        dataPointsUsed: 0,
      };
    }

    const allBatters = [
      ...(state.innings1?.batters || []),
      ...(state.innings2?.batters || []),
    ];
    const allBowlers = [
      ...(state.innings1?.bowlers || []),
      ...(state.innings2?.bowlers || []),
    ];

    if (/top\s*scorer|most\s*runs|highest\s*score/.test(q)) {
      const top = [...allBatters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
      if (!top) {
        return { answer: 'No batting figures are available yet.', grounded: true, refused: true, dataPointsUsed: 0 };
      }
      return {
        answer: `${top.name} is the top scorer so far with ${top.runs} runs off ${top.balls} balls (${top.fours} fours, ${top.sixes} sixes, SR ${top.strikeRate.toFixed(1)}).`,
        grounded: true,
        dataPointsUsed: this.balls.length,
      };
    }

    if (/top\s*wicket|most\s*wickets|best\s*bowler|leading\s*bowler/.test(q)) {
      const top = [...allBowlers].sort(
        (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded,
      )[0];
      if (!top) {
        return { answer: 'No bowling figures are available yet.', grounded: true, refused: true, dataPointsUsed: 0 };
      }
      return {
        answer: `${top.name} leads the bowling figures with ${top.wickets} wicket${top.wickets === 1 ? '' : 's'} for ${top.runsConceded} runs in ${top.overs} overs (economy ${top.economy.toFixed(2)}).`,
        grounded: true,
        dataPointsUsed: this.balls.length,
      };
    }

    if (/run\s*rate|current\s*score|score|overs/.test(q)) {
      const reqPart =
        state.runsRequired !== null && state.ballsRemaining !== null
          ? ` ${active.battingTeam} need ${state.runsRequired} more run${state.runsRequired === 1 ? '' : 's'} from ${state.ballsRemaining} ball${state.ballsRemaining === 1 ? '' : 's'}.`
          : '';
      return {
        answer: `${active.battingTeam} are ${active.runs}/${active.wickets} after ${active.overs} overs at a run rate of ${active.runRate.toFixed(2)}.${reqPart}`,
        grounded: true,
        dataPointsUsed: this.balls.length,
      };
    }

    if (/six|sixes/.test(q)) {
      const totalSixes = this.balls.filter((b) => b.runsOffBat === 6).length;
      return {
        answer: `${totalSixes} six${totalSixes === 1 ? ' has' : 'es have'} been hit so far in the recorded deliveries.`,
        grounded: true,
        dataPointsUsed: this.balls.length,
      };
    }

    if (/four|fours|boundar/.test(q)) {
      const totalFours = this.balls.filter((b) => b.runsOffBat === 4).length;
      const totalSixes = this.balls.filter((b) => b.runsOffBat === 6).length;
      return {
        answer: `The recorded deliveries show ${totalFours} four${totalFours === 1 ? '' : 's'} and ${totalSixes} six${totalSixes === 1 ? '' : 'es'}.`,
        grounded: true,
        dataPointsUsed: this.balls.length,
      };
    }

    if (/extra|wide|no.?ball/.test(q)) {
      const totalExtras =
        (state.innings1?.extras.total || 0) + (state.innings2?.extras.total || 0);
      return {
        answer: `Total extras recorded across the match: ${totalExtras} (${active.battingTeam} current innings: ${active.extras.total}, with ${active.extras.wides} wides and ${active.extras.noballs} no-balls).`,
        grounded: true,
        dataPointsUsed: this.balls.length,
      };
    }

    if (/last\s*ball|recent/.test(q)) {
      const last = this.balls[this.balls.length - 1];
      return {
        answer: last.commentary || buildFactualCommentary(last),
        grounded: true,
        dataPointsUsed: 1,
      };
    }

    if (/wicket/.test(q)) {
      const totalWickets = this.balls.filter((b) => b.isWicket).length;
      const lastWicket = [...this.balls].reverse().find((b) => b.isWicket);
      return {
        answer: lastWicket
          ? `${totalWickets} wicket${totalWickets === 1 ? ' has' : 's have'} fallen. Most recent: ${lastWicket.dismissedBatter || lastWicket.batter} (${lastWicket.wicketType || 'out'}) off ${lastWicket.bowler}.`
          : 'No wickets have fallen in the recorded deliveries so far.',
        grounded: true,
        dataPointsUsed: this.balls.length,
      };
    }

    return {
      answer:
        'I can only answer from the stored ball-by-ball match records. I do not have data for that question (try asking about the score, run rate, top scorer, top bowler, wickets, boundaries, extras, or last ball).',
      grounded: true,
      refused: true,
      dataPointsUsed: this.balls.length,
    };
  }

  simulateAdminBall(token: string | null, matchId: string): BallEvent {
    const user = this.resolveUser(token);
    if (!user) throw new ApiError('Sign in required.', 401);
    if (user.role !== 'admin') throw new ApiError('Admin role required to trigger simulation.', 403);
    if (matchId !== this.match.id) throw new ApiError('Match not found.', 404);
    return this.generateNextBall(true);
  }

  private resetMatchLoop(): void {
    this.balls = [];
    this.summaries = [];
    this.predictions = [];
    this.innings = 1;
    this.legalBallsInInnings = 0;
    this.wicketsInInnings = 0;
    this.strikerIdx = 0;
    this.nonStrikerIdx = 1;
    this.nextBatterIdx = 2;
    this.bowlerCursor = 0;
    this.seq = 0;
    this.match = {
      ...this.match,
      status: 'live',
      startedAt: new Date().toISOString(),
    };
    for (const listener of this.listeners) {
      listener.onReset();
    }
  }

  private scoreCompletedOver(innings: 1 | 2, over: number): void {
    if (!isOverComplete(this.balls, innings, over)) return;
    const actualRuns = getOverRuns(this.balls, innings, over);
    let updated = false;

    for (const pred of this.predictions) {
      if (pred.status === 'locked' && pred.innings === innings && pred.over === over) {
        const result = scorePrediction(pred.bucket, actualRuns);
        pred.status = 'scored';
        pred.actualRuns = actualRuns;
        pred.actualBucket = result.actualBucket;
        pred.points = result.points;
        updated = true;
      }
    }

    if (updated) {
      const board = this.getLeaderboard();
      for (const listener of this.listeners) {
        listener.onLeaderboard(board);
      }
    }
  }

  private generateNextBall(emit: boolean): BallEvent {
    if (this.resetCooldownTicks > 0) {
      this.resetCooldownTicks -= 1;
      if (this.resetCooldownTicks === 0) {
        this.resetMatchLoop();
      } else {
        return this.balls[this.balls.length - 1];
      }
    }

    const stateBefore = computeMatchState(this.match, this.balls);
    if (stateBefore.resultText) {
      this.resetCooldownTicks = 2;
      return this.balls[this.balls.length - 1];
    }

    if (
      this.innings === 1 &&
      (this.legalBallsInInnings >= this.match.oversLimit * 6 || this.wicketsInInnings >= 10)
    ) {
      this.innings = 2;
      this.legalBallsInInnings = 0;
      this.wicketsInInnings = 0;
      this.strikerIdx = 0;
      this.nonStrikerIdx = 1;
      this.nextBatterIdx = 2;
      this.bowlerCursor = 0;
    }

    const { batting, bowling } = this.getTeams();
    const batLineup = LINEUPS[batting].batters;
    const bowlLineup = LINEUPS[bowling].bowlers;
    const fielders = LINEUPS[bowling].fielders;

    const over = Math.floor(this.legalBallsInInnings / 6) + 1;
    const bowler = bowlLineup[(over - 1 + this.bowlerCursor) % bowlLineup.length];
    const batter = batLineup[this.strikerIdx];
    const nonStriker = batLineup[this.nonStrikerIdx];

    const r = this.rand();
    let runsOffBat = 0;
    let extraRuns = 0;
    let extraType: ExtraType = null;
    let isLegal = true;
    let isWicket = false;
    let wicketType: string | null = null;
    let dismissedBatter: string | null = null;
    let fielder: string | null = null;

    if (r < 0.065) {
      extraType = 'wide';
      extraRuns = 1;
      isLegal = false;
    } else if (r < 0.09) {
      extraType = 'noball';
      extraRuns = 1;
      isLegal = false;
      runsOffBat = this.rand() < 0.35 ? 1 : 0;
    } else if (r < 0.125) {
      extraType = 'legbye';
      extraRuns = this.rand() < 0.7 ? 1 : 2;
      isLegal = true;
    } else if (r < 0.195) {
      isWicket = true;
      isLegal = true;
      const wr = this.rand();
      if (wr < 0.48) {
        wicketType = 'caught';
        fielder = fielders[Math.floor(this.rand() * fielders.length)];
      } else if (wr < 0.74) {
        wicketType = 'bowled';
      } else if (wr < 0.9) {
        wicketType = 'lbw';
      } else {
        wicketType = 'run out';
        fielder = fielders[Math.floor(this.rand() * fielders.length)];
      }
      dismissedBatter = batter;
    } else if (r < 0.42) {
      runsOffBat = 0;
    } else if (r < 0.71) {
      runsOffBat = 1;
    } else if (r < 0.8) {
      runsOffBat = 2;
    } else if (r < 0.92) {
      runsOffBat = 4;
    } else {
      runsOffBat = 6;
    }

    const totalRuns = runsOffBat + extraRuns;
    const ballInOver = isLegal
      ? (this.legalBallsInInnings % 6) + 1
      : (this.legalBallsInInnings % 6);

    if (isLegal) this.legalBallsInInnings += 1;
    if (isWicket) this.wicketsInInnings += 1;

    this.seq += 1;
    const ball: BallEvent = {
      type: 'ball',
      matchId: this.match.id,
      seq: this.seq,
      innings: this.innings,
      over,
      ballInOver,
      battingTeam: batting,
      bowlingTeam: bowling,
      batter,
      nonStriker,
      bowler,
      runsOffBat,
      extraRuns,
      totalRuns,
      extraType,
      isLegal,
      isWicket,
      wicketType,
      dismissedBatter,
      fielder,
      commentary: null,
      commentaryStatus: 'pending',
      timestamp: new Date().toISOString(),
    };
    // Attach factual commentary without delaying the live delivery frame.
    ball.commentary = buildFactualCommentary(ball);
    ball.commentaryStatus = 'ready';

    this.balls.push(ball);

    // Rotate strike for odd runs scored by bat or legbyes/byes.
    const runningRuns = extraType === 'wide' ? 0 : runsOffBat + (extraType === 'legbye' ? extraRuns : 0);
    if (isWicket) {
      if (this.nextBatterIdx < batLineup.length) {
        this.strikerIdx = this.nextBatterIdx;
        this.nextBatterIdx += 1;
      }
    } else if (runningRuns % 2 === 1) {
      const tmp = this.strikerIdx;
      this.strikerIdx = this.nonStrikerIdx;
      this.nonStrikerIdx = tmp;
    }

    // End of over strike swap and prediction scoring.
    if (isLegal && this.legalBallsInInnings % 6 === 0) {
      const tmp = this.strikerIdx;
      this.strikerIdx = this.nonStrikerIdx;
      this.nonStrikerIdx = tmp;
      this.scoreCompletedOver(this.innings, over);
    }

    // Check innings summary generation.
    const stateAfter = computeMatchState(this.match, this.balls);
    const activeAfter = this.innings === 1 ? stateAfter.innings1 : stateAfter.innings2;
    if (activeAfter?.isComplete && !this.summaries.some((s) => s.innings === this.innings)) {
      const summary = createInningsSummary(this.match, this.balls, this.innings);
      if (summary) {
        this.summaries.push(summary);
        if (emit) {
          for (const listener of this.listeners) {
            listener.onSummary(summary);
          }
        }
      }
    }

    if (emit) {
      for (const listener of this.listeners) {
        listener.onBall({ ...ball });
      }
    }

    return { ...ball };
  }
}

export const localDemoEngine = new LocalDemoEngine();

export function describeBucketRange(bucket: PredictionBucket): string {
  if (bucket === '0-5') return '0 to 5 runs';
  if (bucket === '6-10') return '6 to 10 runs';
  return '11 or more runs';
}

export { getBucketForRuns };
