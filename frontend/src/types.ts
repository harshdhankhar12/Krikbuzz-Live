export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'fan' | 'admin';
}

export interface Scorecard {
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  extras: number;
}

export interface MatchSummary {
  id: string;
  title: string;
  teamA: string;
  teamB: string;
  status: 'live' | 'innings_break' | 'completed';
  currentInnings: number;
  oversLimit: number;
  scorecard: Scorecard;
  lastSeq: number;
}

export interface BallEvent {
  id: string;
  matchId: string;
  seq: number;
  innings: number;
  over: number;
  ballInOver: number;
  isLegal: boolean;
  runs: number;
  extras: number;
  extraType: 'NONE' | 'WD' | 'NB';
  isWicket: boolean;
  batsman: string;
  bowler: string;
  commentary: string | null;
  createdAt: string;
}

export interface ChatItem {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}

export interface LeaderboardEntry {
  userId: string;
  name: string;
  points: number;
  predictionsCount: number;
}

export type WsServerEvent =
  | ({ type: 'ball'; scorecard: Scorecard } & BallEvent)
  | { type: 'commentary'; matchId: string; seq: number; commentary: string }
  | ({ type: 'chat' } & ChatItem)
  | { type: 'innings_summary'; matchId: string; innings: number; highlights: string[] };
