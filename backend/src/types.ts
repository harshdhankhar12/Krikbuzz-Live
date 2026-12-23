import { Scorecard } from './services/cricketMath';

export interface BallDto {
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

export type WsServerEvent =
  | ({ type: 'ball'; scorecard: Scorecard } & BallDto)
  | { type: 'commentary'; matchId: string; seq: number; commentary: string }
  | { type: 'chat'; matchId: string; id: string; userId: string; userName: string; text: string; createdAt: string }
  | { type: 'innings_summary'; matchId: string; innings: number; highlights: string[] };
