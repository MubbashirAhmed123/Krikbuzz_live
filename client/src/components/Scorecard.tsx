// Full batting and bowling tables for each innings.
import type { Scoreboard } from '../types';
import { EmptyState } from './States';

export function Scorecard({ scoreboard }: { scoreboard: Scoreboard }) {
  const innings = scoreboard.innings.filter((i) => i.legalBalls > 0 || i.runs > 0);
  if (innings.length === 0) return <EmptyState title="Scorecard is empty" hint="It fills up as soon as the first ball is bowled." />;

  return (
    <div className="space-y-6 p-4">
      {innings.map((inn) => (
        <section key={inn.innings} aria-labelledby={`inn-${inn.innings}`}>
          <h3 id={`inn-${inn.innings}`} className="mb-2 flex justify-between font-bold">
            <span>{inn.battingTeam}</span>
            <span className="tabular-nums">
              {inn.runs}/{inn.wickets} ({inn.overs})
            </span>
          </h3>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Batting, innings {inn.innings}</caption>
              <thead className="bg-slate-100 text-xs text-slate-600">
                <tr>
                  <th scope="col" className="p-2 text-left">Batter</th>
                  <th scope="col" className="p-2 text-right">R</th>
                  <th scope="col" className="p-2 text-right">B</th>
                  <th scope="col" className="p-2 text-right">4s</th>
                  <th scope="col" className="p-2 text-right">6s</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {inn.batters.map((b) => (
                  <tr key={b.name} className="border-b border-slate-100">
                    <th scope="row" className="p-2 text-left font-normal">
                      <span className="font-medium">{b.name}</span>
                      <span className="block text-xs text-slate-500">{b.isOut ? b.howOut : 'not out'}</span>
                    </th>
                    <td className="p-2 text-right font-semibold">{b.runs}</td>
                    <td className="p-2 text-right">{b.balls}</td>
                    <td className="p-2 text-right">{b.fours}</td>
                    <td className="p-2 text-right">{b.sixes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-1 text-xs text-slate-500">Extras: {inn.extras}</p>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Bowling, innings {inn.innings}</caption>
              <thead className="bg-slate-100 text-xs text-slate-600">
                <tr>
                  <th scope="col" className="p-2 text-left">Bowler</th>
                  <th scope="col" className="p-2 text-right">O</th>
                  <th scope="col" className="p-2 text-right">R</th>
                  <th scope="col" className="p-2 text-right">W</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {inn.bowlers.map((b) => (
                  <tr key={b.name} className="border-b border-slate-100">
                    <th scope="row" className="p-2 text-left font-medium">{b.name}</th>
                    <td className="p-2 text-right">{b.overs}</td>
                    <td className="p-2 text-right">{b.runs}</td>
                    <td className="p-2 text-right font-semibold">{b.wickets}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
