import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import type { IKrikbuzzDatabase } from './dbTypes.js';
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

function serializeHubEvent(event: HubEvent): string {
  switch (event.kind) {
    case 'ball':
      return JSON.stringify(event.ball);
    case 'commentary':
      return JSON.stringify({
        type: 'commentary',
        seq: event.seq,
        commentary: event.commentary,
      });
    case 'chat':
      return JSON.stringify({
        type: 'chat',
        ...event.message,
        message: event.message,
      });
    case 'chat_reaction':
      return JSON.stringify({
        type: 'chat_reaction',
        messageId: event.messageId,
        reactions: event.reactions,
      });
    case 'presence':
      return JSON.stringify({
        type: 'presence',
        matchId: event.matchId,
        count: event.count,
      });
    case 'leaderboard':
      return JSON.stringify({
        type: 'leaderboard',
        leaderboard: event.leaderboard,
      });
    case 'innings_summary':
      return JSON.stringify({
        type: 'innings_summary',
        summary: event.summary,
      });
    case 'match_reset':
      return JSON.stringify({
        type: 'match_reset',
        matchId: event.matchId,
      });
  }
}

/**
 * WebSocket hub mounted at `/ws?matchId=<id>&since=<seq>`.
 * Guarantees every missed ball after `since` is replayed strictly in order
 * BEFORE any buffered or live delivery frame is transmitted.
 * Pre-serializes each broadcast payload once per event rather than per socket.
 */
export class MatchWebSocketHub {
  private readonly wss: WebSocketServer;
  private readonly clientsByMatch = new Map<string, Set<ClientEntry>>();
  private readonly unsubscribeBus: () => void;
  private readonly heartbeatTimer: NodeJS.Timeout;

  constructor(
    httpServer: HttpServer,
    private readonly db: IKrikbuzzDatabase,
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
      void this.handleReplay(entry, ws, matchId, sinceSeq);
    });

    this.unsubscribeBus = bus.subscribe((event) => {
      const clients = this.clientsByMatch.get(event.matchId);
      if (!clients || clients.size === 0) return;

      // Serialize once for all connected clients watching this match.
      const payload = serializeHubEvent(event);

      for (const entry of clients) {
        if (entry.replaying) {
          entry.liveBuffer.push(event);
        } else {
          this.deliverEvent(entry, event, payload);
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

  private async handleReplay(
    entry: ClientEntry,
    ws: WebSocket,
    matchId: string,
    sinceSeq: number,
  ): Promise<void> {
    try {
      const missedBalls = await this.db.getBallsSince(matchId, sinceSeq);
      if (ws.readyState !== WebSocket.OPEN) return;

      for (const ball of missedBalls) {
        this.sendRaw(ws, JSON.stringify(ball));
        if (ball.seq > entry.highestBallSeqSent) {
          entry.highestBallSeqSent = ball.seq;
        }
      }

      // Flush any live events buffered during replay, deduplicating by seq.
      const buffered = entry.liveBuffer;
      entry.liveBuffer = [];
      for (const event of buffered) {
        this.deliverEvent(entry, event, serializeHubEvent(event));
      }

      entry.replaying = false;
      this.sendRaw(ws, JSON.stringify({ type: 'replay_complete', count: missedBalls.length }));
      this.broadcastPresence(matchId);
    } catch (err) {
      console.error('[ws replay error]', err);
      if (ws.readyState === WebSocket.OPEN) {
        ws.close(1011, 'Failed to replay match history');
      }
      this.removeClient(entry);
    }
  }

  getConnectedClientCount(matchId?: string): number {
    if (matchId) return this.clientsByMatch.get(matchId)?.size || 0;
    let total = 0;
    for (const set of this.clientsByMatch.values()) total += set.size;
    return total;
  }

  private deliverEvent(entry: ClientEntry, event: HubEvent, serializedPayload: string): void {
    if (entry.ws.readyState !== WebSocket.OPEN) return;

    if (event.kind === 'ball') {
      if (event.ball.seq <= entry.highestBallSeqSent) return;
      entry.highestBallSeqSent = event.ball.seq;
      this.sendRaw(entry.ws, serializedPayload);
      return;
    }

    if (event.kind === 'match_reset') {
      entry.highestBallSeqSent = 0;
      this.sendRaw(entry.ws, serializedPayload);
      return;
    }

    this.sendRaw(entry.ws, serializedPayload);
  }

  private sendRaw(ws: WebSocket, payload: string): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  }

  private broadcastPresence(matchId: string): void {
    const count = this.clientsByMatch.get(matchId)?.size || 0;
    const payload = JSON.stringify({ type: 'presence', matchId, count });
    const set = this.clientsByMatch.get(matchId);
    if (!set) return;
    for (const entry of set) {
      this.sendRaw(entry.ws, payload);
    }
  }

  private removeClient(entry: ClientEntry): void {
    const set = this.clientsByMatch.get(entry.matchId);
    if (!set) return;
    set.delete(entry);
    if (set.size === 0) {
      this.clientsByMatch.delete(entry.matchId);
      return;
    }
    this.broadcastPresence(entry.matchId);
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
