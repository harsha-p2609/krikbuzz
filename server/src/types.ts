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

export interface ChatMessage {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  role: UserRole;
  text: string;
  timestamp: string;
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
  | { kind: 'leaderboard'; matchId: string; leaderboard: LeaderboardEntry[] }
  | { kind: 'innings_summary'; matchId: string; summary: InningsSummary }
  | { kind: 'match_reset'; matchId: string };
