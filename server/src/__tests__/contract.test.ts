import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { readConfig } from '../config.js';
import { KrikbuzzDatabase } from '../db.js';
import { AiService, isGroundedText } from '../ai.js';
import { PubSubBus } from '../pubsub.js';
import { MatchSimulator } from '../simulator.js';
import { MatchWebSocketHub } from '../wsHub.js';
import { createApp } from '../app.js';
import type { BallEvent } from '../types.js';

interface RunningServer {
  baseUrl: string;
  wsBaseUrl: string;
  db: KrikbuzzDatabase;
  bus: PubSubBus;
  wsHub: MatchWebSocketHub;
  simulator: MatchSimulator;
  server: http.Server;
}

describe('Krikbuzz Live backend contract tests', () => {
  let ctx: RunningServer;
  let fanToken = '';
  let adminToken = '';

  beforeAll(async () => {
    const config = readConfig({
      dbPath: ':memory:',
      redisUrl: '',
      enableSimulator: false,
      ballIntervalMs: 2500,
      demoOversLimit: 5,
      jwtSecret: 'test-jwt-secret-key',
      adminEmail: 'admin@krikbuzz.local',
      adminPassword: 'admin123',
      geminiApiKey: '',
      groqApiKey: '',
      openRouterApiKey: '',
    });

    const db = new KrikbuzzDatabase(config.dbPath);
    await db.seedAdmin(config.adminName, config.adminEmail, config.adminPassword);
    await db.ensureDemoMatch(config.demoOversLimit);

    const bus = new PubSubBus('');
    await bus.connect();

    const ai = new AiService(config);
    const simulator = new MatchSimulator(db, bus, ai, config.ballIntervalMs);
    await simulator.init();

    // Seed 3 initial deliveries.
    await simulator.step();
    await simulator.step();
    await simulator.step();

    const app = createApp({ config, db, bus, ai, simulator });
    const server = http.createServer(app);
    const wsHub = new MatchWebSocketHub(server, db, bus);

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Failed to bind test server');
    }

    ctx = {
      baseUrl: `http://127.0.0.1:${address.port}`,
      wsBaseUrl: `ws://127.0.0.1:${address.port}`,
      db,
      bus,
      wsHub,
      simulator,
      server,
    };
  });

  afterAll(async () => {
    ctx.simulator.stop();
    await ctx.wsHub.close();
    await ctx.bus.close();
    await new Promise<void>((resolve) => ctx.server.close(() => resolve()));
    await ctx.db.close();
  });

  it('GET /api/health returns ok and security headers are set', async () => {
    const res = await fetch(`${ctx.baseUrl}/api/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
  });

  it('returns HTTP 400 on malformed JSON bodies', async () => {
    const res = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    expect(res.status).toBe(400);
  });

  it('handles signup, login, and enforces fan vs admin roles on simulate', async () => {
    const signupRes = await fetch(`${ctx.baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'fan1@example.com',
        password: 'password123',
        name: 'Fan One',
        role: 'admin', // Must be ignored by server!
      }),
    });
    expect(signupRes.status).toBe(201);
    const signupBody = (await signupRes.json()) as { token: string; user: { role: string } };
    expect(signupBody.user.role).toBe('fan');
    fanToken = signupBody.token;

    const unauthSim = await fetch(`${ctx.baseUrl}/api/matches/demo/simulate`, { method: 'POST' });
    expect(unauthSim.status).toBe(401);

    const fanSim = await fetch(`${ctx.baseUrl}/api/matches/demo/simulate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
    });
    expect(fanSim.status).toBe(403);

    const adminLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@krikbuzz.local', password: 'admin123' }),
    });
    expect(adminLogin.status).toBe(200);
    const adminBody = (await adminLogin.json()) as { token: string; user: { role: string } };
    expect(adminBody.user.role).toBe('admin');
    adminToken = adminBody.token;

    const adminSim = await fetch(`${ctx.baseUrl}/api/matches/demo/simulate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(adminSim.status).toBe(201);
    const simulatedBall = (await adminSim.json()) as BallEvent;
    expect(simulatedBall.seq).toBe(4);
  });

  it('handles GET /api/auth/me and GET /api/matches/:id', async () => {
    const noAuth = await fetch(`${ctx.baseUrl}/api/auth/me`);
    expect(noAuth.status).toBe(401);

    const meRes = await fetch(`${ctx.baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${fanToken}` },
    });
    expect(meRes.status).toBe(200);
    const meBody = (await meRes.json()) as { user: { role: string; email: string } };
    expect(meBody.user.role).toBe('fan');
    expect(meBody.user.email).toBe('fan1@example.com');

    const matchRes = await fetch(`${ctx.baseUrl}/api/matches/demo`);
    expect(matchRes.status).toBe(200);
    const matchBody = (await matchRes.json()) as { match: { id: string } };
    expect(matchBody.match.id).toBe('demo');

    const missingRes = await fetch(`${ctx.baseUrl}/api/matches/does-not-exist`);
    expect(missingRes.status).toBe(404);
  });

  it('GET /api/matches and /balls?since=<seq> return ordered balls', async () => {
    const matchesRes = await fetch(`${ctx.baseUrl}/api/matches`);
    expect(matchesRes.status).toBe(200);
    const matchesBody = (await matchesRes.json()) as { matches: Array<{ id: string }> };
    expect(matchesBody.matches.some((m) => m.id === 'demo')).toBe(true);

    const ballsRes = await fetch(`${ctx.baseUrl}/api/matches/demo/balls?since=2`);
    expect(ballsRes.status).toBe(200);
    const ballsBody = (await ballsRes.json()) as { balls: BallEvent[] };
    expect(ballsBody.balls.map((b) => b.seq)).toEqual([3, 4]);
  });

  it('replays missed balls strictly in order before live balls on WS reconnect', async () => {
    const receivedSeqs: number[] = [];
    const ws = new WebSocket(`${ctx.wsBaseUrl}/ws?matchId=demo&since=1`);

    await new Promise<void>((resolve, reject) => {
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
        if (msg.type === 'ball' && typeof msg.seq === 'number') {
          receivedSeqs.push(msg.seq);
          if (receivedSeqs.length === 4) {
            resolve();
          }
        }
        if (msg.type === 'replay_complete') {
          void fetch(`${ctx.baseUrl}/api/matches/demo/simulate`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${adminToken}` },
          });
        }
      });
      ws.on('error', reject);
    });

    ws.close();
    expect(receivedSeqs).toEqual([2, 3, 4, 5]);
  });

  it('fans out a live ball to 50 concurrent WebSocket clients within 1 second', async () => {
    const clientCount = 50;
    const sockets: WebSocket[] = [];
    const arrivalTimes: number[] = [];

    const allReady = Array.from({ length: clientCount }, () => {
      const ws = new WebSocket(`${ctx.wsBaseUrl}/ws?matchId=demo&since=5`);
      sockets.push(ws);
      return new Promise<void>((resolve, reject) => {
        ws.on('message', (raw) => {
          const msg = JSON.parse(raw.toString()) as { type: string };
          if (msg.type === 'replay_complete') resolve();
        });
        ws.on('error', reject);
      });
    });

    await Promise.all(allReady);

    const start = Date.now();
    const allReceived = sockets.map(
      (ws) =>
        new Promise<void>((resolve, reject) => {
          const onMsg = (raw: WebSocket.RawData) => {
            const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
            if (msg.type === 'ball' && msg.seq === 6) {
              arrivalTimes.push(Date.now() - start);
              ws.off('message', onMsg);
              resolve();
            }
          };
          ws.on('message', onMsg);
          ws.on('error', reject);
        }),
    );

    await fetch(`${ctx.baseUrl}/api/matches/demo/simulate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    await Promise.all(allReceived);
    for (const ws of sockets) ws.close();

    expect(arrivalTimes).toHaveLength(clientCount);
    expect(Math.max(...arrivalTimes)).toBeLessThan(1000);
  });

  it('enforces prediction locking, no double predictions, and scores overs onto leaderboard', async () => {
    // Over 1 already started.
    const lockedRes = await fetch(`${ctx.baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '6-10' }),
    });
    expect(lockedRes.status).toBe(409);

    // Over 3 has not started yet.
    const okRes = await fetch(`${ctx.baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ innings: 1, over: 3, bucket: '6-10' }),
    });
    expect(okRes.status).toBe(201);

    // Duplicate prediction for Over 3 rejected.
    const dupRes = await fetch(`${ctx.baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ innings: 1, over: 3, bucket: '11+' }),
    });
    expect(dupRes.status).toBe(409);

    // Advance simulator until Over 3 completes.
    for (let i = 0; i < 24; i += 1) {
      const stats = await ctx.db.getOverStats('demo', 1, 3);
      if (stats.legalBalls >= 6) break;
      await ctx.simulator.step();
    }

    const boardRes = await fetch(`${ctx.baseUrl}/api/matches/demo/leaderboard`);
    expect(boardRes.status).toBe(200);
    const boardBody = (await boardRes.json()) as {
      leaderboard: Array<{ userName: string; totalPredictions: number }>;
    };
    expect(boardBody.leaderboard.length).toBe(1);
    expect(boardBody.leaderboard[0].userName).toBe('Fan One');
    expect(boardBody.leaderboard[0].totalPredictions).toBe(1);
  });

  it('enforces chat moderation (HTTP 422) and rate limit (HTTP 429)', async () => {
    const abusiveRes = await fetch(`${ctx.baseUrl}/api/matches/demo/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ text: 'You are an idiot' }),
    });
    expect(abusiveRes.status).toBe(422);

    for (let i = 0; i < 5; i += 1) {
      const ok = await fetch(`${ctx.baseUrl}/api/matches/demo/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${fanToken}`,
        },
        body: JSON.stringify({ text: `Great over number ${i + 1}` }),
      });
      expect(ok.status).toBe(201);
    }

    const limited = await fetch(`${ctx.baseUrl}/api/matches/demo/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ text: 'Sixth message within 10s' }),
    });
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBeTruthy();
  });

  it('answers Ask the Match from stored data and refuses unanswerable questions', async () => {
    const validRes = await fetch(`${ctx.baseUrl}/api/matches/demo/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Who is the top scorer?' }),
    });
    expect(validRes.status).toBe(200);
    const validBody = (await validRes.json()) as { answer: string; refused: boolean };
    expect(validBody.refused).toBe(false);
    expect(validBody.answer.length).toBeGreaterThan(10);

    const outOfScope = await fetch(`${ctx.baseUrl}/api/matches/demo/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'What will the weather be in London next Sunday?' }),
    });
    expect(outOfScope.status).toBe(200);
    const refusedBody = (await outOfScope.json()) as { refused: boolean };
    expect(refusedBody.refused).toBe(true);
  });

  it('validates numeric grounding and rejects invented numbers', () => {
    const facts = { batter: 'R. Sharma', runs: 24, balls: 12, strikeRate: 200 };
    expect(isGroundedText('R. Sharma scored 24 off 12 balls.', facts)).toBe(true);
    expect(isGroundedText('R. Sharma hit 99 off 12 balls.', facts)).toBe(false);
  });

  it('persists async ball commentary and generates a 3-highlight innings summary', async () => {
    // Advance until innings 1 completes (5 overs limit in test config).
    for (let i = 0; i < 45; i += 1) {
      if ((await ctx.db.getSummaries('demo')).some((s) => s.innings === 1)) break;
      await ctx.simulator.step();
    }

    // Allow microtask async commentary writes to settle.
    await new Promise((resolve) => setTimeout(resolve, 60));

    const ballsRes = await fetch(`${ctx.baseUrl}/api/matches/demo/balls?since=0`);
    const ballsBody = (await ballsRes.json()) as { balls: BallEvent[] };
    expect(ballsBody.balls.length).toBeGreaterThan(0);
    expect(ballsBody.balls.every((b) => typeof b.commentary === 'string' && b.commentary.length > 0)).toBe(true);

    const summariesRes = await fetch(`${ctx.baseUrl}/api/matches/demo/summaries`);
    expect(summariesRes.status).toBe(200);
    const summariesBody = (await summariesRes.json()) as {
      summaries: Array<{ innings: number; highlights: string[] }>;
    };
    const inn1 = summariesBody.summaries.find((s) => s.innings === 1);
    expect(inn1).toBeDefined();
    expect(inn1!.highlights).toHaveLength(3);
  });

  it('supports simultaneous chat, match-moment replies, persistent reactions, and presence', async () => {
    const fan2Signup = await fetch(`${ctx.baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'fan2@example.com',
        password: 'password123',
        name: 'Fan Two',
      }),
    });
    expect(fan2Signup.status).toBe(201);
    const fan2 = (await fan2Signup.json()) as { token: string; user: { id: string } };

    const ws1 = new WebSocket(`${ctx.wsBaseUrl}/ws?matchId=demo&since=999`);
    const ws2 = new WebSocket(`${ctx.wsBaseUrl}/ws?matchId=demo&since=999`);

    const waitReady = (ws: WebSocket) =>
      new Promise<void>((resolve, reject) => {
        ws.on('message', (raw) => {
          const msg = JSON.parse(raw.toString()) as { type: string };
          if (msg.type === 'replay_complete') resolve();
        });
        ws.on('error', reject);
      });

    await Promise.all([waitReady(ws1), waitReady(ws2)]);

    const reactionBroadcast = new Promise<{ messageId: string; reactions: Array<{ emoji: string; count: number }> }>(
      (resolve) => {
        ws2.on('message', (raw) => {
          const msg = JSON.parse(raw.toString()) as {
            type: string;
            messageId?: string;
            reactions?: Array<{ emoji: string; count: number }>;
          };
          if (msg.type === 'chat_reaction' && msg.messageId && msg.reactions) {
            resolve({ messageId: msg.messageId, reactions: msg.reactions });
          }
        });
      },
    );

    // Send simultaneously from two distinct users (including a reply to ball #1 and a long message).
    const longText = 'What a match! '.repeat(14).trim();
    const [resA, resB] = await Promise.all([
      fetch(`${ctx.baseUrl}/api/matches/demo/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${fan2.token}`,
        },
        body: JSON.stringify({
          text: longText,
          replyTo: { kind: 'ball', id: 'ball-1', seq: 1, label: 'SIX! (0.1)', snippet: 'Massive hit' },
        }),
      }),
      fetch(`${ctx.baseUrl}/api/matches/demo/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ text: 'Welcome to Fan Chat 2.0!' }),
      }),
    ]);

    expect(resA.status).toBe(201);
    expect(resB.status).toBe(201);
    const msgA = (await resA.json()) as { id: string; replyTo?: { seq?: number } };
    expect(msgA.replyTo?.seq).toBe(1);

    // Reject unsupported emoji.
    const badEmoji = await fetch(`${ctx.baseUrl}/api/matches/demo/chat/${msgA.id}/reactions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fan2.token}`,
      },
      body: JSON.stringify({ emoji: 'INVALID' }),
    });
    expect(badEmoji.status).toBe(400);

    // Add reaction (broadcasts over WS).
    const reactAdd = await fetch(`${ctx.baseUrl}/api/matches/demo/chat/${msgA.id}/reactions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fan2.token}`,
      },
      body: JSON.stringify({ emoji: '🔥' }),
    });
    expect(reactAdd.status).toBe(200);
    const added = (await reactAdd.json()) as { reactions: Array<{ emoji: string; count: number }> };
    expect(added.reactions).toHaveLength(1);
    expect(added.reactions[0].count).toBe(1);

    const wsEvent = await reactionBroadcast;
    expect(wsEvent.messageId).toBe(msgA.id);
    expect(wsEvent.reactions[0].emoji).toBe('🔥');

    // Toggle same reaction again -> removes it instead of duplicating.
    const reactRemove = await fetch(`${ctx.baseUrl}/api/matches/demo/chat/${msgA.id}/reactions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fan2.token}`,
      },
      body: JSON.stringify({ emoji: '🔥' }),
    });
    expect(reactRemove.status).toBe(200);
    const removed = (await reactRemove.json()) as { reactions: Array<{ emoji: string; count: number }> };
    expect(removed.reactions).toHaveLength(0);

    ws1.close();
    ws2.close();
  });
});
