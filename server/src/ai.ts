import type { ServerConfig } from './config.js';
import type { AskResponse, BallEvent, InningsSummary, MatchSummary } from './types.js';
import { computeMatchState } from './cricketMath.js';

const MODERATION_PATTERN =
  /\b(idiot|stupid|moron|dumb|trash|loser|shut\s+up|kill|die|hate\s+you|abuse|scammer|cheat)\b/i;

function extractNumbers(text: string): string[] {
  const matches = text.match(/\b\d+(?:\.\d+)?\b/g);
  return matches ? matches : [];
}

function collectAllowedNumbers(value: unknown, out: Set<string>): void {
  if (typeof value === 'number' && Number.isFinite(value)) {
    out.add(String(value));
    out.add(value.toFixed(1));
    out.add(value.toFixed(2));
    if (Number.isInteger(value)) out.add(String(value));
    return;
  }
  if (typeof value === 'string') {
    for (const num of extractNumbers(value)) out.add(num);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectAllowedNumbers(item, out);
    return;
  }
  if (value && typeof value === 'object') {
    for (const v of Object.values(value)) collectAllowedNumbers(v, out);
  }
}

export function isGroundedText(text: string, sourceFacts: unknown): boolean {
  const allowed = new Set<string>();
  collectAllowedNumbers(sourceFacts, allowed);
  // Common cricket constants like ball counts in an over or match innings.
  allowed.add('0');
  allowed.add('1');
  allowed.add('2');
  allowed.add('3');
  allowed.add('4');
  allowed.add('6');

  for (const token of extractNumbers(text)) {
    if (!allowed.has(token)) {
      return false;
    }
  }
  return true;
}

export function buildFactualCommentary(ball: BallEvent): string {
  const overLabel = `${ball.over - 1}.${ball.ballInOver}`;
  if (ball.isWicket) {
    const dismissed = ball.dismissedBatter || ball.batter;
    const type = (ball.wicketType || 'out').toLowerCase();
    if (type === 'caught' && ball.fielder) {
      return `${overLabel}: Wicket. ${dismissed} caught by ${ball.fielder} off ${ball.bowler}.`;
    }
    if (type === 'run out') {
      return `${overLabel}: Wicket. ${dismissed} run out${ball.fielder ? ` by ${ball.fielder}` : ''}.`;
    }
    if (type === 'lbw') {
      return `${overLabel}: Wicket. ${dismissed} given lbw off ${ball.bowler}.`;
    }
    return `${overLabel}: Wicket. ${dismissed} bowled by ${ball.bowler}.`;
  }
  if (ball.extraType === 'wide') {
    return `${overLabel}: Wide ball from ${ball.bowler}, ${ball.extraRuns} extra run${ball.extraRuns === 1 ? '' : 's'} added.`;
  }
  if (ball.extraType === 'noball') {
    return ball.runsOffBat > 0
      ? `${overLabel}: No-ball from ${ball.bowler}. ${ball.batter} scores ${ball.runsOffBat} off the bat (${ball.totalRuns} total).`
      : `${overLabel}: No-ball from ${ball.bowler}, 1 extra run added.`;
  }
  if (ball.extraType === 'legbye') {
    return `${overLabel}: ${ball.extraRuns} leg-bye${ball.extraRuns === 1 ? '' : 's'} off ${ball.bowler}.`;
  }
  if (ball.extraType === 'bye') {
    return `${overLabel}: ${ball.extraRuns} bye${ball.extraRuns === 1 ? '' : 's'} off ${ball.bowler}.`;
  }
  if (ball.runsOffBat === 6) {
    return `${overLabel}: Six. ${ball.batter} clears the boundary off ${ball.bowler}.`;
  }
  if (ball.runsOffBat === 4) {
    return `${overLabel}: Four. ${ball.batter} finds the rope off ${ball.bowler}.`;
  }
  if (ball.runsOffBat === 0) {
    return `${overLabel}: Dot ball. ${ball.bowler} keeps ${ball.batter} quiet.`;
  }
  return `${overLabel}: ${ball.runsOffBat} run${ball.runsOffBat === 1 ? '' : 's'} taken by ${ball.batter} off ${ball.bowler}.`;
}

export class AiService {
  private config: ServerConfig;

  constructor(config: ServerConfig) {
    this.config = config;
  }

  private hasLlmProvider(): boolean {
    return Boolean(
      this.config.geminiApiKey || this.config.groqApiKey || this.config.openRouterApiKey,
    );
  }

