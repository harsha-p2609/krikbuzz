import type { ServerConfig } from './config.js';
import type {
  RealBallEvent,
  RealBattingRow,
  RealBowlingRow,
  RealCompetitionGroup,
  RealInningsScore,
  RealInningsScorecard,
  RealMatchCategory,
  RealMatchDetailPayload,
  RealMatchesPayload,
  RealMatchSummary,
  RealTeamInfo,
} from './types.js';

interface CricApiResponse<T> {
  status?: string;
  reason?: string;
  data?: T;
  info?: {
    hitsToday?: number;
    hitsLimit?: number;
  };
}

interface CricApiTeamInfo {
  name?: string;
  shortname?: string;
  img?: string;
}

interface CricApiScore {
  r?: number;
  w?: number;
  o?: number;
  inning?: string;
}

interface CricApiMatch {
  id?: string;
  name?: string;
  matchType?: string;
  status?: string;
  venue?: string;
  dateTimeGMT?: string;
  date?: string;
  teams?: string[];
  teamInfo?: CricApiTeamInfo[];
  score?: CricApiScore[];
  series_id?: string;
  matchStarted?: boolean;
  matchEnded?: boolean;
}

interface CricApiScorecardInning {
  inning?: string;
  batting?: Array<{
    batsman?: { name?: string };
    'dismissal-text'?: string;
    dismissal?: string;
    r?: number;
    b?: number;
    '4s'?: number;
    '6s'?: number;
    sr?: number;
  }>;
  bowling?: Array<{
    bowler?: { name?: string };
    o?: number;
    m?: number;
    r?: number;
    w?: number;
    eco?: number;
  }>;
  extras?: {
    r?: number;
    b?: number;
    lb?: number;
    w?: number;
    nb?: number;
    p?: number;
  };
  totals?: {
    R?: number;
    O?: number;
    W?: number;
    RR?: number;
  };
}

interface CricApiScorecardData extends CricApiMatch {
  scorecard?: CricApiScorecardInning[];
}

interface CricApiBbbItem {
  id?: string;
  inning?: string;
  over?: number | string;
  ball?: number | string;
  runs?: number | string;
  run?: number | string;
  desc?: string;
  commentary?: string;
  event?: string;
}

