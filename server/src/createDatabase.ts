import type { ServerConfig } from './config.js';
import type { IKrikbuzzDatabase } from './dbTypes.js';
import { KrikbuzzDatabase } from './db.js';
import { MongoKrikbuzzDatabase } from './mongoDb.js';

export async function createDatabase(config: ServerConfig): Promise<IKrikbuzzDatabase> {
  if (config.mongodbUri) {
    const mongo = new MongoKrikbuzzDatabase(config.mongodbUri, config.mongodbDbName);
    await mongo.connect();
    return mongo;
  }
  return new KrikbuzzDatabase(config.dbPath);
}
