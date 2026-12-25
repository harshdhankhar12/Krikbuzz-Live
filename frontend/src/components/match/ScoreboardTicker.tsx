'use client';

import { Radio, RefreshCw, WifiOff, Zap } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConnectionState } from '@/hooks/useMatchSocket';
import { AuthUser, BallEvent, MatchSummary, Scorecard } from '@/types';
import { BallPill } from './BallPill';
import { ThemeToggle } from './ThemeToggle';

interface ScoreboardTickerProps {
  match: MatchSummary | null;
  scorecard: Scorecard;
  recentBalls: BallEvent[];
  connection: ConnectionState;
  user: AuthUser | null;
  onSimulateBall?: () => void;
  simulating?: boolean;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export function ScoreboardTicker({
  match,
  scorecard,
  recentBalls,
  connection,
  user,
  onSimulateBall,
  simulating,
  onOpenAuth,
  onLogout,
}: ScoreboardTickerProps) {
  const battingTeam = match ? (match.currentInnings === 1 ? match.teamA : match.teamB) : 'IND';

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-md">
      <div className="mx-auto max-w-4xl px-3 py-2.5 sm:px-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-extrabold tracking-wider uppercase text-primary">
              Krikbuzz Live
            </span>
            <span className="text-border">•</span>
            <span className="truncate text-xs text-muted-foreground">
              {match?.title ?? 'India vs Australia · T20 Live'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {connection === 'live' && (
              <Badge variant="default" className="gap-1">
                <Radio className="h-3 w-3 animate-pulse" />
                <span>LIVE</span>
              </Badge>
            )}
            {connection === 'reconnecting' && (
              <Badge variant="extra" className="gap-1">
                <RefreshCw className="h-3 w-3 animate-spin" />
                <span>SYNC</span>
              </Badge>
            )}
            {connection === 'offline' && (
              <Badge variant="wicket" className="gap-1">
                <WifiOff className="h-3 w-3" />
                <span>OFFLINE</span>
              </Badge>
            )}
            {connection === 'connecting' && (
              <Badge variant="secondary">CONNECTING</Badge>
            )}

            <ThemeToggle />

            {user ? (
              <Button variant="ghost" size="sm" onClick={onLogout} className="h-7 px-2 text-xs">
                {user.name.split(' ')[0]} · Sign out
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={onOpenAuth} className="h-7 px-2.5 text-xs">
                Sign in
              </Button>
            )}
          </div>
        </div>

        <div className="mt-2 flex items-baseline justify-between gap-3" aria-live="polite">
          <div className="flex items-baseline gap-2.5">
            <span className="text-sm font-bold text-muted-foreground">{battingTeam}</span>
            <span className="font-mono text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {scorecard.runs}/{scorecard.wickets}
            </span>
            <span className="font-mono text-sm font-medium tabular-nums text-muted-foreground">
              ({scorecard.overs} ov)
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-muted-foreground">
            <span>CRR {scorecard.runRate.toFixed(2)}</span>
            <span className="hidden sm:inline">EXT {scorecard.extras}</span>
            {user?.role === 'admin' && onSimulateBall && (
              <Button
                variant="accent"
                size="sm"
                onClick={onSimulateBall}
                disabled={simulating}
                className="h-7 px-2 text-xs"
              >
                <Zap className="h-3 w-3" />
                <span>+Ball</span>
              </Button>
            )}
          </div>
        </div>

        {recentBalls.length > 0 && (
          <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground mr-1 shrink-0">
              Recent
            </span>
            {recentBalls.slice(-10).map((b, idx, arr) => (
              <BallPill key={b.seq} ball={b} animate={idx === arr.length - 1} />
            ))}
          </div>
        )}
      </div>
    </header>
  );
}
