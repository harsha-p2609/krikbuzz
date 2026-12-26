import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { readConfig } from '../config.js';
import { KrikbuzzDatabase } from '../db.js';
import { AiService } from '../ai.js';
import { PubSubBus } from '../pubsub.js';
import { MatchSimulator } from '../simulator.js';
import { createApp } from '../app.js';
import {
  inferCompetition,
  normalizeBbb,
  normalizeRealMatch,
  normalizeScorecard,
  RealCricketService,
} from '../realCricketService.js';

describe('RealCricketService normalization & isolation', () => {
  it('returns configured: false with zero fake matches when API key is missing', async () => {
    const svc = new RealCricketService(
      readConfig({ cricketApiKey: '', dbPath: ':memory:', enableSimulator: false }),
    );
    const res = await svc.getMatches();
    expect(res.configured).toBe(false);
    expect(res.matches).toEqual([]);
    expect(res.error).toContain('CRICKET_API_KEY');
  });

  it('infers competition groups and rejects demo id from real matches', () => {
    expect(inferCompetition('Mumbai vs Chennai, IPL 2026', 't20')).toBe('IPL');
    expect(inferCompetition('India vs Australia, 1st Test', 'test')).toBe('International');
    expect(inferCompetition('Karnataka vs Mumbai, Ranji Trophy', 'test')).toBe('Domestic');
    expect(inferCompetition('Melbourne Stars vs Sixers, BBL', 't20')).toBe('T20 Leagues');

    expect(
      normalizeRealMatch({ id: 'demo', name: 'Fake demo leak', status: 'Live' }),
    ).toBeNull();
  });

  it('normalizes live, upcoming, and completed real matches accurately', () => {
    const live = normalizeRealMatch({
      id: 'real-live-1',
      name: 'India vs Australia, 2nd ODI',
      matchType: 'odi',
      status: 'India opt to bat',
      venue: 'Wankhede Stadium, Mumbai',
      matchStarted: true,
      matchEnded: false,
      teamInfo: [
        { name: 'India', shortname: 'IND', img: 'https://example.com/ind.png' },
        { name: 'Australia', shortname: 'AUS', img: 'https://example.com/aus.png' },
      ],
      score: [{ r: 142, w: 2, o: 24.3, inning: 'India Inning 1' }],
    });
    expect(live?.category).toBe('live');
    expect(live?.competition).toBe('International');
    expect(live?.isDemo).toBe(false);
    expect(live?.teams[0].img).toBe('https://example.com/ind.png');
    expect(live?.scores[0]).toEqual({
      inning: 'India Inning 1',
      runs: 142,
      wickets: 2,
      overs: 24.3,
    });

    const upcoming = normalizeRealMatch({
      id: 'real-up-1',
      name: 'CSK vs MI, IPL',
      matchType: 't20',
      status: 'Match not started',
      dateTimeGMT: '2026-12-27T14:00:00',
      matchStarted: false,
      matchEnded: false,
    });
    expect(upcoming?.category).toBe('upcoming');
    expect(upcoming?.competition).toBe('IPL');

    const completed = normalizeRealMatch({
      id: 'real-done-1',
      name: 'England vs South Africa, 1st T20I',
      matchType: 't20',
      status: 'England won by 14 runs',
      matchStarted: true,
      matchEnded: true,
    });
    expect(completed?.category).toBe('completed');
  });

  it('normalizes scorecards and ball-by-ball items', () => {
    const sc = normalizeScorecard([
      {
        inning: 'India Inning 1',
        batting: [
          {
            batsman: { name: 'V. Kohli' },
            'dismissal-text': 'not out',
            r: 68,
            b: 54,
            '4s': 7,
            '6s': 1,
            sr: 125.9,
          },
        ],
        bowling: [
          {
            bowler: { name: 'M. Starc' },
            o: 5,
            m: 0,
            r: 31,
            w: 1,
            eco: 6.2,
          },
        ],
        extras: { r: 6, b: 1, lb: 2, w: 3, nb: 0 },
        totals: { R: 142, W: 2, O: 24.3, RR: 5.8 },
      },
    ]);
    expect(sc[0].batting[0].batter).toBe('V. Kohli');
    expect(sc[0].bowling[0].bowler).toBe('M. Starc');
    expect(sc[0].extrasText).toContain('6');

    const bbb = normalizeBbb([
      { id: '1', inning: '1st', over: 1, ball: 2, runs: 4, desc: 'Crisp cover drive' },
    ]);
    expect(bbb[0].over).toBe('1.2');
    expect(bbb[0].description).toBe('Crisp cover drive');
  });

  it('caches upstream matches and returns stale data gracefully on HTTP 429', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 'success',
            data: [
              {
                id: 'm-1',
                name: 'India vs England, 1st T20I',
                matchType: 't20',
                status: 'Live',
                matchStarted: true,
                matchEnded: false,
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 'success',
            data: [
              {
                id: 'm-2',
                name: 'India vs Australia, 2nd ODI',
                matchType: 'odi',
                status: 'Match not started',
                matchStarted: false,
                matchEnded: false,
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response('Too Many Requests', { status: 429 }))
      .mockResolvedValueOnce(new Response('Too Many Requests', { status: 429 }));

    const svc = new RealCricketService(
      readConfig({
        cricketApiKey: 'test-key',
        realMatchCacheMs: 0,
        dbPath: ':memory:',
        enableSimulator: false,
      }),
    );

    const first = await svc.getMatches(true);
    expect(first.configured).toBe(true);
    expect(first.matches).toHaveLength(2);
    expect(first.matches.some((m) => m.category === 'live')).toBe(true);
    expect(first.matches.some((m) => m.category === 'upcoming')).toBe(true);

    const svc429 = new RealCricketService(
      readConfig({
        cricketApiKey: 'test-key',
        realMatchCacheMs: 60_000,
        dbPath: ':memory:',
        enableSimulator: false,
      }),
    );
    const rateLimited = await svc429.getMatches(false);
    expect(rateLimited.rateLimited).toBe(true);
    expect(rateLimited.matches).toEqual([]);

    fetchSpy.mockRestore();
  });
});

describe('Real match API route isolation', () => {
  let server: http.Server;
  let baseUrl = '';
  let db: KrikbuzzDatabase;
  let bus: PubSubBus;

  beforeAll(async () => {
    const config = readConfig({
      dbPath: ':memory:',
      cricketApiKey: '',
      enableSimulator: false,
      jwtSecret: 'test-iso-secret',
    });
    db = new KrikbuzzDatabase(':memory:');
    await db.ensureDemoMatch(5);
    bus = new PubSubBus('');
    await bus.connect();
    const ai = new AiService(config);
    const simulator = new MatchSimulator(db, bus, ai, 2500);
    await simulator.init();
    const app = createApp({ config, db, bus, ai, simulator });
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Bind failed');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await bus.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.close();
  });

  it('rejects demo id under /api/real-matches and preserves /api/matches', async () => {
    const realDemo = await fetch(`${baseUrl}/api/real-matches/demo`);
    expect(realDemo.status).toBe(404);

    const realList = await fetch(`${baseUrl}/api/real-matches`);
    expect(realList.status).toBe(200);
    const realBody = (await realList.json()) as { configured: boolean; matches: unknown[] };
    expect(realBody.configured).toBe(false);
    expect(realBody.matches).toEqual([]);

    const demoList = await fetch(`${baseUrl}/api/matches`);
    expect(demoList.status).toBe(200);
    const demoBody = (await demoList.json()) as { matches: Array<{ id: string }> };
    expect(demoBody.matches.some((m) => m.id === 'demo')).toBe(true);
  });
});
