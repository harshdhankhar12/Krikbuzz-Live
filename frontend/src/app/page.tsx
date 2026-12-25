'use client';

import { useEffect, useState } from 'react';
import { MessageSquare, Radio, Sparkles, Target } from 'lucide-react';
import { TabsBar, TabItem } from '@/components/ui/tabs';
import { AskMatchPanel } from '@/components/match/AskMatchPanel';
import { AuthModal } from '@/components/match/AuthModal';
import { BallFeed } from '@/components/match/BallFeed';
import { ChatRoom } from '@/components/match/ChatRoom';
import { PredictionCard } from '@/components/match/PredictionCard';
import { ScoreboardTicker } from '@/components/match/ScoreboardTicker';
import { useMatchSocket } from '@/hooks/useMatchSocket';
import { api } from '@/lib/api';
import { AuthUser } from '@/types';

type MobileTab = 'live' | 'predict' | 'chat' | 'ask';

const MOBILE_TABS: TabItem<MobileTab>[] = [
  { value: 'live', label: 'Live', icon: <Radio className="h-3.5 w-3.5" /> },
  { value: 'predict', label: 'Predict', icon: <Target className="h-3.5 w-3.5" /> },
  { value: 'chat', label: 'Chat', icon: <MessageSquare className="h-3.5 w-3.5" /> },
  { value: 'ask', label: 'Ask AI', icon: <Sparkles className="h-3.5 w-3.5" /> },
];

export default function MatchCentrePage() {
  const matchId = 'demo';
  const { match, scorecard, balls, chatMessages, appendChatMessage, highlights, connection, loading } =
    useMatchSocket(matchId);

  const [activeTab, setActiveTab] = useState<MobileTab>('live');
  const [authOpen, setAuthOpen] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [simulating, setSimulating] = useState(false);

  useEffect(() => {
    try {
      const savedToken = localStorage.getItem('krikbuzz_token');
      const savedUser = localStorage.getItem('krikbuzz_user');
      if (savedToken && savedUser) {
        setToken(savedToken);
        setUser(JSON.parse(savedUser) as AuthUser);
      }
    } catch {
      // Ignore storage parse error
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
  }, []);

  function handleAuthenticated(nextToken: string, nextUser: AuthUser) {
    setToken(nextToken);
    setUser(nextUser);
    localStorage.setItem('krikbuzz_token', nextToken);
    localStorage.setItem('krikbuzz_user', JSON.stringify(nextUser));
  }

  function handleLogout() {
    setToken(null);
    setUser(null);
    localStorage.removeItem('krikbuzz_token');
    localStorage.removeItem('krikbuzz_user');
  }

  async function handleSimulateBall() {
    if (!token) return;
    setSimulating(true);
    try {
      await api.simulateNextBall(matchId, token);
    } finally {
      setSimulating(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <ScoreboardTicker
        match={match}
        scorecard={scorecard}
        recentBalls={balls}
        connection={connection}
        user={user}
        onSimulateBall={handleSimulateBall}
        simulating={simulating}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
      />

      <main className="mx-auto w-full max-w-4xl flex-1 px-3 py-4 pb-20 sm:px-4 md:pb-6">
        {connection === 'offline' && (
          <div className="mb-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            You are offline. Showing cached scorecard and recent deliveries — live sync will resume automatically.
          </div>
        )}

        {/* Mobile single-column tabbed view */}
        <div className="md:hidden space-y-3">
          {activeTab === 'live' && <BallFeed balls={balls} highlights={highlights} loading={loading} />}
          {activeTab === 'predict' && (
            <PredictionCard
              matchId={matchId}
              match={match}
              scorecard={scorecard}
              user={user}
              token={token}
              onOpenAuth={() => setAuthOpen(true)}
            />
          )}
          {activeTab === 'chat' && (
            <ChatRoom
              matchId={matchId}
              messages={chatMessages}
              onMessageConfirmed={appendChatMessage}
              user={user}
              token={token}
              onOpenAuth={() => setAuthOpen(true)}
            />
          )}
          {activeTab === 'ask' && <AskMatchPanel matchId={matchId} />}
        </div>

        {/* Desktop 2-column broadcast grid */}
        <div className="hidden md:grid md:grid-cols-12 md:gap-4">
          <div className="md:col-span-7 space-y-4">
            <AskMatchPanel matchId={matchId} />
            <BallFeed balls={balls} highlights={highlights} loading={loading} />
          </div>
          <div className="md:col-span-5 space-y-4">
            <PredictionCard
              matchId={matchId}
              match={match}
              scorecard={scorecard}
              user={user}
              token={token}
              onOpenAuth={() => setAuthOpen(true)}
            />
            <ChatRoom
              matchId={matchId}
              messages={chatMessages}
              onMessageConfirmed={appendChatMessage}
              user={user}
              token={token}
              onOpenAuth={() => setAuthOpen(true)}
            />
          </div>
        </div>
      </main>

      {/* Thumb-friendly mobile bottom navigation */}
      <nav
        aria-label="Match sections"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-border bg-background/95 p-2 backdrop-blur-md md:hidden"
      >
        <TabsBar items={MOBILE_TABS} value={activeTab} onChange={setActiveTab} />
      </nav>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
