import fs from 'node:fs';
import path from 'node:path';
import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import cors from 'cors';
import type { ServerConfig } from './config.js';
import { isDuplicateEntryError, type IKrikbuzzDatabase } from './dbTypes.js';
import type { AiService } from './ai.js';
import type { PubSubBus } from './pubsub.js';
import type { MatchSimulator } from './simulator.js';
import { RealCricketService } from './realCricketService.js';
import type { ChatReplyRef, PredictionBucket, ReactionEmoji } from './types.js';
import {
  createAuthMiddleware,
  signJwt,
  verifyPassword,
  type AuthenticatedRequest,
} from './auth.js';

const VALID_BUCKETS = new Set<PredictionBucket>(['0-5', '6-10', '11+']);
const VALID_REACTIONS = new Set<ReactionEmoji>(['❤️', '🔥', '👏', '🏏', '😂']);

function sanitizeReplyRef(raw: unknown): ChatReplyRef | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  const kind = candidate.kind === 'ball' || candidate.kind === 'message' ? candidate.kind : null;
  const id = typeof candidate.id === 'string' ? candidate.id.trim().slice(0, 120) : '';
  const label = typeof candidate.label === 'string' ? candidate.label.trim().slice(0, 80) : '';
  const snippet = typeof candidate.snippet === 'string' ? candidate.snippet.trim().slice(0, 160) : '';
  if (!kind || !id || !label || !snippet) return null;
  const seq = typeof candidate.seq === 'number' && Number.isInteger(candidate.seq) ? candidate.seq : undefined;
  return { kind, id, ...(seq !== undefined ? { seq } : {}), label, snippet };
}