  private async callLlm(systemPrompt: string, userPrompt: string, timeoutMs = 4000): Promise<string | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      if (this.config.geminiApiKey) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          this.config.geminiModel,
        )}:generateContent?key=${encodeURIComponent(this.config.geminiApiKey)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: { temperature: 0.1, maxOutputTokens: 160 },
          }),
        });
        if (!res.ok) return null;
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        return json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
      }

      if (this.config.groqApiKey || this.config.openRouterApiKey) {
        const isGroq = Boolean(this.config.groqApiKey);
        const endpoint = isGroq
          ? 'https://api.groq.com/openai/v1/chat/completions'
          : 'https://openrouter.ai/api/v1/chat/completions';
        const apiKey = isGroq ? this.config.groqApiKey : this.config.openRouterApiKey;
        const model = isGroq ? this.config.groqModel : this.config.openRouterModel;

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            model,
            temperature: 0.1,
            max_tokens: 160,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
          }),
        });
        if (!res.ok) return null;
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        return json.choices?.[0]?.message?.content?.trim() || null;
      }

      return null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * M6(a): One line of commentary generated strictly from ball data facts.
   * Always returns fast and falls back safely if the LLM times out or invents numbers.
   */
  async generateBallCommentary(ball: BallEvent): Promise<string> {
    const fallback = buildFactualCommentary(ball);
    if (!this.hasLlmProvider()) return fallback;

    const facts = {
      over: `${ball.over - 1}.${ball.ballInOver}`,
      batter: ball.batter,
      bowler: ball.bowler,
      runsOffBat: ball.runsOffBat,
      extraRuns: ball.extraRuns,
      totalRuns: ball.totalRuns,
      extraType: ball.extraType,
      isWicket: ball.isWicket,
      wicketType: ball.wicketType,
      dismissedBatter: ball.dismissedBatter,
      fielder: ball.fielder,
    };

    const output = await this.callLlm(
      'Write exactly one crisp plain-text cricket commentary line using ONLY the JSON ball facts provided. Never invent shot types, speeds, locations, or numbers not present in the JSON. No emojis. No em dashes.',
      JSON.stringify(facts),
      3000,
    );

    if (!output) return fallback;
    const oneLine = output.replace(/\s+/g, ' ').replace(/\u2014/g, '-').trim();
    if (!oneLine || oneLine.length > 220 || !isGroundedText(oneLine, facts)) {
      return fallback;
    }
    return oneLine;
  }

  /**
   * M5: Check fan chat message for abusive/harassing content.
   * Deterministic check runs first, followed by LLM moderation when configured.
   */
  async moderateChat(text: string): Promise<{ allowed: boolean; reason?: string }> {
    if (MODERATION_PATTERN.test(text)) {
      return {
        allowed: false,
        reason: 'Message blocked by moderation policy. Keep discussion respectful and focused on the match.',
      };
    }

    if (!this.hasLlmProvider()) {
      return { allowed: true };
    }

    const decision = await this.callLlm(
      'You are a strict sports chat moderator. Reply ONLY with "ALLOW" or "BLOCK: <short reason>". Block insults, harassment, hate speech, threats, or spam. Normal cricket banter is allowed.',
      text,
      2500,
    );

    if (!decision) {
      // Deterministic filter already passed; fail open only for transient LLM outages.
      return { allowed: true };
    }
    if (/^BLOCK/i.test(decision)) {
      const reason =
        decision.replace(/^BLOCK:?\s*/i, '').trim() ||
        'Message blocked by moderation policy.';
      return { allowed: false, reason };
    }
    return { allowed: true };
  }

  /**
   * M6(b): Grounded Q&A answered strictly from stored ball-by-ball records.
   * Refuses questions outside the recorded data and validates numeric grounding.
   */
  async answerMatchQuestion(
    match: MatchSummary,
    balls: BallEvent[],
    question: string,
  ): Promise<AskResponse> {
    if (balls.length === 0) {
      return {
        answer: 'No deliveries have been recorded yet, so I cannot answer match statistics yet.',
        grounded: true,
        refused: true,
        dataPointsUsed: 0,
      };
    }

    const state = computeMatchState(match, balls);
    const active = state.activeInnings;
    const allBatters = [
      ...(state.innings1?.batters || []),
      ...(state.innings2?.batters || []),
    ];
    const allBowlers = [
      ...(state.innings1?.bowlers || []),
      ...(state.innings2?.bowlers || []),
    ];
    const lastBall = balls[balls.length - 1];
    const totalFours = balls.filter((b) => b.runsOffBat === 4).length;
    const totalSixes = balls.filter((b) => b.runsOffBat === 6).length;
    const totalWickets = balls.filter((b) => b.isWicket).length;

    const snapshot = {
      match: { title: match.title, venue: match.venue, oversLimit: match.oversLimit },
      totalBallsRecorded: balls.length,
      innings1: state.innings1
        ? {
            battingTeam: state.innings1.battingTeam,
            runs: state.innings1.runs,
            wickets: state.innings1.wickets,
            overs: state.innings1.overs,
            runRate: state.innings1.runRate,
            extras: state.innings1.extras,
          }
        : null,
      innings2: state.innings2
        ? {
            battingTeam: state.innings2.battingTeam,
            runs: state.innings2.runs,
            wickets: state.innings2.wickets,
            overs: state.innings2.overs,
            runRate: state.innings2.runRate,
            extras: state.innings2.extras,
          }
        : null,
      target: state.target,
      runsRequired: state.runsRequired,
      ballsRemaining: state.ballsRemaining,
      resultText: state.resultText,
      totals: { fours: totalFours, sixes: totalSixes, wickets: totalWickets },
      batters: allBatters,
      bowlers: allBowlers,
      lastBall: {
        over: `${lastBall.over - 1}.${lastBall.ballInOver}`,
        batter: lastBall.batter,
        bowler: lastBall.bowler,
        totalRuns: lastBall.totalRuns,
        isWicket: lastBall.isWicket,
        commentary: lastBall.commentary,
      },
    };

    if (this.hasLlmProvider()) {
      const llmReply = await this.callLlm(
        'You answer cricket match questions strictly from the provided JSON snapshot. Never invent stats, career records, predictions, weather, or outside facts. If the question cannot be answered strictly from the JSON snapshot, reply starting with "REFUSE: ". Keep the answer concise, plain text, with no emojis and no em dashes.',
        `DATA:\n${JSON.stringify(snapshot)}\n\nQUESTION: ${question}`,
        4500,
      );

      if (llmReply) {
        const cleaned = llmReply.replace(/\s+/g, ' ').replace(/\u2014/g, '-').trim();
        if (/^REFUSE:/i.test(cleaned)) {
          return {
            answer: cleaned.replace(/^REFUSE:\s*/i, '').trim() || 'That question cannot be answered from the stored match data.',
            grounded: true,
            refused: true,
            dataPointsUsed: balls.length,
          };
        }
        if (cleaned && isGroundedText(cleaned, snapshot)) {
          return {
            answer: cleaned,
            grounded: true,
            refused: false,
            dataPointsUsed: balls.length,
          };
        }
      }
    }

    // Deterministic strictly grounded fallback engine.
    const q = question.trim().toLowerCase();

    if (/top\s*scorer|most\s*runs|highest\s*score/.test(q)) {
      const top = [...allBatters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
      if (!top) {
        return {
          answer: 'No batting figures are available yet.',
          grounded: true,
          refused: true,
          dataPointsUsed: 0,
        };
      }
      return {
        answer: `${top.name} is the top scorer so far with ${top.runs} runs off ${top.balls} balls (${top.fours} fours, ${top.sixes} sixes, SR ${top.strikeRate.toFixed(1)}).`,
        grounded: true,
        refused: false,
        dataPointsUsed: balls.length,
      };
    }

    if (/top\s*wicket|most\s*wickets|best\s*bowler|leading\s*bowler/.test(q)) {
      const top = [...allBowlers].sort(
        (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded,
      )[0];
      if (!top) {
        return {
          answer: 'No bowling figures are available yet.',
          grounded: true,
          refused: true,
          dataPointsUsed: 0,
        };
      }
      return {
        answer: `${top.name} leads the bowling figures with ${top.wickets} wicket${top.wickets === 1 ? '' : 's'} for ${top.runsConceded} runs in ${top.overs} overs (economy ${top.economy.toFixed(2)}).`,
        grounded: true,
        refused: false,
        dataPointsUsed: balls.length,
      };
    }

    if (/run\s*rate|current\s*score|score|overs|target|need/.test(q) && active) {
      const chase =
        state.runsRequired !== null && state.ballsRemaining !== null
          ? ` ${active.battingTeam} need ${state.runsRequired} more run${state.runsRequired === 1 ? '' : 's'} from ${state.ballsRemaining} ball${state.ballsRemaining === 1 ? '' : 's'}.`
          : '';
      return {
        answer: `${active.battingTeam} are ${active.runs}/${active.wickets} after ${active.overs} overs at a run rate of ${active.runRate.toFixed(2)}.${chase}`,
        grounded: true,
        refused: false,
        dataPointsUsed: balls.length,
      };
    }

    if (/six|sixes/.test(q)) {
      return {
        answer: `${totalSixes} six${totalSixes === 1 ? ' has' : 'es have'} been hit so far in the recorded deliveries.`,
        grounded: true,
        refused: false,
        dataPointsUsed: balls.length,
      };
    }

    if (/four|fours|boundar/.test(q)) {
      return {
        answer: `The recorded deliveries show ${totalFours} four${totalFours === 1 ? '' : 's'} and ${totalSixes} six${totalSixes === 1 ? '' : 'es'}.`,
        grounded: true,
        refused: false,
        dataPointsUsed: balls.length,
      };
    }

    if (/extra|wide|no.?ball/.test(q) && active) {
      const matchExtras =
        (state.innings1?.extras.total || 0) + (state.innings2?.extras.total || 0);
      return {
        answer: `Total extras recorded across the match: ${matchExtras} (${active.battingTeam} current innings: ${active.extras.total}, with ${active.extras.wides} wides and ${active.extras.noballs} no-balls).`,
        grounded: true,
        refused: false,
        dataPointsUsed: balls.length,
      };
    }

    if (/last\s*ball|recent/.test(q)) {
      return {
        answer: lastBall.commentary || buildFactualCommentary(lastBall),
        grounded: true,
        refused: false,
        dataPointsUsed: 1,
      };
    }

    if (/wicket/.test(q)) {
      const lastWicket = [...balls].reverse().find((b) => b.isWicket);
      return {
        answer: lastWicket
          ? `${totalWickets} wicket${totalWickets === 1 ? ' has' : 's have'} fallen. Most recent: ${lastWicket.dismissedBatter || lastWicket.batter} (${lastWicket.wicketType || 'out'}) off ${lastWicket.bowler}.`
          : 'No wickets have fallen in the recorded deliveries so far.',
        grounded: true,
        refused: false,
        dataPointsUsed: balls.length,
      };
    }

    return {
      answer:
        'I can only answer from the stored ball-by-ball match records. I do not have data for that question (try asking about the score, run rate, top scorer, top bowler, wickets, boundaries, extras, or last ball).',
      grounded: true,
      refused: true,
      dataPointsUsed: balls.length,
    };
  }

  /**
   * G2: Generate an innings summary with exactly 3 factual highlights.
   */
  async generateInningsSummary(
    match: MatchSummary,
    balls: BallEvent[],
    innings: 1 | 2,
  ): Promise<InningsSummary | null> {
    const state = computeMatchState(match, balls);
    const inn = innings === 1 ? state.innings1 : state.innings2;
    if (!inn) return null;

    const topBatter = [...inn.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
    const topBowler = [...inn.bowlers].sort(
      (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded,
    )[0];
    const fours = inn.batters.reduce((sum, b) => sum + b.fours, 0);
    const sixes = inn.batters.reduce((sum, b) => sum + b.sixes, 0);

    const highlights: string[] = [
      `${inn.battingTeam} posted ${inn.runs}/${inn.wickets} in ${inn.overs} overs at ${inn.runRate.toFixed(2)} runs per over.`,
    ];
    if (topBatter) {
      highlights.push(
        `Top batter: ${topBatter.name} with ${topBatter.runs} off ${topBatter.balls} balls (${fours} fours and ${sixes} sixes by the team).`,
      );
    }
    if (topBowler) {
      highlights.push(
        `Leading bowler: ${topBowler.name} finished with ${topBowler.wickets}/${topBowler.runsConceded} in ${topBowler.overs} overs.`,
      );
    }

    const fallbackHighlights = highlights.slice(0, 3);

    if (this.hasLlmProvider()) {
      const facts = {
        innings,
        battingTeam: inn.battingTeam,
        score: `${inn.runs}/${inn.wickets}`,
        overs: inn.overs,
        runRate: inn.runRate,
        fours,
        sixes,
        topBatter: topBatter
          ? { name: topBatter.name, runs: topBatter.runs, balls: topBatter.balls }
          : null,
        topBowler: topBowler
          ? {
              name: topBowler.name,
              wickets: topBowler.wickets,
              runsConceded: topBowler.runsConceded,
              overs: topBowler.overs,
            }
          : null,
      };
      const llmReply = await this.callLlm(
        'Write exactly 3 short factual cricket innings highlights separated by newlines using ONLY the JSON facts provided. No bullet symbols, no emojis, no em dashes, and never invent numbers.',
        JSON.stringify(facts),
        4000,
      );
      if (llmReply) {
        const lines = llmReply
          .split(/\r?\n/)
          .map((l) => l.replace(/^[-*\d.)\s]+/, '').replace(/\u2014/g, '-').trim())
          .filter(Boolean);
        if (lines.length === 3 && lines.every((line) => isGroundedText(line, facts))) {
          return {
            innings,
            battingTeam: inn.battingTeam,
            score: `${inn.runs}/${inn.wickets} (${inn.overs})`,
            highlights: lines,
            generatedAt: new Date().toISOString(),
          };
        }
      }
    }

    return {
      innings,
      battingTeam: inn.battingTeam,
      score: `${inn.runs}/${inn.wickets} (${inn.overs})`,
      highlights: fallbackHighlights,
      generatedAt: new Date().toISOString(),
    };
  }
}
