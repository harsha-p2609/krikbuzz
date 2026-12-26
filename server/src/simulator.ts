import type { IKrikbuzzDatabase } from './dbTypes.js';
import type { AiService } from './ai.js';
import type { PubSubBus } from './pubsub.js';
import type { BallEvent, ExtraType } from './types.js';
import { computeMatchState } from './cricketMath.js';

const LINEUPS: Record<string, { batters: string[]; bowlers: string[]; fielders: string[] }> = {
  MUM: {
    batters: [
      'R. Sharma',
      'I. Kishan',
      'S. Yadav',
      'T. Varma',
      'H. Pandya',
      'T. David',
      'N. Dhir',
      'P. Chawla',
      'J. Bumrah',
      'G. Coetzee',
      'A. Madhwal',
    ],
    bowlers: ['J. Bumrah', 'H. Pandya', 'G. Coetzee', 'P. Chawla', 'A. Madhwal'],
    fielders: ['S. Yadav', 'T. Varma', 'I. Kishan', 'H. Pandya', 'T. David'],
  },
  BLR: {
    batters: [
      'V. Kohli',
      'F. du Plessis',
      'R. Patidar',
      'G. Maxwell',
      'C. Green',
      'D. Karthik',
      'M. Lomror',
      'K. Sharma',
      'M. Siraj',
      'Y. Dayal',
      'L. Ferguson',
    ],
    bowlers: ['M. Siraj', 'L. Ferguson', 'Y. Dayal', 'C. Green', 'K. Sharma'],
    fielders: ['V. Kohli', 'G. Maxwell', 'F. du Plessis', 'D. Karthik', 'R. Patidar'],
  },
};

export class MatchSimulator {
  private readonly matchId = 'demo';
  private innings: 1 | 2 = 1;
  private legalBallsInInnings = 0;
  private wicketsInInnings = 0;
  private strikerIdx = 0;
  private nonStrikerIdx = 1;
  private nextBatterIdx = 2;
  private seed = Date.now() % 1_000_000;
  private timer: NodeJS.Timeout | null = null;
  private resetCooldownTicks = 0;
  private busy = false;

  private initialized = false;

  constructor(
    private readonly db: IKrikbuzzDatabase,
    private readonly bus: PubSubBus,
    private readonly ai: AiService,
    private readonly intervalMs: number,
  ) {}

  async init(): Promise<void> {
    if (this.initialized) return;
    await this.syncCursorFromDatabase();
    this.initialized = true;
  }

