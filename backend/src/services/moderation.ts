import { classifyAbuseWithAI } from './ai';

const BLOCKED_PATTERNS: RegExp[] = [
  /\b(fuck|shit|bitch|asshole|bastard|dick|cunt|whore|slut|moron|idiot|loser)\b/i,
  /\b(f[*@$!_.-]+c*k|sh[*@$!_.-]+t|b[*@$!_.-]+tch)\b/i,
  /\b(mc|bc|bhenchod|madarchod|chutiya|gandu|harami|kamina)\b/i,
  /\b(kill yourself|kys|die|threat|terrorist|scam)\b/i,
];

/**
 * Deterministic fast abuse/profanity check.
 * Returns true if the message should be blocked (HTTP 422).
 */
export function isAbusiveHeuristic(text: string): boolean {
  const normalized = text.replace(/[@$!*_.-]/g, '').trim();
  return BLOCKED_PATTERNS.some((pattern) => pattern.test(text) || pattern.test(normalized));
}

export async function moderateChatMessage(text: string): Promise<{ blocked: boolean; reason?: string }> {
  if (isAbusiveHeuristic(text)) {
    return { blocked: true, reason: 'Message contains abusive or offensive language' };
  }
  const aiBlocked = await classifyAbuseWithAI(text);
  if (aiBlocked) {
    return { blocked: true, reason: 'Message blocked by AI moderation' };
  }
  return { blocked: false };
}
