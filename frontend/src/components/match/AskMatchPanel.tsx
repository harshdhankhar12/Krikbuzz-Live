'use client';

import { FormEvent, useState } from 'react';
import { Mic, MicOff, Send, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useVoiceAsk } from '@/hooks/useVoiceAsk';
import { api, ApiError } from '@/lib/api';

const QUICK_QUESTIONS = [
  'Who is the top scorer?',
  'Who is the top bowler?',
  'What is the current score and run rate?',
];

export function AskMatchPanel({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitQuestion(q: string) {
    const trimmed = q.trim();
    if (!trimmed) return;
    setAsking(true);
    setError(null);
    try {
      const res = await api.askMatch(matchId, trimmed);
      setAnswer(res.answer);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to query match analyst');
    } finally {
      setAsking(false);
    }
  }

  const { isSupported, listening, toggleListening } = useVoiceAsk((transcript) => {
    setQuestion(transcript);
    void submitQuestion(transcript);
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void submitQuestion(question);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>Ask the Match</span>
          <Badge variant="default" className="gap-1">
            <ShieldCheck className="h-3 w-3" />
            <span>Grounded Data</span>
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {QUICK_QUESTIONS.map((q) => (
            <Button
              key={q}
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setQuestion(q);
                void submitQuestion(q);
              }}
              className="h-7 text-[11px]"
            >
              {q}
            </Button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about scores, batters, or bowlers..."
            aria-label="Ask a question about the match"
          />
          {isSupported && (
            <Button
              type="button"
              variant={listening ? 'destructive' : 'outline'}
              size="icon"
              onClick={toggleListening}
              aria-label={listening ? 'Stop voice input' : 'Ask by voice'}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </Button>
          )}
          <Button type="submit" size="icon" disabled={asking} aria-label="Submit question">
            <Send className="h-4 w-4" />
          </Button>
        </form>

        {error && <p className="text-xs text-destructive">{error}</p>}

        {answer && (
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs leading-relaxed text-foreground">
            {answer}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
