import type {
  AskResponse,
  AuthResponse,
  BallEvent,
  ChatMessage,
  ChatReactionSummary,
  ChatReplyRef,
  InningsSummary,
  LeaderboardEntry,
  MatchSummary,
  PredictionBucket,
  PredictionRecord,
  ReactionEmoji,
  RealMatchDetailPayload,
  RealMatchesPayload,
} from '../types/cricket';
import { APP_CONFIG, buildApiUrl } from './config';
import { ApiError, localDemoEngine } from './mockService';
import { storage } from './storage';

let resolvedMode: 'api' | 'mock' | null =
  APP_CONFIG.dataMode === 'api' ? 'api' : APP_CONFIG.dataMode === 'mock' ? 'mock' : null;
let probePromise: Promise<'api' | 'mock'> | null = null;

export function getActiveDataMode(): 'api' | 'mock' {
  return resolvedMode || (APP_CONFIG.dataMode === 'api' ? 'api' : 'mock');
}

export async function detectDataMode(force = false): Promise<'api' | 'mock'> {
  if (APP_CONFIG.dataMode === 'api') {
    resolvedMode = 'api';
    return 'api';
  }
  if (APP_CONFIG.dataMode === 'mock') {
    resolvedMode = 'mock';
    return 'mock';
  }
  if (!force && resolvedMode) return resolvedMode;
  if (!force && probePromise) return probePromise;

  probePromise = (async () => {
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 1400);
      const res = await fetch(buildApiUrl('/api/health'), { signal: controller.signal });
      window.clearTimeout(timeout);
      if (res.ok) {
        const data = (await res.json()) as { status?: string };
        if (data?.status === 'ok') {
          resolvedMode = 'api';
          return 'api';
        }
      }
    } catch {
      // Backend unavailable; switch cleanly to local simulation mode.
    }
    resolvedMode = 'mock';
    return 'mock';
  })().finally(() => {
    probePromise = null;
  });

  return probePromise;
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = storage.getToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(buildApiUrl(path), { ...init, headers });
  const contentType = res.headers.get('content-type') || '';
  const body = contentType.includes('application/json') ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const message =
      (body && typeof body === 'object' && ('error' in body || 'message' in body)
        ? String((body as { error?: string; message?: string }).error || (body as { message?: string }).message)
        : '') || `Request failed with status ${res.status}`;
    const retryAfterHeader = res.headers.get('Retry-After');
    const retryAfterSeconds = retryAfterHeader ? Number(retryAfterHeader) : undefined;
    throw new ApiError(message, res.status, undefined, Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined);
  }

  return body as T;
}

