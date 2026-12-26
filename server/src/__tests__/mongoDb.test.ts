import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoClient } from 'mongodb';
import { MongoKrikbuzzDatabase } from '../mongoDb.js';
import { DuplicateEntryError } from '../dbTypes.js';

const testUri = process.env.TEST_MONGODB_URI?.trim() || '';
const suite = testUri ? describe : describe.skip;

suite('MongoKrikbuzzDatabase integration tests', () => {
  const dbName = `krikbuzz_test_${crypto.randomBytes(4).toString('hex')}`;
  let db: MongoKrikbuzzDatabase;

  beforeAll(async () => {
    db = new MongoKrikbuzzDatabase(testUri, dbName);
    await db.connect();
    await db.ensureDemoMatch(5);
  });

  afterAll(async () => {
    await db.close();
    const cleanupClient = new MongoClient(testUri);
    await cleanupClient.connect();
    await cleanupClient.db(dbName).dropDatabase();
    await cleanupClient.close();
  });

  it('enforces unique users and supports auth lookups', async () => {
    const user = await db.createUser({
      name: 'Mongo Fan',
      email: 'mongofan@example.com',
      password: 'password123',
      role: 'fan',
    });
    expect(user.role).toBe('fan');

    const byEmail = await db.findUserByEmail('MONGOFAN@example.com');
    expect(byEmail?.id).toBe(user.id);

    const byId = await db.findUserById(user.id);
    expect(byId?.email).toBe('mongofan@example.com');

    await expect(
      db.createUser({
        name: 'Duplicate Fan',
        email: 'mongofan@example.com',
        password: 'password123',
        role: 'fan',
      }),
    ).rejects.toBeInstanceOf(DuplicateEntryError);
  });

  it('assigns strictly increasing ball seqs atomically and replays in order', async () => {
    const baseBall = {
      type: 'ball' as const,
      matchId: 'demo',
      innings: 1 as const,
      over: 1,
      battingTeam: 'MUM',
      bowlingTeam: 'BLR',
      batter: 'R. Sharma',
      nonStriker: 'I. Kishan',
      bowler: 'M. Siraj',
      runsOffBat: 1,
      extraRuns: 0,
      totalRuns: 1,
      extraType: null,
      isLegal: true,
      isWicket: false,
      wicketType: null,
      dismissedBatter: null,
      fielder: null,
      commentary: null,
      commentaryStatus: 'pending' as const,
      timestamp: new Date().toISOString(),
    };

    const inserted = await Promise.all([
      db.insertBall({ ...baseBall, ballInOver: 1 }),
      db.insertBall({ ...baseBall, ballInOver: 2 }),
      db.insertBall({ ...baseBall, ballInOver: 3 }),
      db.insertBall({ ...baseBall, ballInOver: 4 }),
      db.insertBall({ ...baseBall, ballInOver: 5 }),
      db.insertBall({ ...baseBall, ballInOver: 6 }),
    ]);

    const seqs = inserted.map((b) => b.seq).sort((a, b) => a - b);
    expect(seqs).toEqual([1, 2, 3, 4, 5, 6]);

    await db.updateBallCommentary('demo', 2, 'Single tapped to mid-on.');
    const replay = await db.getBallsSince('demo', 1);
    expect(replay.map((b) => b.seq)).toEqual([2, 3, 4, 5, 6]);
    expect(replay[0].commentary).toBe('Single tapped to mid-on.');
    expect(replay[0].commentaryStatus).toBe('ready');

    const stats = await db.getOverStats('demo', 1, 1);
    expect(stats).toEqual({ runs: 6, legalBalls: 6 });
    expect(await db.hasOverStarted('demo', 1, 1)).toBe(true);
    expect(await db.hasOverStarted('demo', 1, 2)).toBe(false);
  });

  it('enforces unique predictions, scores completed overs, and builds leaderboard', async () => {
    const user = await db.findUserByEmail('mongofan@example.com');
    expect(user).not.toBeNull();

    await db.createPrediction({
      matchId: 'demo',
      userId: user!.id,
      userName: user!.name,
      innings: 1,
      over: 1,
      bucket: '6-10',
    });

    await expect(
      db.createPrediction({
        matchId: 'demo',
        userId: user!.id,
        userName: user!.name,
        innings: 1,
        over: 1,
        bucket: '0-5',
      }),
    ).rejects.toBeInstanceOf(DuplicateEntryError);

    const scoredCount = await db.scoreOverPredictions('demo', 1, 1);
    expect(scoredCount).toBe(1);

    const board = await db.getLeaderboard('demo');
    expect(board).toHaveLength(1);
    expect(board[0].points).toBe(10);
    expect(board[0].exactHits).toBe(1);
  });

  it('persists chat replies, toggles unique reactions, saves summaries, and resets cleanly', async () => {
    const user = await db.findUserByEmail('mongofan@example.com');
    expect(user).not.toBeNull();

    const msg = await db.insertChatMessage({
      matchId: 'demo',
      userId: user!.id,
      userName: user!.name,
      role: 'fan',
      text: 'Nice start!',
      replyTo: { kind: 'ball', id: 'ball-1', seq: 1, label: '1 RUN (0.1)', snippet: 'Single' },
    });

    const added = await db.toggleChatReaction('demo', msg.id, user!.id, '🔥');
    expect(added).toEqual([{ emoji: '🔥', count: 1, userIds: [user!.id] }]);

    const history = await db.getChatHistory('demo', 20);
    expect(history).toHaveLength(1);
    expect(history[0].replyTo?.seq).toBe(1);
    expect(history[0].reactions).toEqual([{ emoji: '🔥', count: 1, userIds: [user!.id] }]);

    const removed = await db.toggleChatReaction('demo', msg.id, user!.id, '🔥');
    expect(removed).toEqual([]);

    await db.saveSummary('demo', {
      innings: 1,
      battingTeam: 'MUM',
      score: '6/0 (1.0)',
      highlights: ['H1', 'H2', 'H3'],
      generatedAt: new Date().toISOString(),
    });
    expect(await db.getSummaries('demo')).toHaveLength(1);

    await db.resetDemoMatchState('demo');
    expect(await db.getAllBalls('demo')).toEqual([]);
    expect(await db.getSummaries('demo')).toEqual([]);
    const nextBall = await db.insertBall({
      type: 'ball',
      matchId: 'demo',
      innings: 1,
      over: 1,
      ballInOver: 1,
      battingTeam: 'MUM',
      bowlingTeam: 'BLR',
      batter: 'R. Sharma',
      nonStriker: 'I. Kishan',
      bowler: 'M. Siraj',
      runsOffBat: 4,
      extraRuns: 0,
      totalRuns: 4,
      extraType: null,
      isLegal: true,
      isWicket: false,
      wicketType: null,
      dismissedBatter: null,
      fielder: null,
      commentary: null,
      commentaryStatus: 'pending',
      timestamp: new Date().toISOString(),
    });
    expect(nextBall.seq).toBe(1);
  });
});
