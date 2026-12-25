// Login / signup in a native <dialog> (handles focus and the Escape key for us).
import { FormEvent, useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { FormMessage } from './States';

export function AuthDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { login, signup } = useAuth();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (mode === 'login') await login(email, password);
      else await signup(name, email, password);
      setPassword('');
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2';

  return (
    <dialog ref={dialogRef} onClose={onClose} aria-labelledby="auth-title" className="m-auto w-[min(92vw,380px)] rounded-xl p-0 backdrop:bg-black/50">
      <form onSubmit={submit} className="space-y-3 p-5">
        <div className="flex items-center justify-between">
          <h2 id="auth-title" className="text-lg font-bold">
            {mode === 'login' ? 'Log in' : 'Create your fan account'}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-xl leading-none text-slate-500 hover:bg-slate-100">
            ×
          </button>
        </div>

        {mode === 'signup' && (
          <div>
            <label htmlFor="auth-name" className="text-sm font-medium">Name</label>
            <input id="auth-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} autoComplete="nickname" className={inputClass} />
          </div>
        )}
        <div>
          <label htmlFor="auth-email" className="text-sm font-medium">Email</label>
          <input id="auth-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" className={inputClass} />
        </div>
        <div>
          <label htmlFor="auth-password" className="text-sm font-medium">Password</label>
          <input
            id="auth-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            className={inputClass}
          />
          {mode === 'signup' && <p className="mt-1 text-xs text-slate-500">At least 6 characters.</p>}
        </div>

        {error && <FormMessage type="error" text={error} />}

        <button disabled={loading} className="w-full rounded-lg bg-emerald-700 py-2.5 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
          {loading ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Sign up'}
        </button>

        <p className="text-center text-sm text-slate-600">
          {mode === 'login' ? 'New here? ' : 'Already have an account? '}
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'signup' : 'login');
              setError(null);
            }}
            className="font-semibold text-emerald-700 underline"
          >
            {mode === 'login' ? 'Create an account' : 'Log in'}
          </button>
        </p>
      </form>
    </dialog>
  );
}
