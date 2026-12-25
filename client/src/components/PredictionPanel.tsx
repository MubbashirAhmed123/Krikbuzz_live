// Predict the runs in the next over. Locked once the over starts.
import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth/AuthContext';
import type { Bucket, Prediction, Scoreboard } from '../types';
import type { OverResult } from '../hooks/useLiveMatch';
import { FormMessage } from './States';

const BUCKETS: { value: Bucket; label: string }[] = [
  { value: '0-5', label: '0–5 runs' },
  { value: '6-10', label: '6–10 runs' },
  { value: '11+', label: '11+ runs' },
];

interface Props {
  matchId: string;
  scoreboard: Scoreboard;
  lastOverResult: OverResult | null;
  leaderboardVersion: number;
  onLoginClick: () => void;
}

export function PredictionPanel({ matchId, scoreboard, lastOverResult, leaderboardVersion, onLoginClick }: Props) {
  const { user } = useAuth();
  const [myPredictions, setMyPredictions] = useState<Prediction[]>([]);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const open = scoreboard.predictionOpenFor;

  // Reload my predictions when I log in, when an over is scored, or a new game starts.
  useEffect(() => {
    if (!user) {
      setMyPredictions([]);
      return;
    }
    api<{ predictions: Prediction[] }>(`/api/matches/${matchId}/predictions/me`)
      .then((res) => setMyPredictions(res.predictions))
      .catch(() => {});
  }, [user, matchId, leaderboardVersion, scoreboard.game]);

  const alreadyPredicted = open ? myPredictions.find((p) => p.innings === open.innings && p.over === open.over) : undefined;

  async function predict(bucket: Bucket) {
    if (!open) return;
    setSending(true);
    setMessage(null);
    try {
      const res = await api<{ prediction: Prediction }>(`/api/matches/${matchId}/predictions`, {
        method: 'POST',
        body: { innings: open.innings, over: open.over, bucket },
      });
      setMyPredictions((prev) => [...prev, res.prediction]);
      setMessage({ type: 'success', text: `Locked in: ${bucket} runs for over ${open.over + 1}` });
    } catch (err) {
      setMessage({ type: 'error', text: (err as Error).message });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-4 p-4">
      {lastOverResult && (
        <p className="rounded-md bg-slate-100 p-2 text-sm" role="status">
          Over {lastOverResult.over + 1} (innings {lastOverResult.innings}) went for <b>{lastOverResult.runs}</b> runs → bucket <b>{lastOverResult.bucket}</b>
        </p>
      )}

      {!open ? (
        <p className="text-slate-600">Predictions are closed for this game. A new game starts right after this one.</p>
      ) : (
        <section aria-labelledby="predict-heading">
          <h3 id="predict-heading" className="font-bold">
            How many runs in over {open.over + 1} of innings {open.innings}?
          </h3>
          <p className="text-sm text-slate-500">10 points for the right bucket, 3 for the one next to it. Locks when the over starts.</p>

          {!user ? (
            <button onClick={onLoginClick} className="mt-3 w-full rounded-lg bg-emerald-700 py-3 font-semibold text-white hover:bg-emerald-800">
              Log in to predict
            </button>
          ) : alreadyPredicted ? (
            <p className="mt-3 rounded-lg bg-emerald-50 p-3 text-emerald-900">
              You picked <b>{alreadyPredicted.bucket}</b>. Waiting for the over…
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Choose a runs bucket">
              {BUCKETS.map((b) => (
                <button
                  key={b.value}
                  disabled={sending}
                  onClick={() => predict(b.value)}
                  className="rounded-lg border-2 border-emerald-700 py-3 font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                >
                  {b.label}
                </button>
              ))}
            </div>
          )}
          {message && <FormMessage type={message.type} text={message.text} />}
        </section>
      )}

      {user && myPredictions.length > 0 && (
        <section aria-labelledby="my-preds-heading">
          <h3 id="my-preds-heading" className="mb-1 text-sm font-bold text-slate-700">
            My predictions this game
          </h3>
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
            {[...myPredictions].reverse().map((p) => (
              <li key={p.id} className="flex justify-between p-2">
                <span>
                  Inn {p.innings}, over {p.over + 1}: <b>{p.bucket}</b>
                </span>
                <span className="tabular-nums">
                  {p.scored ? (p.late ? 'late · 0 pts' : `${p.actualRuns} runs · ${p.points} pts`) : 'pending'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
