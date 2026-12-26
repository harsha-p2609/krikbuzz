import http from 'node:http';
import { readConfig } from './config.js';
import { createDatabase } from './createDatabase.js';
import { AiService } from './ai.js';
import { PubSubBus } from './pubsub.js';
import { MatchWebSocketHub } from './wsHub.js';
import { MatchSimulator } from './simulator.js';
import { createApp } from './app.js';

async function main() {
  const config = readConfig();
  if (
    process.env.NODE_ENV === 'production' &&
    config.jwtSecret === 'dev-only-change-me-krikbuzz-secret'
  ) {
    throw new Error('JWT_SECRET must be set to a strong unique value in production.');
  }
  const db = await createDatabase(config);
  await db.seedAdmin(config.adminName, config.adminEmail, config.adminPassword);
  if (config.seedDemoFan) {
    await db.seedDemoFan(config.demoFanName, config.demoFanEmail, config.demoFanPassword);
  }
  await db.ensureDemoMatch(config.demoOversLimit);

  const bus = new PubSubBus(config.redisUrl);
  await bus.connect();

  const ai = new AiService(config);
  const simulator = new MatchSimulator(db, bus, ai, config.ballIntervalMs);
  await simulator.init();

  // Seed initial balls on a brand new DB so first-time visitors immediately see live state.
  if ((await db.getAllBalls('demo')).length === 0) {
    for (let i = 0; i < 6; i += 1) {
      await simulator.step();
    }
  }

  let wsHubRef: MatchWebSocketHub | null = null;
  const app = createApp({
    config,
    db,
    bus,
    ai,
    simulator,
    getConnectedClients: () => (wsHubRef ? wsHubRef.getConnectedClientCount() : 0),
  });
  const server = http.createServer(app);
  const wsHub = new MatchWebSocketHub(server, db, bus);
  wsHubRef = wsHub;

  server.listen(config.port, config.host, () => {
    console.log(
      `Krikbuzz Live API listening on http://${config.host}:${config.port} (instance=${config.instanceId}, db=${db.driver}, pubsub=${bus.mode}, simulator=${config.enableSimulator ? `${config.ballIntervalMs}ms` : 'off'})`,
    );
    if (config.enableSimulator) {
      simulator.start();
    }
  });

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    simulator.stop();
    await wsHub.close();
    await bus.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((err) => {
  console.error('Failed to start Krikbuzz Live server:', err);
  process.exit(1);
});
