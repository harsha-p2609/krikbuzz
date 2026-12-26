import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function loadDotEnvFile(): void {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadDotEnvFile();

export interface ServerConfig {
  port: number;
  host: string;
  corsOrigins: string[];
  jwtSecret: string;
  jwtExpiresInSeconds: number;
  mongodbUri: string;
  mongodbDbName: string;
  dbPath: string;
  redisUrl: string;
  ballIntervalMs: number;
  enableSimulator: boolean;
  demoOversLimit: number;
  adminName: string;
  adminEmail: string;
  adminPassword: string;
  demoFanName: string;
  demoFanEmail: string;
  demoFanPassword: string;
  seedDemoFan: boolean;
  instanceId: string;
  serveStatic: boolean;
  geminiApiKey: string;
  geminiModel: string;
  groqApiKey: string;
  groqModel: string;
  openRouterApiKey: string;
  openRouterModel: string;
  cricketApiKey: string;
  cricketApiBaseUrl: string;
  realMatchCacheMs: number;
}

export function readConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  const rawOrigins = process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:5174';
  const corsOrigins = rawOrigins
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  const parsedInterval = Number(process.env.BALL_INTERVAL_MS || '2800');
  const parsedOvers = Number(process.env.DEMO_OVERS_LIMIT || '5');
  const parsedCacheSec = Number(process.env.REAL_MATCH_CACHE_SECONDS || '60');
  const parsedExpiry = Number(process.env.JWT_EXPIRES_IN_SECONDS || '604800');

  return {
    port: Number(process.env.PORT || '8080'),
    host: process.env.HOST || '0.0.0.0',
    corsOrigins,
    jwtSecret: process.env.JWT_SECRET || 'dev-only-change-me-krikbuzz-secret',
    jwtExpiresInSeconds: Number.isFinite(parsedExpiry) && parsedExpiry > 0 ? parsedExpiry : 604800,
    mongodbUri: (process.env.MONGODB_URI || '').trim(),
    mongodbDbName: (process.env.MONGODB_DB_NAME || 'krikbuzz_live').trim() || 'krikbuzz_live',
    dbPath: process.env.DB_PATH || './data/krikbuzz.db',
    redisUrl: (process.env.REDIS_URL || '').trim(),
    ballIntervalMs:
      Number.isFinite(parsedInterval) && parsedInterval >= 200 ? parsedInterval : 2800,
    enableSimulator: (process.env.ENABLE_SIMULATOR || 'true').toLowerCase() !== 'false',
    demoOversLimit:
      Number.isFinite(parsedOvers) && parsedOvers >= 1 && parsedOvers <= 50 ? parsedOvers : 5,
    adminName: process.env.ADMIN_NAME || 'Match Admin',
    adminEmail: (process.env.ADMIN_EMAIL || 'admin@krikbuzz.local').toLowerCase(),
    adminPassword: process.env.ADMIN_PASSWORD || 'admin123',
    demoFanName: process.env.DEMO_FAN_NAME || 'Demo Fan',
    demoFanEmail: (process.env.DEMO_FAN_EMAIL || 'fan@krikbuzz.local').toLowerCase(),
    demoFanPassword: process.env.DEMO_FAN_PASSWORD || 'fan123',
    seedDemoFan: (process.env.SEED_DEMO_FAN || 'true').toLowerCase() !== 'false',
    instanceId: process.env.INSTANCE_ID || `hub-${crypto.randomBytes(4).toString('hex')}`,
    serveStatic: (process.env.SERVE_STATIC || 'true').toLowerCase() !== 'false',
    geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
    geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
    groqApiKey: (process.env.GROQ_API_KEY || '').trim(),
    groqModel: process.env.GROQ_MODEL || 'llama-3.1-8b-instant',
    openRouterApiKey: (process.env.OPENROUTER_API_KEY || '').trim(),
    openRouterModel: process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.1-8b-instruct:free',
    cricketApiKey: (
      process.env.CRICKET_API_KEY ||
      process.env.CRICKETDATA_API_KEY ||
      ''
    ).trim(),
    cricketApiBaseUrl: (process.env.CRICKET_API_BASE_URL || 'https://api.cricapi.com/v1')
      .trim()
      .replace(/\/+$/, ''),
    realMatchCacheMs:
      Number.isFinite(parsedCacheSec) && parsedCacheSec >= 15 ? parsedCacheSec * 1000 : 60_000,
    ...overrides,
  };
}
