// Live leaderboard. Reloads whenever an over is scored (leaderboardVersion changes).
import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth/AuthContext';
import type { LeaderboardRow } from '../types';
import { EmptyState, ErrorState, Spinner } from './States';

export function Leaderboard({ matchId, version }: { matchId: string; version: number }) {
  const { user } = useAuth();
  const [rows, setRows] = useState<LeaderboardRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    setError(null);
    api<{ leaderboard: LeaderboardRow[] }>(`/api/matches/${matchId}/leaderboard`)
      .then((res) => setRows(res.leaderboard))
      .catch((err: Error) => setError(err.message));
  }, [matchId, version, retry]);

  if (error) return <ErrorState message={error} onRetry={() => setRetry((r) => r + 1)} />;
  if (!rows) return <Spinner label="Loading leaderboard" />;
  if (rows.length === 0) return <EmptyState title="No predictions yet" hint="Be the first: predict the next over!" />;

  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Prediction leaderboard</caption>
      <thead className="bg-slate-100 text-xs text-slate-600">
        <tr>
          <th scope="col" className="p-2 text-left">#</th>
          <th scope="col" className="p-2 text-left">Fan</th>
          <th scope="col" className="p-2 text-right">Exact</th>
          <th scope="col" className="p-2 text-right">Points</th>
        </tr>
      </thead>
      <tbody className="tabular-nums">
        {rows.map((row) => (
          <tr key={row.userId} className={`border-b border-slate-100 ${row.userId === user?.id ? 'bg-emerald-50 font-semibold' : ''}`}>
            <td className="p-2">{row.rank <= 3 ? ['🥇', '🥈', '🥉'][row.rank - 1] : row.rank}</td>
            <th scope="row" className="p-2 text-left font-normal">
              {row.name}
              {row.userId === user?.id && <span className="ml-1 text-xs text-emerald-700">(you)</span>}
            </th>
            <td className="p-2 text-right">{row.exact}</td>
            <td className="p-2 text-right font-bold">{row.points}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
