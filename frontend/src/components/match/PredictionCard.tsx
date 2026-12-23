'use client';

import { useEffect, useState } from 'react';
import { Lock, Trophy } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { api, ApiError } from '@/lib/api';
import { AuthUser, LeaderboardEntry, MatchSummary, PredictionBucket, Scorecard } from '@/types';

interface PredictionCardProps {
  matchId: string;
  match: MatchSummary | null;
  scorecard: Scorecard;
  user: AuthUser | null;
  token: string | null;
  onOpenAuth: () => void;
}

const BUCKETS: { value: PredictionBucket; label: string; sub: string }[] = [
  { value: '0-5', label: '0–5', sub: 'Tight over' },
  { value: '6-10', label: '6–10', sub: 'Balanced' },
  { value: '11+', label: '11+', sub: 'Big over' },
];

export function PredictionCard({
  matchId,
  match,
  scorecard,
  user,
  token,
  onOpenAuth,
}: PredictionCardProps) {
  const currentInnings = match?.currentInnings ?? 1;
  const currentOver = Math.floor(scorecard.legalBalls / 6);
  const nextOver = Math.min(currentOver + 1, (match?.oversLimit ?? 20) - 1);

  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);

  async function refreshLeaderboard() {
    try {
      const res = await api.getLeaderboard(matchId);
      setLeaderboard(res.leaderboard);
    } catch {
      // Ignore transient leaderboard fetch errors
    }
  }

  useEffect(() => {
    void refreshLeaderboard();
    const timer = setInterval(() => void refreshLeaderboard(), 6000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId, currentOver]);

  async function handlePredict(bucket: PredictionBucket) {
    if (!user || !token) {
      onOpenAuth();
      return;
    }
    setSubmitting(true);
    setStatusMsg(null);
    try {
      await api.submitPrediction(
        matchId,
        { innings: currentInnings, over: nextOver, bucket },
        token
      );
      setSelectedBucket(bucket);
      setStatusMsg({
        type: 'ok',
        text: `Locked "${bucket}" for Over ${nextOver + 1} (Innings ${currentInnings}).`,
      });
      void refreshLeaderboard();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Could not submit prediction';
      setStatusMsg({ type: 'err', text: msg });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-3">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>Predict Over {nextOver + 1} Runs</span>
            <Badge variant="outline" className="gap-1 font-mono">
              <Lock className="h-3 w-3" />
              <span>10 exact · 3 near</span>
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {BUCKETS.map((b) => (
              <Button
                key={b.value}
                type="button"
                variant={selectedBucket === b.value ? 'default' : 'secondary'}
                disabled={submitting}
                onClick={() => handlePredict(b.value)}
                className="h-auto flex-col py-3"
              >
                <span className="font-mono text-base font-extrabold">{b.label}</span>
                <span className="text-[11px] font-normal opacity-80">{b.sub}</span>
              </Button>
            ))}
          </div>

          {!user && (
            <p className="text-xs text-muted-foreground">
              Sign in as a fan to lock your prediction before Over {nextOver + 1} begins.
            </p>
          )}

          {statusMsg && (
            <p
              className={`text-xs font-medium ${
                statusMsg.type === 'ok' ? 'text-primary' : 'text-destructive'
              }`}
            >
              {statusMsg.text}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <Trophy className="h-4 w-4 text-accent" />
            <span>Prediction Leaderboard</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {leaderboard.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              No predictions scored yet. Be the first on the board!
            </p>
          ) : (
            <div className="space-y-1.5">
              {leaderboard.slice(0, 10).map((entry, idx) => (
                <div
                  key={entry.userId}
                  className="flex items-center justify-between rounded-lg border border-border/60 bg-background/40 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-muted-foreground w-5">
                      #{idx + 1}
                    </span>
                    <span className="font-semibold text-foreground">{entry.name}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono tabular-nums">
                    <span className="text-muted-foreground">{entry.predictionsCount} picks</span>
                    <Badge variant="default">{entry.points} pts</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
