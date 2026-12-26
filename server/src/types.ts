export type UserRole = 'fan' | 'admin';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt?: string;
}

export interface StoredUser extends PublicUser {
  passwordHash: string;
}

export type PredictionBucket = '0-5' | '6-10' | '11+';

export type ExtraType = 'wide' | 'noball' | 'bye' | 'legbye' | null;

export interface TeamInfo {
  code: string;
  name: string;
  color: string;
}

export type MatchStatus = 'live' | 'innings_break' | 'completed' | 'upcoming';

export interface MatchSummary {
  id: string;
  title: string;
  series: string;
  venue: string;
  format: string;
  oversLimit: number;
  status: MatchStatus;
  teamA: TeamInfo;
  teamB: TeamInfo;
  toss?: string;
  startedAt?: string;
  isDemo?: boolean;
}

export interface BallEvent {
  type: 'ball';
  matchId: string;
  seq: number;
  innings: 1 | 2;
  over: number;
  ballInOver: number;
  battingTeam: string;
  bowlingTeam: string;
  batter: string;
  nonStriker: string;
  bowler: string;
  runsOffBat: number;
  extraRuns: number;
  totalRuns: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
  dismissedBatter: string | null;
  fielder: string | null;
  commentary: string | null;
  commentaryStatus: 'pending' | 'ready';
  timestamp: string;
}

export interface BatterStats {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissal: string;
}

export interface BowlerStats {
  name: string;
  legalBalls: number;
  overs: string;
  maidens: number;
  runsConceded: number;
  wickets: number;
  economy: number;
}

export interface InningsState {
  innings: 1 | 2;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  extras: {
    total: number;
    wides: number;
    noballs: number;
    byes: number;
    legbyes: number;
  };
  batters: BatterStats[];
  bowlers: BowlerStats[];
  isComplete: boolean;
}

export interface ComputedMatchState {
  innings1: InningsState | null;
  innings2: InningsState | null;
  activeInnings: InningsState | null;
  target: number | null;
  runsRequired: number | null;
  ballsRemaining: number | null;
  requiredRunRate: number | null;
  resultText: string | null;
  lastSeq: number;
  totalBalls: number;
}

export interface PredictionRecord {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  innings: 1 | 2;
  over: number;
  bucket: PredictionBucket;
  status: 'locked' | 'scored';
  actualRuns?: number;
  actualBucket?: PredictionBucket;
  points?: number;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  userName: string;
  points: number;
  exactHits: number;
  adjacentHits: number;
  totalPredictions: number;
}

export type ReactionEmoji = '❤️' | '🔥' | '👏' | '🏏' | '😂';

export interface ChatReactionSummary {
  emoji: ReactionEmoji;
  count: number;
  userIds: string[];
}

export interface ChatReplyRef {
  kind: 'message' | 'ball';
  id: string;
  seq?: number;
  label: string;
  snippet: string;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  role: UserRole;
  text: string;
  timestamp: string;
  replyTo?: ChatReplyRef | null;
  reactions?: ChatReactionSummary[];
}

export interface InningsSummary {
  innings: 1 | 2;
  battingTeam: string;
  score: string;
  highlights: string[];
  generatedAt: string;
}

export interface AskResponse {
  answer: string;
  grounded: boolean;
  refused: boolean;
  dataPointsUsed: number;
}

export type HubEvent =
  | { kind: 'ball'; matchId: string; ball: BallEvent }
  | { kind: 'commentary'; matchId: string; seq: number; commentary: string }
  | { kind: 'chat'; matchId: string; message: ChatMessage }
  | { kind: 'chat_reaction'; matchId: string; messageId: string; reactions: ChatReactionSummary[] }
  | { kind: 'presence'; matchId: string; count: number }
  | { kind: 'leaderboard'; matchId: string; leaderboard: LeaderboardEntry[] }
  | { kind: 'innings_summary'; matchId: string; summary: InningsSummary }
  | { kind: 'match_reset'; matchId: string };

// ---------------- Real-Time Provider Match Types (strictly isolated from demo) ----------------

export type RealMatchCategory = 'live' | 'upcoming' | 'completed';

export type RealCompetitionGroup =
  | 'International'
  | 'IPL'
  | 'T20 Leagues'
  | 'Domestic'
  | 'Other';

export interface RealTeamInfo {
  name: string;
  shortName: string;
  img: string | null;
}

export interface RealInningsScore {
  inning: string;
  runs: number;
  wickets: number;
  overs: number;
}

export interface RealMatchSummary {
  id: string;
  name: string;
  tournament: string;
  competition: RealCompetitionGroup;
  matchType: string;
  statusText: string;
  category: RealMatchCategory;
  venue: string;
  dateTimeGMT: string | null;
  teams: RealTeamInfo[];
  scores: RealInningsScore[];
  matchStarted: boolean;
  matchEnded: boolean;
  isDemo: false;
}

export interface RealBattingRow {
  batter: string;
  dismissal: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
}

export interface RealBowlingRow {
  bowler: string;
  overs: number;
  maidens: number;
  runs: number;
  wickets: number;
  economy: number;
}

export interface RealInningsScorecard {
  inning: string;
  batting: RealBattingRow[];
  bowling: RealBowlingRow[];
  extrasText: string | null;
  totalsText: string | null;
}

export interface RealBallEvent {
  id: string;
  inning: string;
  over: string;
  runs: string;
  description: string;
}

export interface RealMatchesPayload {
  configured: boolean;
  provider: string;
  lastUpdated: string | null;
  cacheTtlSeconds: number;
  matches: RealMatchSummary[];
  rateLimited?: boolean;
  stale?: boolean;
  error?: string;
}

export interface RealMatchDetailPayload {
  configured: boolean;
  provider: string;
  lastUpdated: string | null;
  match: RealMatchSummary | null;
  scorecard: RealInningsScorecard[];
  balls: RealBallEvent[];
  ballsAvailable: boolean;
  rateLimited?: boolean;
  stale?: boolean;
  error?: string;
}
