// useLiveMatch: everything live about one match.
// 1. Loads the match (scoreboard + recent balls + chat) over HTTP.
// 2. Opens a WebSocket with ?since=<last seq we have>.
// 3. If the connection drops, it reconnects (1s, 2s, 4s... max 10s) and sends
//    the last seq again, so the server replays every missed ball in order.
// 4. Saves the latest scoreboard to localStorage so it can be shown offline.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, webSocketUrl } from '../api';
import type { Ball, ChatMessage, InningsSummary, MatchInfo, Scoreboard } from '../types';

export type ConnectionStatus = 'connecting' | 'live' | 'reconnecting' | 'offline';

const MAX_BALLS_KEPT = 150;
const CACHE_KEY = (matchId: string) => `krikbuzz_cache_${matchId}`;

interface MatchResponse {
  match: MatchInfo;
  scoreboard: Scoreboard;
  recentBalls: Ball[];
}

export interface OverResult {
  innings: number;
  over: number;
  runs: number;
  bucket: string;
}

export function useLiveMatch(matchId: string, onWicket?: (ball: Ball) => void) {
  const [match, setMatch] = useState<MatchInfo | null>(null);
  const [scoreboard, setScoreboard] = useState<Scoreboard | null>(null);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [summaries, setSummaries] = useState<InningsSummary[]>([]);
  const [lastOverResult, setLastOverResult] = useState<OverResult | null>(null);
  const [leaderboardVersion, setLeaderboardVersion] = useState(0);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isStale, setIsStale] = useState(false); // true when showing cached (offline) data

  const lastSeqRef = useRef<number | null>(null);
  const onWicketRef = useRef(onWicket);
  onWicketRef.current = onWicket;

  // ---------- handle one WebSocket message ----------
  const handleMessage = useCallback((msg: any) => {
    switch (msg.type) {
      case 'ball': {
        const ball: Ball = msg.ball;
        if (lastSeqRef.current !== null && ball.seq <= lastSeqRef.current) return; // already have it
        lastSeqRef.current = ball.seq;
        setBalls((prev) => {
          // New game started? Start a fresh feed.
          const base = prev.length > 0 && prev[prev.length - 1].game !== ball.game ? [] : prev;
          return [...base, ball].slice(-MAX_BALLS_KEPT);
        });
        if (msg.scoreboard) setScoreboard(msg.scoreboard);
        if (ball.isWicket && !msg.replay) onWicketRef.current?.(ball);
        break;
      }
      case 'commentary':
        setBalls((prev) => prev.map((b) => (b.seq === msg.seq ? { ...b, commentary: msg.text } : b)));
        break;
      case 'scoreboard':
        setScoreboard(msg.scoreboard);
        break;
      case 'chat':
        setChat((prev) => (prev.some((m) => m.id === msg.message.id) ? prev : [...prev, msg.message].slice(-100)));
        break;
      case 'over_scored':
        setLastOverResult({ innings: msg.innings, over: msg.over, runs: msg.runs, bucket: msg.bucket });
        setLeaderboardVersion((v) => v + 1);
        break;
      case 'innings_summary':
        setSummaries((prev) => [...prev.filter((s) => !(s.game === msg.game && s.innings === msg.innings)), msg]);
        break;
      case 'new_game':
        setScoreboard(msg.scoreboard);
        setSummaries([]);
        setLastOverResult(null);
        break;
    }
  }, []);

  // ---------- 1. initial load ----------
  useEffect(() => {
    let cancelled = false;
    setLoadError(null);

    Promise.all([api<MatchResponse>(`/api/matches/${matchId}`), api<{ messages: ChatMessage[] }>(`/api/matches/${matchId}/chat`)])
      .then(([data, chatData]) => {
        if (cancelled) return;
        setMatch(data.match);
        setScoreboard(data.scoreboard);
        setBalls(data.recentBalls);
        setSummaries(data.match.inningsSummaries);
        setChat(chatData.messages);
        setIsStale(false);
        lastSeqRef.current = data.recentBalls.length ? data.recentBalls[data.recentBalls.length - 1].seq : data.match.lastSeq;
      })
      .catch((err: Error) => {
        if (cancelled) return;
        // Offline? Show the last scorecard we saved.
        const cached = localStorage.getItem(CACHE_KEY(matchId));
        if (cached) {
          const saved = JSON.parse(cached) as { match: MatchInfo; scoreboard: Scoreboard; balls: Ball[] };
          setMatch(saved.match);
          setScoreboard(saved.scoreboard);
          setBalls(saved.balls);
          setIsStale(true);
          lastSeqRef.current = saved.balls.length ? saved.balls[saved.balls.length - 1].seq : null;
        } else {
          setLoadError(err.message);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [matchId]);

  // ---------- 2 + 3. WebSocket with automatic reconnect ----------
  const ready = match !== null;
  useEffect(() => {
    if (!ready) return;
    let ws: WebSocket | null = null;
    let retryTimer: number | undefined;
    let attempt = 0;
    let stopped = false;

    function connect() {
      setStatus(attempt === 0 ? 'connecting' : 'reconnecting');
      ws = new WebSocket(webSocketUrl(matchId, lastSeqRef.current));

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === 'synced') {
          attempt = 0;
          setStatus('live');
          setIsStale(false);
        }
        handleMessage(msg);
      };

      ws.onclose = () => {
        if (stopped) return;
        attempt += 1;
        setStatus(navigator.onLine ? 'reconnecting' : 'offline');
        const delay = Math.min(10_000, 1000 * 2 ** (attempt - 1));
        retryTimer = window.setTimeout(connect, delay);
      };
    }

    // When the phone gets network back, reconnect immediately.
    function handleOnline() {
      if (ws && ws.readyState !== WebSocket.OPEN && ws.readyState !== WebSocket.CONNECTING) {
        window.clearTimeout(retryTimer);
        connect();
      }
    }
    function handleOffline() {
      setStatus('offline');
    }

    connect();
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      stopped = true;
      window.clearTimeout(retryTimer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      ws?.close();
    };
  }, [ready, matchId, handleMessage]);

  // ---------- 4. save for offline use ----------
  useEffect(() => {
    if (!match || !scoreboard || isStale) return;
    const toSave = { match, scoreboard, balls: balls.slice(-30) };
    localStorage.setItem(CACHE_KEY(matchId), JSON.stringify(toSave));
  }, [match, scoreboard, balls, isStale, matchId]);

  return { match, scoreboard, balls, chat, summaries, lastOverResult, leaderboardVersion, status, loadError, isStale };
}
