import type {
  BallEvent,
  ChatMessage,
  ChatReactionSummary,
  InningsSummary,
  LeaderboardEntry,
} from '../types/cricket';
import { buildWsUrl } from './config';

export type WsIncomingMessage =
  | ({ type: 'ball' } & BallEvent)
  | ({ type: 'commentary'; seq: number; commentary: string })
  | ({ type: 'chat'; message: ChatMessage } | ({ type: 'chat' } & ChatMessage))
  | { type: 'chat_reaction'; messageId: string; reactions: ChatReactionSummary[] }
  | { type: 'presence'; matchId?: string; count: number }
  | { type: 'leaderboard'; leaderboard: LeaderboardEntry[] }
  | { type: 'innings_summary'; summary: InningsSummary }
  | { type: 'match_reset'; matchId?: string }
  | { type: 'replay_complete'; count?: number };

export interface MatchSocketCallbacks {
  getLastSeq: () => number;
  onStatusChange: (status: 'connecting' | 'live' | 'reconnecting' | 'offline') => void;
  onMessage: (message: WsIncomingMessage) => void;
  onReconnectCount?: (count: number) => void;
}

/**
 * Reconnecting WebSocket client that strictly passes `?matchId=<id>&since=<lastSeq>`
 * on every connection attempt so missed deliveries are replayed before live frames.
 */
export class MatchSocketClient {
  private matchId: string;
  private callbacks: MatchSocketCallbacks;
  private socket: WebSocket | null = null;
  private closedManually = false;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;

  constructor(matchId: string, callbacks: MatchSocketCallbacks) {
    this.matchId = matchId;
    this.callbacks = callbacks;
  }

  connect(): void {
    this.closedManually = false;
    this.openSocket();
  }

  disconnect(): void {
    this.closedManually = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
  }

  /**
   * Forces a connection drop and immediate replay reconnect from the current `lastSeq`.
   * Useful for verifying M3 catch-up behavior during walkthroughs and QA.
   */
  simulateReconnect(): void {
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
    if (!this.closedManually) {
      this.scheduleReconnect(250);
    }
  }

  private openSocket(): void {
    const since = this.callbacks.getLastSeq();
    const url = buildWsUrl(this.matchId, since);
    this.callbacks.onStatusChange(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');

    try {
      const ws = new WebSocket(url);
      this.socket = ws;

      ws.addEventListener('open', () => {
        if (this.closedManually) {
          ws.close();
          return;
        }
        if (this.reconnectAttempts > 0) {
          this.callbacks.onReconnectCount?.(this.reconnectAttempts);
        }
        this.reconnectAttempts = 0;
        this.callbacks.onStatusChange('live');
      });

      ws.addEventListener('message', (event) => {
        try {
          const parsed = JSON.parse(String(event.data)) as WsIncomingMessage;
          if (parsed && typeof parsed === 'object' && 'type' in parsed) {
            this.callbacks.onMessage(parsed);
          }
        } catch {
          // Ignore malformed JSON frames cleanly.
        }
      });

      ws.addEventListener('close', () => {
        this.socket = null;
        if (this.closedManually) return;
        if (!navigator.onLine) {
          this.callbacks.onStatusChange('offline');
          return;
        }
        const delay = Math.min(10000, 600 * Math.pow(1.6, this.reconnectAttempts));
        this.reconnectAttempts += 1;
        this.scheduleReconnect(delay);
      });

      ws.addEventListener('error', () => {
        ws.close();
      });
    } catch {
      this.callbacks.onStatusChange('offline');
    }
  }

  private scheduleReconnect(delayMs: number): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
    }
    this.callbacks.onStatusChange('reconnecting');
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.closedManually) {
        this.openSocket();
      }
    }, delayMs);
  }
}
