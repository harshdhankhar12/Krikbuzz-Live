import OpenAI from 'openai';
import { env } from '../config/env';
import { BallDto } from '../types';
import { getConnectedClientCount } from '../ws/hub';
import { calculateRunRate, computeScorecard, formatOvers, Scorecard } from './cricketMath';

let openaiClient: OpenAI | null = null;

function getAiClient(): OpenAI | null {
  if (!env.NANOGPT_API_KEY) return null;
  if (!openaiClient) {
    openaiClient = new OpenAI({
      apiKey: env.NANOGPT_API_KEY,
      baseURL: env.NANOGPT_BASE_URL,
      timeout: 4500,
    });
  }
  return openaiClient;
}

export interface BatsmanStat {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
}

export interface BowlerStat {
  name: string;
  wickets: number;
  runsConceded: number;
  legalBalls: number;
  overs: string;
  economy: number;
}

export interface MatchFactSheet {
  matchId: string;
  title: string;
  teamA: string;
  teamB: string;
  status: string;
  currentInnings: number;
  totalBallsStored: number;
  scorecard: Scorecard;
  topScorers: BatsmanStat[];
  topBowlers: BowlerStat[];
  last6Balls: Array<{
    seq: number;
    overBall: string;
    runs: number;
    extras: number;
    extraType: string;
    isWicket: boolean;
    batsman: string;
    bowler: string;
  }>;
}

/**
 * Computes deterministic match statistics from stored deliveries.
 * Used as the sole grounding context for "Ask the Match" and innings summaries.
 */
