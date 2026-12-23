import { AuthUser, BallEvent, ChatItem, LeaderboardEntry, MatchSummary, PredictionBucket } from '@/types';

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
export const WS_BASE = process.env.NEXT_PUBLIC_WS_URL || API_BASE.replace(/^http/, 'ws');

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}, token?: string | null): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  signup: (payload: { name: string; email: string; password: string }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMatches: () => request<{ matches: MatchSummary[] }>('/api/matches'),

  getBallsSince: (matchId: string, since: number) =>
    request<{ balls: BallEvent[] }>(`/api/matches/${matchId}/balls?since=${since}`),

  getChatHistory: (matchId: string) =>
    request<{ messages: ChatItem[] }>(`/api/matches/${matchId}/chat`),

  sendChat: (matchId: string, text: string, token: string) =>
    request<{ message: ChatItem }>(`/api/matches/${matchId}/chat`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }, token),

  submitPrediction: (
    matchId: string,
    payload: { innings: number; over: number; bucket: PredictionBucket },
    token: string
  ) =>
    request<{ prediction: { id: string; over: number; bucket: PredictionBucket } }>(
      `/api/matches/${matchId}/predictions`,
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  getLeaderboard: (matchId: string) =>
    request<{ leaderboard: LeaderboardEntry[] }>(`/api/matches/${matchId}/leaderboard`),

  askMatch: (matchId: string, question: string) =>
    request<{ answer: string }>(`/api/matches/${matchId}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),

  simulateNextBall: (matchId: string, token: string) =>
    request<{ ball: BallEvent }>(`/api/matches/${matchId}/simulate`, { method: 'POST' }, token),
};