function asyncHandler(
  fn: (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<void>,
): RequestHandler {
  return (req, res, next) => {
    void Promise.resolve(fn(req as AuthenticatedRequest, res, next)).catch(next);
  };
}

export interface AppDependencies {
  config: ServerConfig;
  db: IKrikbuzzDatabase;
  bus: PubSubBus;
  ai: AiService;
  simulator: MatchSimulator;
  realCricket?: RealCricketService;
  getConnectedClients?: () => number;
}

export function createApp(deps: AppDependencies) {
  const { config, db, bus, ai, simulator, getConnectedClients } = deps;
  const realCricket = deps.realCricket || new RealCricketService(config);
  const app = express();

  const { requireAuth, requireRole } = createAuthMiddleware(config.jwtSecret, (userId) =>
    db.findUserById(userId),
  );

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Instance-Id', config.instanceId);
    next();
  });
  app.use(
    cors({
      origin: config.corsOrigins.includes('*') ? true : config.corsOrigins,
      credentials: false,
      exposedHeaders: ['Retry-After'],
    }),
  );
  app.use(express.json({ limit: '64kb' }));

  // Malformed JSON error guard.
  app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    next(err);
  });

  // ---------------- Health & Runtime Status ----------------
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/status', (_req, res) => {
    const llmProvider = config.geminiApiKey
      ? 'gemini'
      : config.groqApiKey
        ? 'groq'
        : config.openRouterApiKey
          ? 'openrouter'
          : 'fallback';
    res.json({
      status: 'ok',
      instanceId: config.instanceId,
      dbDriver: db.driver,
      pubsubMode: bus.mode,
      connectedClients: getConnectedClients ? getConnectedClients() : 0,
      simulatorEnabled: config.enableSimulator,
      ballIntervalMs: config.ballIntervalMs,
      llmProvider,
    });
  });

  // ---------------- Auth (M1) ----------------
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  app.post(
    '/api/auth/signup',
    asyncHandler(async (req, res) => {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Enter a valid email address.' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }
      if (name.length < 2) {
        res.status(400).json({ error: 'Name must be at least 2 characters.' });
        return;
      }
      if (await db.findUserByEmail(email)) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      try {
        // Never allow client-supplied role escalation during signup.
        const user = await db.createUser({ email, password, name, role: 'fan' });
        const token = signJwt(user, config.jwtSecret, config.jwtExpiresInSeconds);
        res.status(201).json({ token, user });
      } catch (err) {
        if (isDuplicateEntryError(err)) {
          res.status(409).json({ error: 'An account with this email already exists.' });
          return;
        }
        throw err;
      }
    }),
  );

  app.post(
    '/api/auth/login',
    asyncHandler(async (req, res) => {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const stored = await db.findUserByEmail(email);
      if (!stored || !verifyPassword(password, stored.passwordHash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const user = {
        id: stored.id,
        email: stored.email,
        name: stored.name,
        role: stored.role,
        createdAt: stored.createdAt,
      };
      const token = signJwt(user, config.jwtSecret, config.jwtExpiresInSeconds);
      res.json({ token, user });
    }),
  );

  // ---------------- Matches & Balls (M2, M3 - demo match contract untouched) ----------------
  app.get(
    '/api/matches',
    asyncHandler(async (_req, res) => {
      res.json({ matches: await db.getMatches() });
    }),
  );

  // ---------------- Real-Time Provider Matches (strictly isolated from demo) ----------------
  app.get(
    '/api/real-matches',
    asyncHandler(async (req, res) => {
      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
      const payload = await realCricket.getMatches(forceRefresh);
      res.json(payload);
    }),
  );

  app.get(
    '/api/real-matches/:id',
    asyncHandler(async (req, res) => {
      const matchId = req.params.id.trim();
      if (!matchId || matchId === 'demo') {
        res.status(404).json({
          error: 'Simulated match "demo" is served at /api/matches/demo, not /api/real-matches.',
        });
        return;
      }
      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
      const payload = await realCricket.getMatchDetail(matchId, forceRefresh);
      if (payload.configured && !payload.match && !payload.error) {
        res.status(404).json({ error: 'Real match not found.' });
        return;
      }
      res.json(payload);
    }),
  );

  app.get(
    '/api/matches/:id',
    asyncHandler(async (req, res) => {
      const match = await db.getMatch(req.params.id);
      if (!match) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }
      res.json({ match });
    }),
  );

  app.get(
    '/api/matches/:id/balls',
    asyncHandler(async (req, res) => {
      const match = await db.getMatch(req.params.id);
      if (!match) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }
      const sinceRaw = Number(req.query.since ?? 0);
      const since = Number.isFinite(sinceRaw) && sinceRaw > 0 ? Math.floor(sinceRaw) : 0;
      const balls = await db.getBallsSince(match.id, since);
      res.json({ balls });
    }),
  );

  app.get(
    '/api/matches/:id/summaries',
    asyncHandler(async (req, res) => {
      const match = await db.getMatch(req.params.id);
      if (!match) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }
      res.json({ summaries: await db.getSummaries(match.id) });
    }),
  );

  // ---------------- Predictions & Leaderboard (M4) ----------------
  app.get(
    '/api/matches/:id/predictions',
    requireAuth,
    asyncHandler(async (req, res) => {
      const match = await db.getMatch(req.params.id);
      if (!match) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }
      const predictions = await db.getUserPredictions(match.id, req.user!.id);
      res.json({ predictions });
    }),
  );

  app.post(
    '/api/matches/:id/predictions',
    requireAuth,
    asyncHandler(async (req, res) => {
      const match = await db.getMatch(req.params.id);
      if (!match) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }

      const innings = Number(req.body?.innings);
      const over = Number(req.body?.over);
      const bucket = String(req.body?.bucket || '') as PredictionBucket;

      if (innings !== 1 && innings !== 2) {
        res.status(400).json({ error: 'innings must be 1 or 2.' });
        return;
      }
      if (!Number.isInteger(over) || over < 1 || over > match.oversLimit) {
        res.status(400).json({ error: `over must be an integer between 1 and ${match.oversLimit}.` });
        return;
      }
      if (!VALID_BUCKETS.has(bucket)) {
        res.status(400).json({ error: 'bucket must be 0-5, 6-10, or 11+.' });
        return;
      }

      if (await db.hasOverStarted(match.id, innings, over)) {
        res.status(409).json({ error: `Over ${over} has already started and predictions are locked.` });
        return;
      }

      try {
        const record = await db.createPrediction({
          matchId: match.id,
          userId: req.user!.id,
          userName: req.user!.name,
          innings,
          over,
          bucket,
        });
        res.status(201).json(record);
      } catch (err) {
        if (isDuplicateEntryError(err)) {
          res.status(409).json({
            error: `You already submitted a prediction for Innings ${innings}, Over ${over}.`,
          });
          return;
        }
        throw err;
      }
    }),
  );

  app.get(
    '/api/matches/:id/leaderboard',
    asyncHandler(async (req, res) => {
      const match = await db.getMatch(req.params.id);
      if (!match) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }
      res.json({ leaderboard: await db.getLeaderboard(match.id) });
    }),
  );

  // ---------------- Fan Chat (M5) ----------------
  app.get(
    '/api/matches/:id/chat',
    asyncHandler(async (req, res) => {
      const match = await db.getMatch(req.params.id);
      if (!match) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }
      res.json({ messages: await db.getChatHistory(match.id, 100) });
    }),
  );

  app.post(
    '/api/matches/:id/chat',
    requireAuth,
    asyncHandler(async (req, res) => {
      const match = await db.getMatch(req.params.id);
      if (!match) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }

      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!text) {
        res.status(400).json({ error: 'Message text cannot be empty.' });
        return;
      }
      if (text.length > 280) {
        res.status(400).json({ error: 'Message must be 280 characters or fewer.' });
        return;
      }

      const replyTo = sanitizeReplyRef(req.body?.replyTo);

      // Rate limit: 5 messages per 10 seconds per user (shared via Redis when configured).
      const userId = req.user!.id;
      const rateKey = `chat:${match.id}:${userId}`;
      const limitCheck = await bus.checkRateLimit(rateKey, 5, 10_000);
      if (!limitCheck.allowed) {
        res.setHeader('Retry-After', String(limitCheck.retryAfterSeconds));
        res.status(429).json({
          error: `Rate limit reached: max 5 messages per 10 seconds. Try again in ${limitCheck.retryAfterSeconds}s.`,
        });
        return;
      }

      // Moderation check before saving or broadcasting (HTTP 422 on abuse).
      const moderation = await ai.moderateChat(text);
      if (!moderation.allowed) {
        res.status(422).json({
          error: moderation.reason || 'Message blocked by moderation policy.',
        });
        return;
      }

      await bus.recordRateLimitEvent(rateKey, 10_000);

      const message = await db.insertChatMessage({
        matchId: match.id,
        userId,
        userName: req.user!.name,
        role: req.user!.role,
        text,
        replyTo,
      });

      await bus.publish({ kind: 'chat', matchId: match.id, message });
      res.status(201).json(message);
    }),
  );

  app.post(
    '/api/matches/:id/chat/:messageId/reactions',
    requireAuth,
    asyncHandler(async (req, res) => {
      const match = await db.getMatch(req.params.id);
      if (!match) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }
      const emoji = String(req.body?.emoji || '') as ReactionEmoji;
      if (!VALID_REACTIONS.has(emoji)) {
        res.status(400).json({ error: 'Unsupported reaction emoji.' });
        return;
      }
      const reactions = await db.toggleChatReaction(
        match.id,
        req.params.messageId,
        req.user!.id,
        emoji,
      );
      if (!reactions) {
        res.status(404).json({ error: 'Chat message not found.' });
        return;
      }
      await bus.publish({
        kind: 'chat_reaction',
        matchId: match.id,
        messageId: req.params.messageId,
        reactions,
      });
      res.json({ messageId: req.params.messageId, reactions });
    }),
  );

  // ---------------- Ask the Match (M6b) ----------------
  app.post(
    '/api/matches/:id/ask',
    asyncHandler(async (req, res) => {
      const match = await db.getMatch(req.params.id);
      if (!match) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }

      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      if (!question) {
        res.status(400).json({ error: 'Question cannot be empty.' });
        return;
      }

      const balls = await db.getAllBalls(match.id);
      const answer = await ai.answerMatchQuestion(match, balls, question);
      res.json(answer);
    }),
  );

  // ---------------- Admin Simulator Trigger (M1, M2) ----------------
  app.post(
    '/api/matches/:id/simulate',
    requireAuth,
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      if (req.params.id !== 'demo') {
        res.status(404).json({ error: 'Simulation is only enabled for match "demo".' });
        return;
      }

      const ball = await simulator.step();
      if (!ball) {
        res.status(409).json({
          error: 'Simulator is busy advancing the previous ball. Retry shortly.',
        });
        return;
      }
      res.status(201).json(ball);
    }),
  );

  // Unknown API route handler.
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Serve built frontend bundle in single-container production deployments.
  if (config.serveStatic) {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    if (fs.existsSync(indexHtml)) {
      app.use(express.static(distDir));
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api/') || req.path.startsWith('/ws')) {
          next();
          return;
        }
        res.sendFile(indexHtml);
      });
    }
  }

  // Global error handler.
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[server error]', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}
