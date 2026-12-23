'use client';

import { FormEvent, useState } from 'react';
import { Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { api, ApiError } from '@/lib/api';
import { AuthUser, ChatItem } from '@/types';

interface ChatRoomProps {
  matchId: string;
  messages: ChatItem[];
  user: AuthUser | null;
  token: string | null;
  onOpenAuth: () => void;
}

export function ChatRoom({ matchId, messages, user, token, onOpenAuth }: ChatRoomProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user || !token) {
      onOpenAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;

    setSending(true);
    setError(null);
    try {
      await api.sendChat(matchId, trimmed, token);
      setText('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to send message');
    } finally {
      setSending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>Fan Chat</span>
          <span className="text-[11px] font-normal text-muted-foreground">
            5 msgs / 10s · AI moderated
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="h-72 space-y-2 overflow-y-auto rounded-lg border border-border/70 bg-background/50 p-3">
          {messages.length === 0 ? (
            <p className="py-12 text-center text-xs text-muted-foreground">
              No messages yet. Start the stadium banter!
            </p>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="text-xs leading-relaxed">
                <span className="font-semibold text-primary mr-1.5">{m.userName}:</span>
                <span className="text-foreground/90">{m.text}</span>
              </div>
            ))
          )}
        </div>

        {error && (
          <p className="text-xs font-medium text-destructive" role="alert">
            {error}
          </p>
        )}

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={user ? 'Say something to the crowd...' : 'Sign in to join fan chat'}
            maxLength={500}
            aria-label="Chat message"
          />
          <Button type="submit" size="icon" disabled={sending} aria-label="Send chat message">
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
