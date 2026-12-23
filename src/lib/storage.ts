import type { BallEvent, InningsSummary, MatchSummary, User } from '../types/cricket';

const KEYS = {
  token: 'krikbuzz.auth.token',
  user: 'krikbuzz.auth.user',
  notifications: 'krikbuzz.notifications.wickets',
  matchCachePrefix: 'krikbuzz.match.cache.',
  matchesList: 'krikbuzz.matches.list',
};

export interface CachedMatchData {
  match: MatchSummary;
  balls: BallEvent[];
  lastSeq: number;
  summaries: InningsSummary[];
  updatedAt: string;
}

function safeRead<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

function safeRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors.
  }
}

export const storage = {
  getToken(): string | null {
    try {
      return window.localStorage.getItem(KEYS.token);
    } catch {
      return null;
    }
  },
  setToken(token: string | null): void {
    try {
      if (token) {
        window.localStorage.setItem(KEYS.token, token);
      } else {
        window.localStorage.removeItem(KEYS.token);
      }
    } catch {
      // Ignore storage errors.
    }
  },
  getUser(): User | null {
    return safeRead<User>(KEYS.user);
  },
  setUser(user: User | null): void {
    if (user) safeWrite(KEYS.user, user);
    else safeRemove(KEYS.user);
  },
  getWicketAlertsEnabled(): boolean {
    return safeRead<boolean>(KEYS.notifications) === true;
  },
  setWicketAlertsEnabled(enabled: boolean): void {
    safeWrite(KEYS.notifications, enabled);
  },
  saveMatchCache(data: CachedMatchData): void {
    // Keep the most recent 240 deliveries so localStorage stays compact for offline scorecard reading.
    const trimmedBalls = data.balls.length > 240 ? data.balls.slice(-240) : data.balls;
    safeWrite(`${KEYS.matchCachePrefix}${data.match.id}`, {
      ...data,
      balls: trimmedBalls,
    });
  },
  loadMatchCache(matchId: string): CachedMatchData | null {
    return safeRead<CachedMatchData>(`${KEYS.matchCachePrefix}${matchId}`);
  },
  saveMatchesList(matches: MatchSummary[]): void {
    safeWrite(KEYS.matchesList, matches);
  },
  loadMatchesList(): MatchSummary[] | null {
    return safeRead<MatchSummary[]>(KEYS.matchesList);
  },
};
