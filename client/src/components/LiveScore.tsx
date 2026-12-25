// The big score card at the top of the page.
import type { Ball, MatchInfo, Scoreboard } from '../types';
import { ballColor, ballLabel, ballSpoken } from './ballLabel';

interface Props {
  match: MatchInfo;
  scoreboard: Scoreboard;
  balls: Ball[];
}

export function LiveScore({ match, scoreboard, balls }: Props) {
  const current = scoreboard.innings[scoreboard.innings.length - 1];
  const first = scoreboard.innings[0];
  const lastBall = balls[balls.length - 1];

  // Balls of the over in progress (or the last finished over)
  const thisOver = lastBall
    ? balls.filter((b) => b.game === lastBall.game && b.innings === lastBall.innings && b.over === lastBall.over)
    : [];

  const strikerLine = current.batters.find((b) => b.name === current.striker);
  const nonStrikerLine = current.batters.find((b) => b.name === current.nonStriker);
  const bowlerLine = lastBall && lastBall.innings === current.innings ? current.bowlers.find((b) => b.name === lastBall.bowler) : undefined;

  return (
    <section aria-labelledby="score-heading" className="bg-gradient-to-br from-emerald-800 to-emerald-950 px-4 pb-4 pt-3 text-white">
      <div className="flex items-center justify-between text-xs text-emerald-100">
        <span>
          {match.venue} · {match.oversPerInnings} overs · Game {scoreboard.game}
        </span>
        <StatusPill status={scoreboard.status} />
      </div>

      <h2 id="score-heading" className="sr-only">
        Live score
      </h2>

      {/* Innings 1 summary line when we're in innings 2 */}
      {scoreboard.innings.length === 2 && (
        <p className="mt-2 text-sm text-emerald-100">
          {first.battingTeam} {first.runs}/{first.wickets} ({first.overs})
        </p>
      )}

      <div className="mt-1 flex items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-emerald-100">{current.battingTeam}</p>
          <p className="text-4xl font-bold tabular-nums">
            {current.runs}/{current.wickets}
            <span className="ml-2 text-lg font-normal text-emerald-100">({current.overs} ov)</span>
          </p>
        </div>
        <dl className="text-right text-sm">
          <div>
            <dt className="inline text-emerald-200">CRR </dt>
            <dd className="inline font-semibold tabular-nums">{current.runRate.toFixed(2)}</dd>
          </div>
          {current.requiredRunRate !== null && scoreboard.status !== 'finished' && (
            <div>
              <dt className="inline text-emerald-200">RRR </dt>
              <dd className="inline font-semibold tabular-nums">{current.requiredRunRate.toFixed(2)}</dd>
            </div>
          )}
        </dl>
      </div>

      {/* Target / result line */}
      {scoreboard.result ? (
        <p className="mt-2 rounded-md bg-amber-400 px-3 py-1.5 text-sm font-semibold text-slate-900">{scoreboard.result}</p>
      ) : (
        current.target !== null && (
          <p className="mt-2 text-sm text-amber-200">
            Need {current.runsNeeded} from {current.ballsLeft} balls · Target {current.target}
          </p>
        )
      )}

      {/* Batters and bowler */}
      {scoreboard.status !== 'finished' && (strikerLine || bowlerLine) && (
        <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-white/10 p-2 text-sm">
          <div>
            {strikerLine && (
              <p>
                <span aria-label="on strike">🏏</span> {strikerLine.name} <b className="tabular-nums">{strikerLine.runs}</b>
                <span className="text-emerald-200">({strikerLine.balls})</span>
              </p>
            )}
            {nonStrikerLine && (
              <p className="text-emerald-50">
                {nonStrikerLine.name} <b className="tabular-nums">{nonStrikerLine.runs}</b>
                <span className="text-emerald-200">({nonStrikerLine.balls})</span>
              </p>
            )}
          </div>
          {bowlerLine && (
            <p className="text-right">
              <span aria-label="bowling">⚾</span> {bowlerLine.name}
              <br />
              <span className="tabular-nums text-emerald-100">
                {bowlerLine.wickets}-{bowlerLine.runs} ({bowlerLine.overs})
              </span>
            </p>
          )}
        </div>
      )}

      {/* This over */}
      {thisOver.length > 0 && (
        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs text-emerald-200">Over {lastBall!.over + 1}</span>
          <ol className="flex flex-wrap gap-1.5" aria-label={`This over: ${thisOver.map(ballSpoken).join(', ')}`}>
            {thisOver.map((ball) => (
              <li key={ball.seq} className={`animate-pop flex h-8 min-w-8 items-center justify-center rounded-full px-1.5 text-xs font-bold ${ballColor(ball)}`} aria-hidden="true">
                {ballLabel(ball)}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

function StatusPill({ status }: { status: Scoreboard['status'] }) {
  const text = { not_started: 'Starting soon', live: 'LIVE', innings_break: 'Innings break', finished: 'Result' }[status];
  const style = status === 'live' ? 'bg-red-600' : 'bg-white/20';
  return <span className={`rounded px-2 py-0.5 text-[11px] font-bold tracking-wide ${style}`}>{text}</span>;
}
