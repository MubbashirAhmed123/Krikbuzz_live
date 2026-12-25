import type { Ball } from '../types';

// Short label for a ball chip: "W", "4", "6", "Wd", "Nb+4", "•" for a dot ball.
export function ballLabel(ball: Ball): string {
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'wide') return 'Wd';
  if (ball.extraType === 'noball') return ball.runs > 0 ? `Nb+${ball.runs}` : 'Nb';
  if (ball.runs === 0) return '•';
  return String(ball.runs);
}

// Words for screen readers, e.g. "four runs", "wicket", "wide".
export function ballSpoken(ball: Ball): string {
  if (ball.isWicket) return `wicket, ${ball.batter} ${ball.wicketType ?? 'out'}`;
  if (ball.extraType === 'wide') return 'wide';
  if (ball.extraType === 'noball') return `no ball${ball.runs ? ` plus ${ball.runs}` : ''}`;
  if (ball.runs === 0) return 'dot ball';
  return `${ball.runs} run${ball.runs === 1 ? '' : 's'}`;
}

export function ballColor(ball: Ball): string {
  if (ball.isWicket) return 'bg-red-600 text-white';
  if (ball.runs === 6) return 'bg-purple-600 text-white';
  if (ball.runs === 4) return 'bg-blue-600 text-white';
  if (ball.extraType) return 'bg-amber-400 text-slate-900';
  if (ball.runs === 0) return 'bg-slate-200 text-slate-700';
  return 'bg-emerald-100 text-emerald-900';
}

export function overBall(ball: Ball): string {
  return `${ball.over}.${ball.ballInOver}`;
}
