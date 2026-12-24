import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import type { KrikbuzzDatabase } from './db.js';
import type { PubSubBus } from './pubsub.js';
import type { HubEvent } from './types.js';

interface ClientEntry {
  ws: WebSocket;
  matchId: string;
  replaying: boolean;
  highestBallSeqSent: number;
  liveBuffer: HubEvent[];
  isAlive: boolean;
}

/**
 * WebSocket hub mounted at `/ws?matchId=<id>&since=<seq>`.
 * Guarantees every missed ball after `since` is replayed strictly in order
 * BEFORE any buffered or live delivery frame is transmitted.
 */
export class MatchWebSocketHub {
  private readonly wss: WebSocketServer;
  private readonly clientsByMatch = new Map<string, Set<ClientEntry>>();
  private readonly unsubscribeBus: () => void;
  private readonly heartbeatTimer: NodeJS.Timeout;

  constructor(
    httpServer: HttpServer,
    private readonly db: KrikbuzzDatabase,
    bus: PubSubBus,
  ) {
    this.wss = new WebSocketServer({ server: httpServer, path: '/ws' });

    this.wss.on('connection', (ws, req) => {
      const requestUrl = new URL(req.url || '/ws', 'http://localhost');
      const matchId = requestUrl.searchParams.get('matchId')?.trim() || 'demo';
      const sinceRaw = Number(requestUrl.searchParams.get('since') || '0');
      const sinceSeq = Number.isFinite(sinceRaw) && sinceRaw > 0 ? Math.floor(sinceRaw) : 0;

      const entry: ClientEntry = {
        ws,
        matchId,
        replaying: true,
        highestBallSeqSent: sinceSeq,
        liveBuffer: [],
        isAlive: true,
      };

      let matchSet = this.clientsByMatch.get(matchId);
      if (!matchSet) {
        matchSet = new Set();
        this.clientsByMatch.set(matchId, matchSet);
      }
      matchSet.add(entry);

      ws.on('pong', () => {
        entry.isAlive = true;
      });

      ws.on('close', () => {
        this.removeClient(entry);
      });

      ws.on('error', () => {
        this.removeClient(entry);
      });

      // Step 1: Replay persisted missed balls strictly in ascending seq order.
      const missedBalls = this.db.getBallsSince(matchId, sinceSeq);
      for (const ball of missedBalls) {
        this.sendJson(ws, ball);
        if (ball.seq > entry.highestBallSeqSent) {
          entry.highestBallSeqSent = ball.seq;
        }
      }

      // Step 2: Flush any live events buffered during replay, deduplicating by seq.
      const buffered = entry.liveBuffer;
      entry.liveBuffer = [];
      for (const event of buffered) {
        this.deliverEvent(entry, event);
      }

      entry.replaying = false;
      this.sendJson(ws, { type: 'replay_complete', count: missedBalls.length });
    });

    this.unsubscribeBus = bus.subscribe((event) => {
      const clients = this.clientsByMatch.get(event.matchId);
      if (!clients || clients.size === 0) return;

      for (const entry of clients) {
        if (entry.replaying) {
          entry.liveBuffer.push(event);
        } else {
          this.deliverEvent(entry, event);
        }
      }
    });

    this.heartbeatTimer = setInterval(() => {
      for (const set of this.clientsByMatch.values()) {
        for (const entry of set) {
          if (!entry.isAlive) {
            entry.ws.terminate();
            this.removeClient(entry);
            continue;
          }
          entry.isAlive = false;
          entry.ws.ping();
        }
      }
    }, 30_000);
    this.heartbeatTimer.unref?.();
  }

  getConnectedClientCount(matchId?: string): number {
    if (matchId) return this.clientsByMatch.get(matchId)?.size || 0;
    let total = 0;
    for (const set of this.clientsByMatch.values()) total += set.size;
    return total;
  }

  private deliverEvent(entry: ClientEntry, event: HubEvent): void {
    if (entry.ws.readyState !== WebSocket.OPEN) return;

    if (event.kind === 'ball') {
      if (event.ball.seq <= entry.highestBallSeqSent) return;
      entry.highestBallSeqSent = event.ball.seq;
      this.sendJson(entry.ws, event.ball);
      return;
    }

    if (event.kind === 'commentary') {
      this.sendJson(entry.ws, {
        type: 'commentary',
        seq: event.seq,
        commentary: event.commentary,
      });
      return;
    }

    if (event.kind === 'chat') {
      this.sendJson(entry.ws, {
        type: 'chat',
        ...event.message,
        message: event.message,
      });
      return;
    }

    if (event.kind === 'leaderboard') {
      this.sendJson(entry.ws, {
        type: 'leaderboard',
        leaderboard: event.leaderboard,
      });
      return;
    }

    if (event.kind === 'innings_summary') {
      this.sendJson(entry.ws, {
        type: 'innings_summary',
        summary: event.summary,
      });
      return;
    }

    if (event.kind === 'match_reset') {
      entry.highestBallSeqSent = 0;
      this.sendJson(entry.ws, { type: 'match_reset', matchId: event.matchId });
    }
  }

  private sendJson(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  private removeClient(entry: ClientEntry): void {
    const set = this.clientsByMatch.get(entry.matchId);
    if (!set) return;
    set.delete(entry);
    if (set.size === 0) this.clientsByMatch.delete(entry.matchId);
  }

  async close(): Promise<void> {
    clearInterval(this.heartbeatTimer);
    this.unsubscribeBus();
    for (const set of this.clientsByMatch.values()) {
      for (const entry of set) {
        entry.ws.close();
      }
      set.clear();
    }
    this.clientsByMatch.clear();
    await new Promise<void>((resolve) => this.wss.close(() => resolve()));
  }
}
