'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { api, ApiError } from '@/lib/api';
import { AuthUser, ChatItem } from '@/types';

interface ChatRoomProps {
  matchId: string;
  messages: ChatItem[];
  onMessageConfirmed?: (msg: ChatItem) => void;
  user: AuthUser | null;
  token: string | null;
  onOpenAuth: () => void;
}

export function ChatRoom({ matchId, messages, onMessageConfirmed, user, token, onOpenAuth }: ChatRoomProps) {
  const [text, setText] = useState('');
  const [pendingMsgs, setPendingMsgs] = useState<ChatItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Merge confirmed WS messages with optimistic pending messages, avoiding duplicates
  const displayedMessages = [
    ...messages,
    ...pendingMsgs.filter(
      (p) => !messages.some((m) => m.userId === p.userId && m.text === p.text)
    ),
  ];

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [displayedMessages.length]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user || !token) {
      onOpenAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;

    const tempId = `opt-${Date.now()}-${Math.random()}`;
    const optimistic: ChatItem = {
      id: tempId,
      matchId,
      userId: user.id,
      userName: user.name,
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    // Instant UI feedback: clear input and show message immediately
    setText('');
    setError(null);
    setPendingMsgs((prev) => [...prev, optimistic]);
    inputRef.current?.focus();

    try {
      const res = await api.sendChat(matchId, trimmed, token);
      onMessageConfirmed?.(res.message);
      setPendingMsgs((prev) => prev.filter((m) => m.id !== tempId));
    } catch (err) {
      // Roll back optimistic message and restore input if blocked (422) or rate-limited (429)
      setPendingMsgs((prev) => prev.filter((m) => m.id !== tempId));
      setText(trimmed);
      setError(err instanceof ApiError ? err.message : 'Failed to send message');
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
        <div
          ref={scrollRef}
          className="h-72 space-y-2 overflow-y-auto rounded-lg border border-border bg-muted/35 p-3"
        >
          {displayedMessages.length === 0 ? (
            <p className="py-12 text-center text-xs text-muted-foreground">
              No messages yet. Start the stadium banter!
            </p>
          ) : (
            displayedMessages.map((m) => (
              <div
                key={m.id}
                className={`text-xs leading-relaxed ${m.id.startsWith('opt-') ? 'opacity-70' : ''}`}
              >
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
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={user ? 'Say something to the crowd...' : 'Sign in to join fan chat'}
            maxLength={500}
            aria-label="Chat message"
          />
          <Button type="submit" size="icon" aria-label="Send chat message">
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
