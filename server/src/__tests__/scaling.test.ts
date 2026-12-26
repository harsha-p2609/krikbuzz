import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { readConfig } from '../config.js';
import { KrikbuzzDatabase } from '../db.js';
import { AiService } from '../ai.js';
import { PubSubBus } from '../pubsub.js';
import { MatchSimulator } from '../simulator.js';
import { MatchWebSocketHub } from '../wsHub.js';
import { createApp } from '../app.js';
import type { BallEvent } from '../types.js';

interface HubInstance {
  id: string;
  baseUrl: string;
  wsUrl: string;
  db: KrikbuzzDatabase;
  wsHub: MatchWebSocketHub;
  simulator: MatchSimulator;
  server: http.Server;
}

describe('G1 multi-instance hub fan-out & status', () => {
  const sharedBus = new PubSubBus('');
  let hub1: HubInstance;
  let hub2: HubInstance;

  async function spawnInstance(instanceId: string, enableSimulator: boolean): Promise<HubInstance> {
    const config = readConfig({
      instanceId,
      dbPath: ':memory:',
      redisUrl: '',
      enableSimulator,
      ballIntervalMs: 2500,
      demoOversLimit: 5,
      jwtSecret: 'test-scaling-secret',
      geminiApiKey: '',
      groqApiKey: '',
      openRouterApiKey: '',
    });

    const db = new KrikbuzzDatabase(config.dbPath);
    await db.ensureDemoMatch(config.demoOversLimit);
    const ai = new AiService(config);
    const simulator = new MatchSimulator(db, sharedBus, ai, config.ballIntervalMs);
    await simulator.init();

    let hubRef: MatchWebSocketHub | null = null;
    const app = createApp({
      config,
      db,
      bus: sharedBus,
      ai,
      simulator,
      getConnectedClients: () => (hubRef ? hubRef.getConnectedClientCount() : 0),
    });
    const server = http.createServer(app);
    const wsHub = new MatchWebSocketHub(server, db, sharedBus);
    hubRef = wsHub;

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Bind failed');

    return {
      id: instanceId,
      baseUrl: `http://127.0.0.1:${addr.port}`,
      wsUrl: `ws://127.0.0.1:${addr.port}`,
      db,
      wsHub,
      simulator,
      server,
    };
  }

  beforeAll(async () => {
    await sharedBus.connect();
    hub1 = await spawnInstance('hub-1', true);
    hub2 = await spawnInstance('hub-2', false);
  });

  afterAll(async () => {
    hub1.simulator.stop();
    hub2.simulator.stop();
    await hub1.wsHub.close();
    await hub2.wsHub.close();
    await new Promise<void>((resolve) => hub1.server.close(() => resolve()));
    await new Promise<void>((resolve) => hub2.server.close(() => resolve()));
    await sharedBus.close();
    await hub1.db.close();
    await hub2.db.close();
  });

  it('exposes X-Instance-Id header and GET /api/status without altering /api/health', async () => {
    const h1 = await fetch(`${hub1.baseUrl}/api/health`);
    expect(h1.headers.get('x-instance-id')).toBe('hub-1');
    expect(await h1.json()).toEqual({ status: 'ok' });

    const s2 = await fetch(`${hub2.baseUrl}/api/status`);
    expect(s2.status).toBe(200);
    expect(s2.headers.get('x-instance-id')).toBe('hub-2');
    const body = (await s2.json()) as {
      instanceId: string;
      pubsubMode: string;
      simulatorEnabled: boolean;
      llmProvider: string;
    };
    expect(body.instanceId).toBe('hub-2');
    expect(body.pubsubMode).toBe('local');
    expect(body.simulatorEnabled).toBe(false);
    expect(body.llmProvider).toBe('fallback');
  });

  it('delivers a ball published on hub-1 to a WS client connected only to hub-2 within 1 second', async () => {
    const ws = new WebSocket(`${hub2.wsUrl}/ws?matchId=demo&since=0`);

    await new Promise<void>((resolve, reject) => {
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as { type: string };
        if (msg.type === 'replay_complete') resolve();
      });
      ws.on('error', reject);
    });

    const start = Date.now();
    const receivedBall = await new Promise<BallEvent>((resolve, reject) => {
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as BallEvent;
        if (msg.type === 'ball') resolve(msg);
      });
      ws.on('error', reject);
      void hub1.simulator.step();
    });

    const elapsedMs = Date.now() - start;
    ws.close();

    expect(receivedBall.seq).toBe(1);
    expect(elapsedMs).toBeLessThan(1000);
  });
});
