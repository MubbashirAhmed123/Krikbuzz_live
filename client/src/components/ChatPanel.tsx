// Live fan chat. New messages arrive over the WebSocket (see useLiveMatch).
import { FormEvent, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth/AuthContext';
import type { ChatMessage } from '../types';
import { EmptyState, FormMessage } from './States';

const MAX_LENGTH = 280;

export function ChatPanel({ matchId, messages, onLoginClick }: { matchId: string; messages: ChatMessage[]; onLoginClick: () => void }) {
  const { user } = useAuth();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);

  // Scroll to the newest message
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    setError(null);
    try {
      await api(`/api/matches/${matchId}/chat`, { method: 'POST', body: { text } });
      setText(''); // the message itself appears via the WebSocket
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex h-[60vh] flex-col lg:h-[520px]">
      {messages.length === 0 ? (
        <div className="flex-1">
          <EmptyState title="No messages yet" hint="Say hello to other fans!" />
        </div>
      ) : (
        <ol ref={listRef} className="flex-1 space-y-2 overflow-y-auto p-3" aria-label="Chat messages" aria-live="polite">
          {messages.map((m) => (
            <li key={m.id} className={`max-w-[85%] rounded-lg px-3 py-1.5 text-sm ${m.userId === user?.id ? 'ml-auto bg-emerald-100' : 'bg-slate-100'}`}>
              <span className="block text-xs font-semibold text-slate-600">{m.userName}</span>
              {m.text}
            </li>
          ))}
        </ol>
      )}

      <div className="border-t border-slate-200 p-3">
        {!user ? (
          <button onClick={onLoginClick} className="w-full rounded-lg bg-emerald-700 py-2.5 font-semibold text-white hover:bg-emerald-800">
            Log in to chat
          </button>
        ) : (
          <form onSubmit={send} className="flex gap-2">
            <label htmlFor="chat-input" className="sr-only">
              Message
            </label>
            <input
              id="chat-input"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={MAX_LENGTH}
              placeholder="Say something nice…"
              autoComplete="off"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2"
            />
            <button disabled={sending || !text.trim()} className="rounded-lg bg-emerald-700 px-4 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
              {sending ? '…' : 'Send'}
            </button>
          </form>
        )}
        {error && <FormMessage type="error" text={error} />}
      </div>
    </div>
  );
}
