import { EventEmitter } from 'node:events';
import { createClient } from 'redis';
import type { HubEvent } from './types.js';

type AppRedisClient = ReturnType<typeof createClient>;

const CHANNEL = 'krikbuzz:hub:events';

export type HubEventHandler = (event: HubEvent) => void;

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/**
 * Pub/sub fan-out bus and distributed rate-limit store supporting Redis
 * across multiple backend instances (G1) with automatic local fallback.
 */
export class PubSubBus {
  private readonly redisUrl: string;
  private readonly localBus = new EventEmitter();
  private readonly localWindows = new Map<string, number[]>();
  private publisher: AppRedisClient | null = null;
  private subscriber: AppRedisClient | null = null;
  private handlers = new Set<HubEventHandler>();
  private usingRedis = false;

  constructor(redisUrl: string) {
    this.redisUrl = redisUrl;
    this.localBus.setMaxListeners(100);
  }

  get mode(): 'redis' | 'local' {
    return this.usingRedis ? 'redis' : 'local';
  }

  async connect(): Promise<void> {
    if (!this.redisUrl) {
      this.usingRedis = false;
      return;
    }

    try {
      const pub = createClient({ url: this.redisUrl });
      const sub = pub.duplicate();
      pub.on('error', (err) => console.error('[redis:pub]', err.message));
      sub.on('error', (err) => console.error('[redis:sub]', err.message));

      await Promise.all([pub.connect(), sub.connect()]);
      await sub.subscribe(CHANNEL, (rawMessage) => {
        try {
          const event = JSON.parse(rawMessage) as HubEvent;
          for (const handler of this.handlers) {
            handler(event);
          }
        } catch {
          // Ignore malformed pub/sub frames.
        }
      });

      this.publisher = pub;
      this.subscriber = sub;
      this.usingRedis = true;
    } catch (err) {
      console.warn(
        '[pubsub] Redis unavailable, falling back to local event bus:',
        err instanceof Error ? err.message : String(err),
      );
      this.usingRedis = false;
    }
  }

  subscribe(handler: HubEventHandler): () => void {
    this.handlers.add(handler);
    const localListener = (event: HubEvent) => handler(event);
    this.localBus.on('event', localListener);

    return () => {
      this.handlers.delete(handler);
      this.localBus.off('event', localListener);
    };
  }

  async publish(event: HubEvent): Promise<void> {
    if (this.usingRedis && this.publisher) {
      await this.publisher.publish(CHANNEL, JSON.stringify(event));
      return;
    }
    this.localBus.emit('event', event);
  }

  /**
   * Sliding-window rate limit check shared via Redis when available (G1),
   * otherwise enforced in memory. Call `record` only after accepting the action
   * or use `checkAndRecord` for strict request limiting.
   */
  async checkRateLimit(
    key: string,
    maxEvents: number,
    windowMs: number,
  ): Promise<RateLimitResult> {
    const now = Date.now();
    const cutoff = now - windowMs;

    if (this.usingRedis && this.publisher) {
      try {
        const redisKey = `krikbuzz:rl:${key}`;
        await this.publisher.zRemRangeByScore(redisKey, 0, cutoff);
        const count = await this.publisher.zCard(redisKey);
        if (count >= maxEvents) {
          const oldest = await this.publisher.zRangeWithScores(redisKey, 0, 0);
          const oldestTs = oldest[0]?.score ?? now;
          const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - (now - oldestTs)) / 1000));
          return { allowed: false, retryAfterSeconds };
        }
        return { allowed: true, retryAfterSeconds: 0 };
      } catch {
        // Fall through to local window on transient Redis failure.
      }
    }

    const recent = (this.localWindows.get(key) || []).filter((ts) => ts > cutoff);
    this.localWindows.set(key, recent);
    if (recent.length >= maxEvents) {
      const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000));
      return { allowed: false, retryAfterSeconds };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }

  async recordRateLimitEvent(key: string, windowMs: number): Promise<void> {
    const now = Date.now();
    const cutoff = now - windowMs;

    if (this.usingRedis && this.publisher) {
      try {
        const redisKey = `krikbuzz:rl:${key}`;
        const member = `${now}-${Math.random().toString(36).slice(2, 8)}`;
        await this.publisher.zAdd(redisKey, { score: now, value: member });
        await this.publisher.zRemRangeByScore(redisKey, 0, cutoff);
        await this.publisher.pExpire(redisKey, windowMs + 2000);
        return;
      } catch {
        // Fall through to local window on transient Redis failure.
      }
    }

    const recent = (this.localWindows.get(key) || []).filter((ts) => ts > cutoff);
    recent.push(now);
    this.localWindows.set(key, recent);
  }

  async close(): Promise<void> {
    if (this.subscriber) {
      await this.subscriber.unsubscribe(CHANNEL).catch(() => {});
      await this.subscriber.quit().catch(() => {});
      this.subscriber = null;
    }
    if (this.publisher) {
      await this.publisher.quit().catch(() => {});
      this.publisher = null;
    }
    this.usingRedis = false;
  }
}
