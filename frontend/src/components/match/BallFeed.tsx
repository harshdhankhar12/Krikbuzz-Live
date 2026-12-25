'use client';

import { Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { BallEvent } from '@/types';
import { BallPill } from './BallPill';

interface BallFeedProps {
  balls: BallEvent[];
  highlights: string[];
  loading: boolean;
}

export function BallFeed({ balls, highlights, loading }: BallFeedProps) {
  const ordered = [...balls].reverse();

  return (
    <div className="space-y-3">
      {highlights.length > 0 && (
        <Card className="border-primary/40 bg-primary/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5 text-primary">
              <Sparkles className="h-4 w-4" />
              <span>Innings Summary Highlights</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs text-foreground/90">
            {highlights.map((h, i) => (
              <p key={i}>• {h}</p>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>Ball-by-Ball Commentary</span>
            <span className="font-mono text-xs font-normal text-muted-foreground">
              {balls.length} deliveries
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5 md:max-h-[540px] md:overflow-y-auto">
          {loading ? (
            <div className="space-y-2">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : ordered.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Waiting for the next delivery from the stadium feed...
            </p>
          ) : (
            ordered.map((ball, idx) => (
              <div
                key={ball.seq}
                className="flex items-start gap-3 rounded-lg border border-border bg-muted/35 p-3 transition-colors"
              >
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <BallPill ball={ball} animate={idx === 0} />
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    {ball.over}.{ball.ballInOver}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-foreground">
                      {ball.bowler} to {ball.batsman}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      #{ball.seq}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {ball.commentary ?? 'Generating AI commentary...'}
                  </p>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
