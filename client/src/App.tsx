import { useEffect, useState } from 'react';
import { useAuth } from './auth/AuthContext';
import { useLiveMatch, ConnectionStatus } from './hooks/useLiveMatch';
import type { Ball } from './types';
import { LiveScore } from './components/LiveScore';
import { BallFeed } from './components/BallFeed';
import { Scorecard } from './components/Scorecard';
import { PredictionPanel } from './components/PredictionPanel';
import { Leaderboard } from './components/Leaderboard';
import { ChatPanel } from './components/ChatPanel';
import { AskPanel } from './components/AskPanel';
import { AuthDialog } from './components/AuthDialog';
import { Tabs, TabItem } from './components/Tabs';
import { ErrorState, Spinner } from './components/States';

const MATCH_ID = 'demo';

export default function App() {
  const { user, logout, loading: authLoading } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const isWide = useIsWideScreen();

  // Wickets and boundaries are announced to screen readers and (optionally) as notifications.
  function onWicket(ball: Ball) {
    setAnnouncement(`Wicket! ${ball.batter} is out, ${ball.wicketType}, bowled by ${ball.bowler}`);
    if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
      new Notification('WICKET! 🏏', { body: `${ball.batter} ${ball.wicketType} b ${ball.bowler}`, icon: '/icon.svg', tag: `wicket-${ball.seq}` });
    }
  }

  const live = useLiveMatch(MATCH_ID, onWicket);
  const { match, scoreboard, balls, status, loadError, isStale } = live;

  const [mainTab, setMainTab] = useState('live');
  const [sideTab, setSideTab] = useState('predict');

  if (loadError) {
    return (
      <Shell status={status} onLogin={() => setAuthOpen(true)} onLogout={logout} userName={user?.name} authLoading={authLoading}>
        <ErrorState message={loadError} onRetry={() => window.location.reload()} />
      </Shell>
    );
  }
  if (!match || !scoreboard) {
    return (
      <Shell status={status} onLogin={() => setAuthOpen(true)} onLogout={logout} userName={user?.name} authLoading={authLoading}>
        <Spinner label="Loading the match" />
      </Shell>
    );
  }

  const openLogin = () => setAuthOpen(true);

  const feedTabs: TabItem[] = [
    { id: 'live', label: 'Commentary', content: <BallFeed balls={balls} summaries={live.summaries} /> },
    { id: 'scorecard', label: 'Scorecard', content: <Scorecard scoreboard={scoreboard} /> },
  ];
  const fanTabs: TabItem[] = [
    {
      id: 'predict',
      label: 'Predict',
      content: (
        <PredictionPanel matchId={MATCH_ID} scoreboard={scoreboard} lastOverResult={live.lastOverResult} leaderboardVersion={live.leaderboardVersion} onLoginClick={openLogin} />
      ),
    },
    { id: 'chat', label: 'Chat', content: <ChatPanel matchId={MATCH_ID} messages={live.chat} onLoginClick={openLogin} /> },
    { id: 'ask', label: 'Ask', content: <AskPanel matchId={MATCH_ID} /> },
    { id: 'leaders', label: 'Leaders', content: <Leaderboard matchId={MATCH_ID} version={live.leaderboardVersion} /> },
  ];

  return (
    <Shell status={status} onLogin={openLogin} onLogout={logout} userName={user?.name} authLoading={authLoading}>
      {/* Screen readers hear wickets without having to look */}
      <div aria-live="assertive" className="sr-only">
        {announcement}
      </div>

      {(isStale || status === 'offline') && (
        <p role="status" className="bg-amber-100 px-4 py-2 text-sm text-amber-900">
          You are offline. Showing the last saved score. It will update when you reconnect.
        </p>
      )}

      <LiveScore match={match} scoreboard={scoreboard} balls={balls} />

      {isWide ? (
        // Desktop / tablet: feed on the left, fan features on the right
        <div className="grid grid-cols-[1fr_400px] gap-4 p-4">
          <div className="rounded-xl bg-white shadow-sm">
            <Tabs label="Match feed" tabs={feedTabs} active={mainTab} onChange={setMainTab} />
          </div>
          <div className="rounded-xl bg-white shadow-sm">
            <Tabs label="Fan zone" tabs={fanTabs} active={sideTab} onChange={setSideTab} />
          </div>
        </div>
      ) : (
        // Phone: one row of tabs
        <div className="bg-white">
          <Tabs label="Match sections" tabs={[...feedTabs, ...fanTabs]} active={mainTab} onChange={setMainTab} />
        </div>
      )}

      <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} />
    </Shell>
  );
}

// ---------- page frame: header + main ----------

interface ShellProps {
  children: React.ReactNode;
  status: ConnectionStatus;
  userName?: string;
  authLoading: boolean;
  onLogin: () => void;
  onLogout: () => void;
}

function Shell({ children, status, userName, authLoading, onLogin, onLogout }: ShellProps) {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-2 focus:text-black">
        Skip to content
      </a>
      <header className="flex items-center justify-between bg-emerald-950 px-4 py-2 text-white">
        <h1 className="text-lg font-extrabold tracking-tight">
          Krikbuzz <span className="text-red-400">Live</span>
        </h1>
        <div className="flex items-center gap-2 text-sm">
          <ConnectionBadge status={status} />
          <NotificationButton />
          {authLoading ? null : userName ? (
            <>
              <span className="hidden sm:inline">Hi, {userName}</span>
              <button onClick={onLogout} className="rounded-md bg-white/10 px-2.5 py-1 hover:bg-white/20">
                Log out
              </button>
            </>
          ) : (
            <button onClick={onLogin} className="rounded-md bg-white px-2.5 py-1 font-semibold text-emerald-900 hover:bg-emerald-50">
              Log in
            </button>
          )}
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl">
        {children}
      </main>
    </>
  );
}

function ConnectionBadge({ status }: { status: ConnectionStatus }) {
  const map = {
    live: { text: 'Live', dot: 'bg-green-400' },
    connecting: { text: 'Connecting', dot: 'bg-amber-400' },
    reconnecting: { text: 'Reconnecting', dot: 'bg-amber-400 animate-pulse' },
    offline: { text: 'Offline', dot: 'bg-red-500' },
  }[status];
  return (
    <span className="flex items-center gap-1.5 text-xs" role="status" aria-label={`Connection: ${map.text}`}>
      <span className={`h-2 w-2 rounded-full ${map.dot}`} aria-hidden="true" />
      <span className="hidden sm:inline">{map.text}</span>
    </span>
  );
}

// Bonus: browser notifications for wickets (shown when the tab is in the background).
function NotificationButton() {
  const supported = 'Notification' in window;
  const [permission, setPermission] = useState(supported ? Notification.permission : 'denied');
  if (!supported || permission === 'denied') return null;
  if (permission === 'granted') return <span title="Wicket alerts on" aria-label="Wicket alerts on">🔔</span>;
  return (
    <button onClick={() => Notification.requestPermission().then(setPermission)} className="rounded-md bg-white/10 px-2 py-1 hover:bg-white/20" aria-label="Turn on wicket alerts">
      🔕
    </button>
  );
}

function useIsWideScreen() {
  const query = '(min-width: 1024px)';
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const listener = () => setWide(media.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, []);
  return wide;
}
