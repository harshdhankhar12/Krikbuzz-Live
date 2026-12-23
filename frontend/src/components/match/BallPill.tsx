import { Badge } from '@/components/ui/badge';
import { BallEvent } from '@/types';
import { cn } from '@/lib/utils';

export function getBallLabel(ball: BallEvent): string {
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'WD') return ball.runs > 0 ? `WD+${ball.runs}` : 'WD';
  if (ball.extraType === 'NB') return ball.runs > 0 ? `NB+${ball.runs}` : 'NB';
  if (ball.runs === 0) return '•';
  return String(ball.runs);
}

export function BallPill({ ball, animate = false }: { ball: BallEvent; animate?: boolean }) {
  const variant = ball.isWicket
    ? 'wicket'
    : ball.runs === 6
      ? 'six'
      : ball.runs === 4
        ? 'four'
        : ball.extraType !== 'NONE'
          ? 'extra'
          : 'secondary';

  return (
    <Badge
      variant={variant}
      className={cn(
        'h-7 min-w-7 justify-center px-1.5 font-mono text-xs font-bold',
        animate && 'animate-ball-pop'
      )}
      aria-label={`Over ${ball.over}.${ball.ballInOver}, ${getBallLabel(ball)}`}
    >
      {getBallLabel(ball)}
    </Badge>
  );
}
