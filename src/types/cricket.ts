export type UserRole = 'fan' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface AuthResponse {
  token: string;
  user: User;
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
  type?: 'ball';
  matchId: string;
  seq: number;
  innings: 1 | 2;
  /** 1-indexed over number (Over 1 has legal balls 1..6) */
  over: number;
  /** 1-indexed ball number within the over (legal balls increment 1..6; extras keep current slot) */
  ballInOver: number;
  battingTeam: string;
  bowlingTeam: string;
  batter: string;
  nonStriker: string;
  bowler: string;
  /** Runs scored off the bat only */
  runsOffBat: number;
  /** Extra runs (wide/noball penalty + any run, or bye/legbye runs) */
  extraRuns: number;
  /** Total runs added to team score on this delivery */
  totalRuns: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType?: string | null;
  dismissedBatter?: string | null;
  fielder?: string | null;
  /** One-line AI commentary generated strictly from ball facts; may arrive slightly after ball */
  commentary?: string | null;
  commentaryStatus?: 'pending' | 'ready';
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
  isStriker: boolean;
  isNonStriker: boolean;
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

export interface FallOfWicket {
  wicketNumber: number;
  runs: number;
  overs: string;
  batter: string;
  seq: number;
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
  currentOverBalls: BallEvent[];
  currentOverNumber: number;
  striker: BatterStats | null;
  nonStriker: BatterStats | null;
  currentBowler: BowlerStats | null;
  batters: BatterStats[];
  bowlers: BowlerStats[];
  fallOfWickets: FallOfWicket[];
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

export interface AskResponse {
  answer: string;
  grounded?: boolean;
  refused?: boolean;
  dataPointsUsed?: number;
}

export interface InningsSummary {
  innings: 1 | 2;
  battingTeam: string;
  score: string;
  highlights: string[];
  generatedAt: string;
}

export type ConnectionState =
  | 'connecting'
  | 'live'
  | 'replaying'
  | 'reconnecting'
  | 'offline'
  | 'simulation';

export type DataSourceMode = 'auto' | 'api' | 'mock';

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