export const api = {
  async checkHealth(): Promise<{ status: string }> {
    const mode = await detectDataMode();
    if (mode === 'mock') return { status: 'ok' };
    return requestJson<{ status: string }>('/api/health');
  },

  async signup(email: string, password: string, name: string): Promise<AuthResponse> {
    const mode = await detectDataMode();
    if (mode === 'mock') {
      return localDemoEngine.signup(email, password, name);
    }
    return requestJson<AuthResponse>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, name }),
    });
  },

  async login(email: string, password: string): Promise<AuthResponse> {
    const mode = await detectDataMode();
    if (mode === 'mock') {
      return localDemoEngine.login(email, password);
    }
    return requestJson<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  async me(): Promise<{ user: AuthResponse['user'] }> {
    const mode = await detectDataMode();
    if (mode === 'mock') {
      const user = localDemoEngine.resolveUser(storage.getToken());
      if (!user) throw new ApiError('Invalid or expired authentication token.', 401);
      return { user };
    }
    return requestJson<{ user: AuthResponse['user'] }>('/api/auth/me');
  },

  async getMatches(): Promise<MatchSummary[]> {
    const mode = await detectDataMode();
    if (mode === 'mock') {
      const matches = localDemoEngine.getMatches();
      storage.saveMatchesList(matches);
      return matches;
    }
    const payload = await requestJson<{ matches?: MatchSummary[] } | MatchSummary[]>('/api/matches');
    const matches = Array.isArray(payload) ? payload : payload.matches || [];
    storage.saveMatchesList(matches);
    return matches;
  },

  async getBallsSince(matchId: string, sinceSeq: number): Promise<BallEvent[]> {
    const mode = await detectDataMode();
    if (mode === 'mock') {
      return localDemoEngine.getBallsSince(matchId, sinceSeq);
    }
    const payload = await requestJson<{ balls?: BallEvent[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/balls?since=${Math.max(0, Math.floor(sinceSeq))}`,
    );
    return Array.isArray(payload?.balls) ? payload.balls : [];
  },

  async getLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
    const mode = await detectDataMode();
    if (mode === 'mock') {
      return localDemoEngine.getLeaderboard();
    }
    const payload = await requestJson<{ leaderboard?: LeaderboardEntry[] } | LeaderboardEntry[]>(
      `/api/matches/${encodeURIComponent(matchId)}/leaderboard`,
    );
    return Array.isArray(payload) ? payload : payload.leaderboard || [];
  },

  async getMyPredictions(matchId: string): Promise<PredictionRecord[]> {
    const mode = await detectDataMode();
    if (mode === 'mock') {
      const user = localDemoEngine.resolveUser(storage.getToken());
      return user ? localDemoEngine.getUserPredictions(user.id) : [];
    }
    // Optional endpoint; gracefully returns empty if backend handles predictions only via POST + leaderboard.
    try {
      const payload = await requestJson<{ predictions?: PredictionRecord[] } | PredictionRecord[]>(
        `/api/matches/${encodeURIComponent(matchId)}/predictions`,
      );
      return Array.isArray(payload) ? payload : payload.predictions || [];
    } catch {
      return [];
    }
  },

  async submitPrediction(
    matchId: string,
    innings: 1 | 2,
    over: number,
    bucket: PredictionBucket,
  ): Promise<PredictionRecord> {
    const mode = await detectDataMode();
    if (mode === 'mock') {
      return localDemoEngine.submitPrediction(storage.getToken(), matchId, innings, over, bucket);
    }
    return requestJson<PredictionRecord>(`/api/matches/${encodeURIComponent(matchId)}/predictions`, {
      method: 'POST',
      body: JSON.stringify({ innings, over, bucket }),
    });
  },

  async getChatHistory(matchId: string): Promise<ChatMessage[]> {
    const mode = await detectDataMode();
    if (mode === 'mock') {
      return localDemoEngine.getChatHistory();
    }
    try {
      const payload = await requestJson<{ messages?: ChatMessage[] } | ChatMessage[]>(
        `/api/matches/${encodeURIComponent(matchId)}/chat`,
      );
      return Array.isArray(payload) ? payload : payload.messages || [];
    } catch {
      return [];
    }
  },

  async sendChat(matchId: string, text: string, replyTo?: ChatReplyRef | null): Promise<ChatMessage> {
    const mode = await detectDataMode();
    if (mode === 'mock') {
      return localDemoEngine.postChat(storage.getToken(), matchId, text, replyTo);
    }
    return requestJson<ChatMessage>(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
      method: 'POST',
      body: JSON.stringify(replyTo ? { text, replyTo } : { text }),
    });
  },

  async toggleChatReaction(
    matchId: string,
    messageId: string,
    emoji: ReactionEmoji,
  ): Promise<{ messageId: string; reactions: ChatReactionSummary[] }> {
    const mode = await detectDataMode();
    if (mode === 'mock') {
      return localDemoEngine.toggleChatReaction(storage.getToken(), matchId, messageId, emoji);
    }
    return requestJson<{ messageId: string; reactions: ChatReactionSummary[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat/${encodeURIComponent(messageId)}/reactions`,
      {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      },
    );
  },

  async askMatch(matchId: string, question: string): Promise<AskResponse> {
    const mode = await detectDataMode();
    if (mode === 'mock') {
      return localDemoEngine.askMatch(matchId, question);
    }
    return requestJson<AskResponse>(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    });
  },

  async simulateBall(matchId: string): Promise<BallEvent> {
    const mode = await detectDataMode();
    if (mode === 'mock') {
      return localDemoEngine.simulateAdminBall(storage.getToken(), matchId);
    }
    return requestJson<BallEvent>(`/api/matches/${encodeURIComponent(matchId)}/simulate`, {
      method: 'POST',
    });
  },

  async getSummaries(matchId: string): Promise<InningsSummary[]> {
    const mode = await detectDataMode();
    if (mode === 'mock') {
      return localDemoEngine.getSummaries();
    }
    try {
      const payload = await requestJson<{ summaries?: InningsSummary[] }>(
        `/api/matches/${encodeURIComponent(matchId)}/summaries`,
      );
      return Array.isArray(payload?.summaries) ? payload.summaries : [];
    } catch {
      return [];
    }
  },

  async getRealMatches(forceRefresh = false): Promise<RealMatchesPayload> {
    const mode = await detectDataMode();
    if (mode === 'mock') {
      return {
        configured: false,
        provider: 'cricketdata.org',
        lastUpdated: null,
        cacheTtlSeconds: 60,
        matches: [],
        error: 'Backend server is not running. Start the backend with CRICKET_API_KEY in .env to view real matches.',
      };
    }
    const qs = forceRefresh ? '?refresh=1' : '';
    return requestJson<RealMatchesPayload>(`/api/real-matches${qs}`);
  },

  async getRealMatchDetail(matchId: string, forceRefresh = false): Promise<RealMatchDetailPayload> {
    const mode = await detectDataMode();
    if (mode === 'mock') {
      return {
        configured: false,
        provider: 'cricketdata.org',
        lastUpdated: null,
        match: null,
        scorecard: [],
        balls: [],
        ballsAvailable: false,
        error: 'Backend server is not running. Start the backend with CRICKET_API_KEY in .env to view real match details.',
      };
    }
    const qs = forceRefresh ? '?refresh=1' : '';
    return requestJson<RealMatchDetailPayload>(
      `/api/real-matches/${encodeURIComponent(matchId)}${qs}`,
    );
  },
};

export { ApiError };