function makeShortName(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'TBD';
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

export function inferCompetition(
  name: string,
  matchType: string,
): RealCompetitionGroup {
  const hay = `${name} ${matchType}`.toLowerCase();
  if (/\bipl\b|indian premier league/.test(hay)) return 'IPL';
  if (
    /\bbbl\b|big bash|\bpsl\b|\bcpl\b|\bsa20\b|\bilt20\b|\bmlc\b|\bthe hundred\b|\bwpl\b|premier league/.test(
      hay,
    )
  ) {
    return 'T20 Leagues';
  }
  if (
    /\branji\b|\bduleep\b|\bvijay hazare\b|\bsy(ed)? mushtaq\b|\bcounty\b|\bsheffield\b|\bplunket\b|\bdomestic\b|\ba team\b|\bunder-?19\b|\bu19\b/.test(
      hay,
    )
  ) {
    return 'Domestic';
  }
  if (
    /\btest\b|\bodi\b|\bt20i\b|international|world cup|champions trophy|asia cup|tour of/.test(
      hay,
    )
  ) {
    return 'International';
  }
  return 'Other';
}

export function inferCategory(raw: CricApiMatch): RealMatchCategory {
  if (raw.matchEnded) return 'completed';

  const status = (raw.status || '').toLowerCase();
  if (/won by|match tied|no result|abandoned|drawn|complete/.test(status)) {
    return 'completed';
  }
  if (/^match starts at\b|not started/.test(status)) {
    return 'upcoming';
  }
  if (raw.matchStarted) return 'live';
  if (/opt to|chose to|need|trail|lead|innings break|stumps|lunch|tea|rain|live/.test(status)) {
    return 'live';
  }
  return 'upcoming';
}

export function normalizeRealMatch(raw: CricApiMatch): RealMatchSummary | null {
  if (!raw.id || raw.id === 'demo') return null;

  const name = (raw.name || 'Cricket Match').trim();
  const matchType = (raw.matchType || '').trim().toUpperCase() || 'MATCH';
  const category = inferCategory(raw);

  // Build readable tournament label (avoid ending up with just "2026").
  const commaParts = name.split(',').map((p) => p.trim()).filter(Boolean);
  let tournament = matchType;
  if (commaParts.length >= 3 && /^\d{4}(-\d{2,4})?$/.test(commaParts[commaParts.length - 1])) {
    tournament = commaParts.slice(-2).join(', ');
  } else if (commaParts.length >= 2) {
    tournament = commaParts[commaParts.length - 1];
  }
  const matchLabel = commaParts.length >= 2 ? commaParts[1] : '';
  const displayTournament =
    matchLabel && matchLabel !== tournament ? `${matchLabel} · ${tournament}` : tournament;

  let teams: RealTeamInfo[] = [];
  if (Array.isArray(raw.teamInfo) && raw.teamInfo.length >= 2) {
    teams = raw.teamInfo.slice(0, 2).map((t) => {
      const teamName = (t.name || t.shortname || 'TBD').trim();
      return {
        name: teamName,
        shortName: (t.shortname || makeShortName(teamName)).trim().toUpperCase(),
        img: t.img && /^https?:\/\//i.test(t.img) ? t.img : null,
      };
    });
  } else if (Array.isArray(raw.teams) && raw.teams.length > 0) {
    teams = raw.teams.slice(0, 2).map((teamName) => {
      const matchingInfo = raw.teamInfo?.find(
        (ti) => ti.name?.toLowerCase() === teamName.toLowerCase(),
      );
      return {
        name: teamName.trim(),
        shortName: (matchingInfo?.shortname || makeShortName(teamName)).trim().toUpperCase(),
        img: matchingInfo?.img && /^https?:\/\//i.test(matchingInfo.img) ? matchingInfo.img : null,
      };
    });
  }

  const scores: RealInningsScore[] = Array.isArray(raw.score)
    ? raw.score.map((s) => ({
        inning: (s.inning || 'Innings').trim(),
        runs: Number.isFinite(Number(s.r)) ? Number(s.r) : 0,
        wickets: Number.isFinite(Number(s.w)) ? Number(s.w) : 0,
        overs: Number.isFinite(Number(s.o)) ? Number(s.o) : 0,
      }))
    : [];

  return {
    id: raw.id.trim(),
    name,
    tournament: displayTournament,
    competition: inferCompetition(name, matchType),
    matchType,
    statusText: (raw.status || (category === 'upcoming' ? 'Scheduled' : 'In progress')).trim(),
    category,
    venue: (raw.venue || 'Venue TBD').trim(),
    dateTimeGMT: raw.dateTimeGMT || raw.date || null,
    teams,
    scores,
    matchStarted: Boolean(raw.matchStarted) || category !== 'upcoming',
    matchEnded: Boolean(raw.matchEnded) || category === 'completed',
    isDemo: false,
  };
}

export function normalizeScorecard(
  inningsList: CricApiScorecardInning[] | undefined,
): RealInningsScorecard[] {
  if (!Array.isArray(inningsList)) return [];

  return inningsList.map((inn) => {
    const batting: RealBattingRow[] = Array.isArray(inn.batting)
      ? inn.batting.map((row) => ({
          batter: (row.batsman?.name || 'Batter').trim(),
          dismissal: (row['dismissal-text'] || row.dismissal || 'not out').trim(),
          runs: Number.isFinite(Number(row.r)) ? Number(row.r) : 0,
          balls: Number.isFinite(Number(row.b)) ? Number(row.b) : 0,
          fours: Number.isFinite(Number(row['4s'])) ? Number(row['4s']) : 0,
          sixes: Number.isFinite(Number(row['6s'])) ? Number(row['6s']) : 0,
          strikeRate: Number.isFinite(Number(row.sr)) ? Number(row.sr) : 0,
        }))
      : [];

    const bowling: RealBowlingRow[] = Array.isArray(inn.bowling)
      ? inn.bowling.map((row) => ({
          bowler: (row.bowler?.name || 'Bowler').trim(),
          overs: Number.isFinite(Number(row.o)) ? Number(row.o) : 0,
          maidens: Number.isFinite(Number(row.m)) ? Number(row.m) : 0,
          runs: Number.isFinite(Number(row.r)) ? Number(row.r) : 0,
          wickets: Number.isFinite(Number(row.w)) ? Number(row.w) : 0,
          economy: Number.isFinite(Number(row.eco)) ? Number(row.eco) : 0,
        }))
      : [];

    const extrasText = inn.extras
      ? `${inn.extras.r ?? 0} (b ${inn.extras.b ?? 0}, lb ${inn.extras.lb ?? 0}, w ${inn.extras.w ?? 0}, nb ${inn.extras.nb ?? 0})`
      : null;

    const totalsText = inn.totals
      ? `${inn.totals.R ?? 0}/${inn.totals.W ?? 0} (${inn.totals.O ?? 0} ov${inn.totals.RR !== undefined ? `, RR ${inn.totals.RR}` : ''})`
      : null;

    return {
      inning: (inn.inning || 'Innings').trim(),
      batting,
      bowling,
      extrasText,
      totalsText,
    };
  });
}

export function normalizeBbb(rawData: unknown): RealBallEvent[] {
  const list = Array.isArray(rawData)
    ? (rawData as CricApiBbbItem[])
    : rawData && typeof rawData === 'object' && Array.isArray((rawData as { bbb?: unknown[] }).bbb)
      ? ((rawData as { bbb: CricApiBbbItem[] }).bbb)
      : [];

  return list
    .filter((item) => item && typeof item === 'object')
    .map((item, idx) => ({
      id: item.id ? String(item.id) : `bbb-${idx}`,
      inning: String(item.inning || ''),
      over: item.over !== undefined ? `${item.over}${item.ball !== undefined ? `.${item.ball}` : ''}` : '',
      runs: String(item.runs ?? item.run ?? item.event ?? ''),
      description: String(item.desc || item.commentary || item.event || '').trim(),
    }))
    .filter((item) => item.description.length > 0);
}

interface CacheEntry<T> {
  payload: T;
  fetchedAt: number;
}

export class RealCricketService {
  private readonly provider = 'cricketdata.org';
  private listCache: CacheEntry<RealMatchesPayload> | null = null;
  private listInFlight: Promise<RealMatchesPayload> | null = null;
  private detailCache = new Map<string, CacheEntry<RealMatchDetailPayload>>();
  private detailInFlight = new Map<string, Promise<RealMatchDetailPayload>>();

  constructor(private readonly config: ServerConfig) {}

  get isConfigured(): boolean {
    return Boolean(this.config.cricketApiKey);
  }

  private async fetchProvider<T>(endpoint: string, params: Record<string, string>): Promise<{
    ok: boolean;
    rateLimited?: boolean;
    data?: T;
    error?: string;
  }> {
    const query = new URLSearchParams({
      apikey: this.config.cricketApiKey,
      ...params,
    });
    const url = `${this.config.cricketApiBaseUrl}/${endpoint}?${query.toString()}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);

    try {
      const res = await fetch(url, { signal: controller.signal });
      if (res.status === 429) {
        return {
          ok: false,
          rateLimited: true,
          error: 'Cricket data provider rate limit reached. Please retry shortly.',
        };
      }
      if (!res.ok) {
        return {
          ok: false,
          error: `Cricket data provider returned HTTP ${res.status}.`,
        };
      }
      const json = (await res.json()) as CricApiResponse<T>;
      if (json.status && json.status !== 'success') {
        const reason = json.reason || 'Provider declined request.';
        const rateLimited = /limit|quota|blocked|exceeded/i.test(reason);
        return { ok: false, rateLimited, error: reason };
      }
      return { ok: true, data: json.data };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error && err.name === 'AbortError'
            ? 'Cricket data provider request timed out.'
            : 'Unable to reach cricket data provider.',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async getMatches(forceRefresh = false): Promise<RealMatchesPayload> {
    const cacheTtlSeconds = Math.round(this.config.realMatchCacheMs / 1000);

    if (!this.isConfigured) {
      return {
        configured: false,
        provider: this.provider,
        lastUpdated: null,
        cacheTtlSeconds,
        matches: [],
        error:
          'Real-time cricket API key is not configured on the server. Add CRICKET_API_KEY to .env to load live, upcoming, and completed matches.',
      };
    }

    const now = Date.now();
    // Respect minimum 15s cooldown even on forced manual refresh to protect quota.
    if (
      this.listCache &&
      now - this.listCache.fetchedAt <
        (forceRefresh ? Math.min(15_000, this.config.realMatchCacheMs) : this.config.realMatchCacheMs)
    ) {
      return this.listCache.payload;
    }

    if (this.listInFlight) {
      return this.listInFlight;
    }

    this.listInFlight = (async () => {
      // Fetch both currentMatches (richest live/recent scores) and matches (live + upcoming fixtures).
      const [currentRes, allRes] = await Promise.all([
        this.fetchProvider<CricApiMatch[]>('currentMatches', { offset: '0' }),
        this.fetchProvider<CricApiMatch[]>('matches', { offset: '0' }),
      ]);

      if (!currentRes.ok && !allRes.ok) {
        const rateLimited = currentRes.rateLimited || allRes.rateLimited;
        const errorMsg = currentRes.error || allRes.error;
        if (this.listCache) {
          return {
            ...this.listCache.payload,
            stale: true,
            rateLimited,
            error: errorMsg,
          };
        }
        return {
          configured: true,
          provider: this.provider,
          lastUpdated: null,
          cacheTtlSeconds,
          matches: [],
          rateLimited,
          error: errorMsg,
        };
      }

      // Deduplicate by match id, preferring currentMatches when both contain the fixture.
      const byId = new Map<string, RealMatchSummary>();
      const sources = [
        ...(Array.isArray(currentRes.data) ? currentRes.data : []),
        ...(Array.isArray(allRes.data) ? allRes.data : []),
      ];
      for (const item of sources) {
        const normalized = normalizeRealMatch(item);
        if (!normalized) continue;
        const existing = byId.get(normalized.id);
        if (!existing) {
          byId.set(normalized.id, normalized);
        } else if (existing.scores.length === 0 && normalized.scores.length > 0) {
          byId.set(normalized.id, normalized);
        }
      }

      const matches = Array.from(byId.values()).sort((a, b) => {
        const order: Record<RealMatchSummary['category'], number> = {
          live: 0,
          upcoming: 1,
          completed: 2,
        };
        const catDiff = order[a.category] - order[b.category];
        if (catDiff !== 0) return catDiff;
        if (a.category === 'upcoming') {
          // Soonest upcoming fixture first.
          return (a.dateTimeGMT || '9999').localeCompare(b.dateTimeGMT || '9999');
        }
        // Most recent live / completed match first.
        return (b.dateTimeGMT || '').localeCompare(a.dateTimeGMT || '');
      });

      const partialError = !currentRes.ok
        ? currentRes.error
        : !allRes.ok
          ? allRes.error
          : undefined;

      const payload: RealMatchesPayload = {
        configured: true,
        provider: this.provider,
        lastUpdated: new Date().toISOString(),
        cacheTtlSeconds,
        matches,
        ...(partialError ? { error: partialError } : {}),
        ...(currentRes.rateLimited || allRes.rateLimited ? { rateLimited: true } : {}),
      };
      this.listCache = { payload, fetchedAt: Date.now() };
      return payload;
    })().finally(() => {
      this.listInFlight = null;
    });

    return this.listInFlight;
  }

  async getMatchDetail(matchId: string, forceRefresh = false): Promise<RealMatchDetailPayload> {
    if (!this.isConfigured) {
      return {
        configured: false,
        provider: this.provider,
        lastUpdated: null,
        match: null,
        scorecard: [],
        balls: [],
        ballsAvailable: false,
        error:
          'Real-time cricket API key is not configured on the server. Add CRICKET_API_KEY to .env to view real match scorecards.',
      };
    }

    const detailTtlMs = Math.max(15_000, Math.min(45_000, Math.floor(this.config.realMatchCacheMs / 2)));
    const cached = this.detailCache.get(matchId);
    const now = Date.now();
    if (cached && now - cached.fetchedAt < (forceRefresh ? 15_000 : detailTtlMs)) {
      return cached.payload;
    }

    const inflight = this.detailInFlight.get(matchId);
    if (inflight) return inflight;

    const promise = (async () => {
      const [scorecardRes, bbbRes] = await Promise.all([
        this.fetchProvider<CricApiScorecardData>('match_scorecard', { id: matchId }),
        this.fetchProvider<unknown>('match_bbb', { id: matchId }),
      ]);

      let baseMatch: RealMatchSummary | null = null;
      let scorecard: RealInningsScorecard[] = [];
      let errorMsg: string | undefined;
      let rateLimited = scorecardRes.rateLimited || bbbRes.rateLimited;

      if (scorecardRes.ok && scorecardRes.data) {
        baseMatch = normalizeRealMatch(scorecardRes.data);
        scorecard = normalizeScorecard(scorecardRes.data.scorecard);
      } else {
        // Fallback to match_info when scorecard is not yet available (e.g. upcoming match).
        const infoRes = await this.fetchProvider<CricApiMatch>('match_info', { id: matchId });
        rateLimited = rateLimited || infoRes.rateLimited;
        if (infoRes.ok && infoRes.data) {
          baseMatch = normalizeRealMatch(infoRes.data);
        } else {
          errorMsg = scorecardRes.error || infoRes.error;
        }
      }

      if (!baseMatch && cached) {
        return {
          ...cached.payload,
          stale: true,
          rateLimited,
          error: errorMsg || scorecardRes.error,
        };
      }

      const balls = bbbRes.ok ? normalizeBbb(bbbRes.data) : [];

      const payload: RealMatchDetailPayload = {
        configured: true,
        provider: this.provider,
        lastUpdated: new Date().toISOString(),
        match: baseMatch,
        scorecard,
        balls,
        ballsAvailable: bbbRes.ok && balls.length > 0,
        rateLimited,
        ...(errorMsg ? { error: errorMsg } : {}),
      };

      if (baseMatch) {
        this.detailCache.set(matchId, { payload, fetchedAt: Date.now() });
      }
      return payload;
    })().finally(() => {
      this.detailInFlight.delete(matchId);
    });

    this.detailInFlight.set(matchId, promise);
    return promise;
  }
}
