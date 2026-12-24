import { EventEmitter } from 'node:events';
import { createClient } from 'redis';
import type { HubEvent } from './types.js';

type AppRedisClient = ReturnType<typeof createClient>;

const CHANNEL = 'krikbuzz:hub:events';

export type HubEventHandler = (event: HubEvent) => void;

/**
 * Pub/sub fan-out bus supporting Redis across multiple backend instances (G1)
 * with automatic local in-process fallback when REDIS_URL is not configured.
 */
export class PubSubBus {
  private readonly redisUrl: string;
  private readonly localBus = new EventEmitter();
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
