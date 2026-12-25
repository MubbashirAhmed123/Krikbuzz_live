// "Ask the match": type (or say) a question, get an answer from the match data.
import { FormEvent, useState } from 'react';
import { api } from '../api';
import { FormMessage } from './States';

interface QA {
  question: string;
  answer: string;
  source: string;
}

const SUGGESTIONS = ['Who is the top scorer?', 'Who has the most wickets?', "What's the run rate?", 'How many sixes so far?'];

// The browser's speech recognition (Chrome/Edge/Safari). Not in TypeScript's types yet.
const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

export function AskPanel({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<QA[]>([]);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask(q: string) {
    const trimmed = q.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api<{ answer: string; source: string }>(`/api/matches/${matchId}/ask`, { method: 'POST', body: { question: trimmed } });
      setHistory((prev) => [{ question: trimmed, answer: res.answer, source: res.source }, ...prev].slice(0, 10));
      setQuestion('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void ask(question);
  }

  function startVoice() {
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.onresult = (event: any) => {
      const spoken = event.results[0][0].transcript as string;
      setQuestion(spoken);
      void ask(spoken);
    };
    recognition.onerror = () => setError('Could not hear you. Try typing instead.');
    recognition.onend = () => setListening(false);
    setListening(true);
    recognition.start();
  }

  return (
    <div className="p-4">
      <form onSubmit={onSubmit} className="flex gap-2">
        <label htmlFor="ask-input" className="sr-only">
          Ask a question about the match
        </label>
        <input
          id="ask-input"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={300}
          placeholder="Ask about this match…"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2"
        />
        {SpeechRecognition && (
          <button type="button" onClick={startVoice} disabled={listening || loading} aria-label="Ask with your voice" className="rounded-lg border border-slate-300 px-3 disabled:opacity-50">
            {listening ? '🎙️…' : '🎤'}
          </button>
        )}
        <button disabled={loading || !question.trim()} className="rounded-lg bg-emerald-700 px-4 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
          {loading ? '…' : 'Ask'}
        </button>
      </form>
      {error && <FormMessage type="error" text={error} />}

      <div className="mt-3 flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <button key={s} onClick={() => ask(s)} disabled={loading} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700 hover:bg-slate-200">
            {s}
          </button>
        ))}
      </div>

      <ol className="mt-4 space-y-3" aria-live="polite" aria-label="Answers">
        {history.map((qa, i) => (
          <li key={i} className="rounded-lg border border-slate-200 p-3 text-sm">
            <p className="font-semibold text-slate-800">Q: {qa.question}</p>
            <p className="mt-1 text-slate-700">{qa.answer}</p>
            <p className="mt-1 text-xs text-slate-400">{qa.source === 'data' ? 'From match data' : qa.source === 'ai' ? 'AI, checked against match data' : 'Not in the match data'}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
