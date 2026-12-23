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

export interface ChatMessage {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  role: UserRole;
  text: string;
  timestamp: string;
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