  private rand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) % 4294967296;
    return this.seed / 4294967296;
  }

  /** Restore live striker/innings cursor cleanly from persisted balls after restart. */
  private async syncCursorFromDatabase(): Promise<void> {
    const match = await this.db.getMatch(this.matchId);
    if (!match) return;
    const balls = await this.db.getAllBalls(this.matchId);
    if (balls.length === 0) return;

    const state = computeMatchState(match, balls);
    const active = state.innings2 || state.innings1;
    if (!active) return;

    this.innings = active.innings;
    this.legalBallsInInnings = active.legalBalls;
    this.wicketsInInnings = active.wickets;

    const lineup = LINEUPS[active.battingTeam]?.batters || [];
    const seen = new Set(active.batters.map((b) => b.name));
    this.nextBatterIdx = Math.min(lineup.length, seen.size);

    const lastBall = balls[balls.length - 1];
    const sIdx = lineup.indexOf(lastBall.batter);
    const nsIdx = lineup.indexOf(lastBall.nonStriker);
    this.strikerIdx = sIdx >= 0 ? sIdx : 0;
    this.nonStrikerIdx = nsIdx >= 0 ? nsIdx : 1;
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.step();
    }, this.intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  async step(): Promise<BallEvent | null> {
    if (this.busy) return null;
    this.busy = true;

    try {
      await this.init();
      const match = await this.db.getMatch(this.matchId);
      if (!match) return null;

      if (this.resetCooldownTicks > 0) {
        this.resetCooldownTicks -= 1;
        if (this.resetCooldownTicks === 0) {
          await this.resetMatch();
          await this.bus.publish({ kind: 'match_reset', matchId: this.matchId });
        } else {
          const all = await this.db.getAllBalls(this.matchId);
          return all[all.length - 1] || null;
        }
      }

      const existingBalls = await this.db.getAllBalls(this.matchId);
      const stateBefore = computeMatchState(match, existingBalls);

      if (stateBefore.resultText) {
        this.resetCooldownTicks = 2;
        return existingBalls[existingBalls.length - 1] || null;
      }

      if (
        this.innings === 1 &&
        (this.legalBallsInInnings >= match.oversLimit * 6 || this.wicketsInInnings >= 10)
      ) {
        this.innings = 2;
        this.legalBallsInInnings = 0;
        this.wicketsInInnings = 0;
        this.strikerIdx = 0;
        this.nonStrikerIdx = 1;
        this.nextBatterIdx = 2;
      }

      const batting = this.innings === 1 ? match.teamA.code : match.teamB.code;
      const bowling = this.innings === 1 ? match.teamB.code : match.teamA.code;
      const batLineup = LINEUPS[batting].batters;
      const bowlLineup = LINEUPS[bowling].bowlers;
      const fielders = LINEUPS[bowling].fielders;

      const over = Math.floor(this.legalBallsInInnings / 6) + 1;
      const bowler = bowlLineup[(over - 1) % bowlLineup.length];
      const batter = batLineup[this.strikerIdx] || batLineup[0];
      const nonStriker = batLineup[this.nonStrikerIdx] || batLineup[1];

      const r = this.rand();
      let runsOffBat = 0;
      let extraRuns = 0;
      let extraType: ExtraType = null;
      let isLegal = true;
      let isWicket = false;
      let wicketType: string | null = null;
      let dismissedBatter: string | null = null;
      let fielder: string | null = null;

      if (r < 0.065) {
        extraType = 'wide';
        extraRuns = 1;
        isLegal = false;
      } else if (r < 0.09) {
        extraType = 'noball';
        extraRuns = 1;
        isLegal = false;
        runsOffBat = this.rand() < 0.35 ? 1 : 0;
      } else if (r < 0.125) {
        extraType = 'legbye';
        extraRuns = this.rand() < 0.7 ? 1 : 2;
        isLegal = true;
      } else if (r < 0.195) {
        isWicket = true;
        isLegal = true;
        const wr = this.rand();
        if (wr < 0.48) {
          wicketType = 'caught';
          fielder = fielders[Math.floor(this.rand() * fielders.length)];
        } else if (wr < 0.74) {
          wicketType = 'bowled';
        } else if (wr < 0.9) {
          wicketType = 'lbw';
        } else {
          wicketType = 'run out';
          fielder = fielders[Math.floor(this.rand() * fielders.length)];
        }
        dismissedBatter = batter;
      } else if (r < 0.42) {
        runsOffBat = 0;
      } else if (r < 0.71) {
        runsOffBat = 1;
      } else if (r < 0.8) {
        runsOffBat = 2;
      } else if (r < 0.92) {
        runsOffBat = 4;
      } else {
        runsOffBat = 6;
      }

      const totalRuns = runsOffBat + extraRuns;
      const ballInOver = isLegal
        ? (this.legalBallsInInnings % 6) + 1
        : this.legalBallsInInnings % 6;

      if (isLegal) this.legalBallsInInnings += 1;
      if (isWicket) this.wicketsInInnings += 1;

      const ball = await this.db.insertBall({
        type: 'ball',
        matchId: this.matchId,
        innings: this.innings,
        over,
        ballInOver,
        battingTeam: batting,
        bowlingTeam: bowling,
        batter,
        nonStriker,
        bowler,
        runsOffBat,
        extraRuns,
        totalRuns,
        extraType,
        isLegal,
        isWicket,
        wicketType,
        dismissedBatter,
        fielder,
        commentary: null,
        commentaryStatus: 'pending',
        timestamp: new Date().toISOString(),
      });

      // Publish live ball immediately so AI commentary NEVER blocks the feed (M6a).
      await this.bus.publish({ kind: 'ball', matchId: this.matchId, ball });

      // Generate and broadcast grounded AI commentary asynchronously.
      void this.ai
        .generateBallCommentary(ball)
        .then(async (commentary) => {
          await this.db.updateBallCommentary(this.matchId, ball.seq, commentary);
          await this.bus.publish({
            kind: 'commentary',
            matchId: this.matchId,
            seq: ball.seq,
            commentary,
          });
        })
        .catch(() => {
          // Never interrupt the live match loop on commentary errors.
        });

      // Rotate strike cleanly.
      const runningRuns =
        extraType === 'wide' ? 0 : runsOffBat + (extraType === 'legbye' ? extraRuns : 0);
      if (isWicket) {
        if (this.nextBatterIdx < batLineup.length) {
          this.strikerIdx = this.nextBatterIdx;
          this.nextBatterIdx += 1;
        }
      } else if (runningRuns % 2 === 1) {
        const tmp = this.strikerIdx;
        this.strikerIdx = this.nonStrikerIdx;
        this.nonStrikerIdx = tmp;
      }

      // End of over: swap strike and score locked predictions (M4).
      if (isLegal && this.legalBallsInInnings % 6 === 0) {
        const tmp = this.strikerIdx;
        this.strikerIdx = this.nonStrikerIdx;
        this.nonStrikerIdx = tmp;

        const scoredCount = await this.db.scoreOverPredictions(this.matchId, this.innings, over);
        if (scoredCount > 0) {
          const leaderboard = await this.db.getLeaderboard(this.matchId);
          await this.bus.publish({
            kind: 'leaderboard',
            matchId: this.matchId,
            leaderboard,
          });
        }
      }

      // Check innings completion and emit 3-highlight summary asynchronously (G2).
      const updatedBalls = await this.db.getAllBalls(this.matchId);
      const stateAfter = computeMatchState(match, updatedBalls);
      const completedInnings = this.innings;
      const currentInn = completedInnings === 1 ? stateAfter.innings1 : stateAfter.innings2;
      if (currentInn?.isComplete) {
        const existingSummaries = await this.db.getSummaries(this.matchId);
        if (!existingSummaries.some((s) => s.innings === completedInnings)) {
          void this.ai
            .generateInningsSummary(match, updatedBalls, completedInnings)
            .then(async (summary) => {
              if (!summary) return;
              await this.db.saveSummary(this.matchId, summary);
              await this.bus.publish({
                kind: 'innings_summary',
                matchId: this.matchId,
                summary,
              });
            })
            .catch(() => {
              // Never interrupt the live simulator loop on summary errors.
            });
        }
      }

      return ball;
    } finally {
      this.busy = false;
    }
  }

  private async resetMatch(): Promise<void> {
    await this.db.resetDemoMatchState(this.matchId);
    this.innings = 1;
    this.legalBallsInInnings = 0;
    this.wicketsInInnings = 0;
    this.strikerIdx = 0;
    this.nonStrikerIdx = 1;
    this.nextBatterIdx = 2;
  }
}
