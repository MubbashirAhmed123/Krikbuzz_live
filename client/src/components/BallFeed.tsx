// Ball-by-ball commentary, newest first.
import type { Ball, InningsSummary } from '../types';
import { ballColor, ballLabel, overBall } from './ballLabel';
import { EmptyState } from './States';

export function BallFeed({ balls, summaries }: { balls: Ball[]; summaries: InningsSummary[] }) {
  const newestFirst = [...balls].reverse();

  return (
    <div>
      {[...summaries].reverse().map((s) => (
        <InningsSummaryCard key={`${s.game}-${s.innings}`} summary={s} />
      ))}

      {newestFirst.length === 0 ? (
        <EmptyState title="No balls yet" hint="The first ball will appear here in a few seconds." />
      ) : (
        <ol className="divide-y divide-slate-100" aria-label="Ball by ball commentary">
          {newestFirst.map((ball) => (
            <li key={ball.seq} className="flex gap-3 px-4 py-3">
              <div className="flex w-12 shrink-0 flex-col items-center gap-1">
                <span className="text-xs font-medium tabular-nums text-slate-500">{overBall(ball)}</span>
                <span className={`flex h-8 min-w-8 items-center justify-center rounded-full px-1 text-xs font-bold ${ballColor(ball)}`}>
                  {ballLabel(ball)}
                </span>
              </div>
              <div className="min-w-0 text-sm">
                <p className="font-medium text-slate-800">
                  {ball.bowler} to {ball.batter}
                </p>
                {ball.commentary ? (
                  <p className="text-slate-600">{ball.commentary}</p>
                ) : (
                  <p className="text-slate-400 italic">Commentary coming…</p>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function InningsSummaryCard({ summary }: { summary: InningsSummary }) {
  return (
    <article className="m-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
      <h3 className="text-sm font-bold text-amber-900">Innings {summary.innings} summary</h3>
      <p className="mt-1 text-sm text-slate-700">{summary.summary}</p>
      <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-slate-700">
        {summary.highlights.map((h, i) => (
          <li key={i}>{h}</li>
        ))}
      </ul>
    </article>
  );
}