export function buildMatchFactSheet(
  match: { id: string; title: string; teamA: string; teamB: string; status: string; currentInnings: number },
  balls: BallDto[],
  targetInnings?: number
): MatchFactSheet {
  const activeInnings = targetInnings ?? match.currentInnings;
  const inningsBalls = balls.filter((b) => b.innings === activeInnings);
  const scorecard = computeScorecard(inningsBalls);

  const battersMap = new Map<string, { runs: number; balls: number; fours: number; sixes: number }>();
  const bowlersMap = new Map<string, { wickets: number; runsConceded: number; legalBalls: number }>();

  for (const b of inningsBalls) {
    const bat = battersMap.get(b.batsman) ?? { runs: 0, balls: 0, fours: 0, sixes: 0 };
    bat.runs += b.runs;
    if (b.extraType !== 'WD') bat.balls += 1;
    if (b.runs === 4) bat.fours += 1;
    if (b.runs === 6) bat.sixes += 1;
    battersMap.set(b.batsman, bat);

    const bowl = bowlersMap.get(b.bowler) ?? { wickets: 0, runsConceded: 0, legalBalls: 0 };
    bowl.runsConceded += b.runs + b.extras;
    if (b.isLegal) bowl.legalBalls += 1;
    if (b.isWicket) bowl.wickets += 1;
    bowlersMap.set(b.bowler, bowl);
  }

  const topScorers: BatsmanStat[] = Array.from(battersMap.entries())
    .map(([name, s]) => ({
      name,
      runs: s.runs,
      balls: s.balls,
      fours: s.fours,
      sixes: s.sixes,
      strikeRate: s.balls > 0 ? Number(((s.runs / s.balls) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls);

  const topBowlers: BowlerStat[] = Array.from(bowlersMap.entries())
    .map(([name, s]) => ({
      name,
      wickets: s.wickets,
      runsConceded: s.runsConceded,
      legalBalls: s.legalBalls,
      overs: formatOvers(s.legalBalls),
      economy: calculateRunRate(s.runsConceded, s.legalBalls),
    }))
    .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded);

  const last6Balls = inningsBalls.slice(-6).map((b) => ({
    seq: b.seq,
    overBall: `${b.over}.${b.ballInOver}`,
    runs: b.runs,
    extras: b.extras,
    extraType: b.extraType,
    isWicket: b.isWicket,
    batsman: b.batsman,
    bowler: b.bowler,
  }));

  return {
    matchId: match.id,
    title: match.title,
    teamA: match.teamA,
    teamB: match.teamB,
    status: match.status,
    currentInnings: activeInnings,
    totalBallsStored: inningsBalls.length,
    scorecard,
    topScorers,
    topBowlers,
    last6Balls,
  };
}

export function fallbackCommentary(ball: BallDto): string {
  const overLabel = `${ball.over}.${ball.ballInOver}`;
  if (ball.isWicket) return `${overLabel} WICKET! ${ball.bowler} strikes, ${ball.batsman} has to walk back.`;
  if (ball.extraType === 'WD') return `${overLabel} Wide ball from ${ball.bowler}, +${ball.extras} extra.`;
  if (ball.extraType === 'NB') return `${overLabel} No ball! ${ball.bowler} oversteps, ${ball.runs + ball.extras} added.`;
  if (ball.runs === 6) return `${overLabel} SIX! ${ball.batsman} launches ${ball.bowler} into the stands!`;
  if (ball.runs === 4) return `${overLabel} FOUR! Crisp boundary by ${ball.batsman} off ${ball.bowler}.`;
  if (ball.runs === 0) {
    const dotLines = [
      `${overLabel} Dot ball, tight line from ${ball.bowler} to ${ball.batsman}.`,
      `${overLabel} Good length by ${ball.bowler}, ${ball.batsman} defends solidly.`,
      `${overLabel} No run—${ball.bowler} keeps ${ball.batsman} quiet.`,
    ];
    return dotLines[ball.seq % dotLines.length];
  }
  if (ball.runs === 1) {
    const singleLines = [
      `${overLabel} ${ball.batsman} nudges ${ball.bowler} into the gap for a quick single.`,
      `${overLabel} Rotates strike—${ball.batsman} takes 1 off ${ball.bowler}.`,
    ];
    return singleLines[ball.seq % singleLines.length];
  }
  return `${overLabel} ${ball.batsman} works ${ball.bowler} for ${ball.runs} runs.`;
}

/**
 * Generates one concise line of commentary strictly from the ball payload.
 * Saves LLM credits by skipping API calls when 0 WS clients are watching
 * and using varied broadcast templates on routine dots/singles.
 */
export async function generateBallCommentary(ball: BallDto): Promise<string> {
  const client = getAiClient();
  const isKeyBall = ball.runs >= 4 || ball.isWicket || ball.extraType !== 'NONE' || ball.ballInOver === 6;
  if (!client || getConnectedClientCount() === 0 || !isKeyBall) {
    return fallbackCommentary(ball);
  }

  try {
    const response = await client.chat.completions.create({
      model: env.AI_MODEL,
      temperature: 0.4,
      max_tokens: 45,
      messages: [
        {
          role: 'system',
          content:
            'You are a live cricket TV commentator. Write exactly ONE punchy sentence (max 18 words) describing only this delivery. Do not invent match totals or external facts.',
        },
        {
          role: 'user',
          content: JSON.stringify({
            overBall: `${ball.over}.${ball.ballInOver}`,
            batsman: ball.batsman,
            bowler: ball.bowler,
            runs: ball.runs,
            extras: ball.extras,
            extraType: ball.extraType,
            isWicket: ball.isWicket,
          }),
        },
      ],
    });

    const text = response.choices[0]?.message?.content?.trim();
    return text || fallbackCommentary(ball);
  } catch {
    return fallbackCommentary(ball);
  }
}

export function answerFromFactSheetFallback(factSheet: MatchFactSheet, question: string): string {
  if (factSheet.totalBallsStored === 0) {
    return 'I cannot answer that from the current match data yet—no deliveries have been bowled.';
  }

  const q = question.toLowerCase();
  if (q.includes('top scorer') || q.includes('most runs') || q.includes('highest scorer')) {
    const top = factSheet.topScorers[0];
    if (!top) return 'I cannot answer that from the current match data.';
    return `${top.name} is the top scorer with ${top.runs} runs off ${top.balls} balls (SR ${top.strikeRate}).`;
  }
  if (q.includes('top bowler') || q.includes('most wickets') || q.includes('best bowler')) {
    const top = factSheet.topBowlers[0];
    if (!top) return 'I cannot answer that from the current match data.';
    return `${top.name} leads the bowling with ${top.wickets} wicket(s) for ${top.runsConceded} runs in ${top.overs} overs.`;
  }
  if (q.includes('score') || q.includes('runs') || q.includes('wickets') || q.includes('overs') || q.includes('run rate')) {
    const s = factSheet.scorecard;
    return `Current score (Innings ${factSheet.currentInnings}): ${s.runs}/${s.wickets} in ${s.overs} overs (CRR ${s.runRate}, Extras ${s.extras}).`;
  }

  return 'I cannot answer that from the current match data.';
}

/**
 * Answers fan questions strictly grounded in the stored MatchFactSheet JSON.
 */
export async function askMatchQuestion(factSheet: MatchFactSheet, question: string): Promise<string> {
  if (factSheet.totalBallsStored === 0) {
    return 'I cannot answer that from the current match data yet—no deliveries have been bowled.';
  }

  const client = getAiClient();
  if (!client) {
    return answerFromFactSheetFallback(factSheet, question);
  }

  try {
    const response = await client.chat.completions.create({
      model: env.AI_MODEL,
      temperature: 0,
      max_tokens: 120,
      messages: [
        {
          role: 'system',
          content:
            'You are Krikbuzz Live Match Analyst. Answer the user question ONLY using the provided MATCH_FACT_SHEET JSON. Never invent, guess, or extrapolate any number, player, or outcome not explicitly in the JSON. If the JSON does not contain enough information to answer (such as future match winners, weather, or unrelated topics), reply exactly: "I cannot answer that from the current match data."',
        },
        {
          role: 'user',
          content: `MATCH_FACT_SHEET:\n${JSON.stringify(factSheet)}\n\nQUESTION: ${question}`,
        },
      ],
    });

    return response.choices[0]?.message?.content?.trim() || answerFromFactSheetFallback(factSheet, question);
  } catch {
    return answerFromFactSheetFallback(factSheet, question);
  }
}

export async function generateInningsSummary(factSheet: MatchFactSheet): Promise<string[]> {
  const s = factSheet.scorecard;
  const topBat = factSheet.topScorers[0];
  const topBowl = factSheet.topBowlers[0];

  const fallback = [
    `Innings ${factSheet.currentInnings} closed at ${s.runs}/${s.wickets} in ${s.overs} overs (RR ${s.runRate}).`,
    topBat ? `Top batter: ${topBat.name} with ${topBat.runs} (${topBat.balls}b, SR ${topBat.strikeRate}).` : 'No batting milestones recorded.',
    topBowl ? `Top bowler: ${topBowl.name} with ${topBowl.wickets}/${topBowl.runsConceded} in ${topBowl.overs} overs.` : 'No bowling milestones recorded.',
  ];

  const client = getAiClient();
  if (!client) return fallback;

  try {
    const response = await client.chat.completions.create({
      model: env.AI_MODEL,
      temperature: 0.2,
      max_tokens: 150,
      messages: [
        {
          role: 'system',
          content:
            'Return a JSON array of exactly 3 short highlight strings summarizing this completed innings strictly from the provided MATCH_FACT_SHEET JSON.',
        },
        {
          role: 'user',
          content: JSON.stringify(factSheet),
        },
      ],
    });

    const raw = response.choices[0]?.message?.content?.trim() ?? '';
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length === 3 && parsed.every((x) => typeof x === 'string')) {
      return parsed;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export async function classifyAbuseWithAI(text: string): Promise<boolean> {
  const client = getAiClient();
  if (!client) return false;

  try {
    const response = await client.chat.completions.create({
      model: env.AI_MODEL,
      temperature: 0,
      max_tokens: 10,
      messages: [
        {
          role: 'system',
          content:
            'Reply ONLY "BLOCK" if the fan chat message contains hate speech, slurs, harassment, or explicit abuse; otherwise reply ONLY "ALLOW". Sports rivalry and banter are ALLOWED.',
        },
        { role: 'user', content: text },
      ],
    });
    const decision = response.choices[0]?.message?.content?.trim().toUpperCase();
    return decision === 'BLOCK';
  } catch {
    return false;
  }
}
