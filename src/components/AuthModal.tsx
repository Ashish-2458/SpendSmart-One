'use client';

import { useState } from 'react';
import { X, Cloud, CloudOff, LogOut, RefreshCw, UploadCloud, Mail, Eye, EyeOff } from 'lucide-react';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';

interface AuthModalProps {
  userEmail: string | null;
  syncing: boolean;
  localUnsyncedCount: number;
  onClose: () => void;
  onSyncNow: () => Promise<void>;
  onUploadLocalToCloud: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error' | '') => void;
}

export function AuthModal({
  userEmail,
  syncing,
  localUnsyncedCount,
  onClose,
  onSyncNow,
  onUploadLocalToCloud,
  onToast,
}: AuthModalProps) {
  const configured = isSupabaseConfigured();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleEmailAuth(e: React.FormEvent) {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMsg('Enter both email and password.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
        });
        if (error) throw error;
        if (data.session) {
          onToast('Account created & signed in!', 'success');
          onClose();
        } else {
          onToast('Check your email to confirm your account.', 'success');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) throw error;
        onToast('Signed in! Syncing data...', 'success');
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleMagicLink() {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setErrorMsg('Enter your email address first.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
        },
      });
      if (error) throw error;
      onToast('Magic sign-in link sent to your email!', 'success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send magic link');
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setBusy(true);
    try {
      await supabase.auth.signOut();
      onToast('Signed out (using local device storage)', '');
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="animate-sheet-up relative z-10 flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-3xl border border-[var(--border)] bg-[var(--bg2)] shadow-2xl sm:rounded-3xl">
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--border-light)] sm:hidden" />
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
          <div className="flex items-center gap-2 text-base font-bold">
            {configured ? (
              <Cloud className="h-5 w-5 text-emerald-400" />
            ) : (
              <CloudOff className="h-5 w-5 text-amber-400" />
            )}
            <span>Cloud Sync & Account</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--card2)] hover:text-[var(--text)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          {!configured ? (
            <div className="space-y-3 text-sm">
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-200">
                Cloud Sync is ready in code, but your Supabase keys are not set yet. Right now your
                data is safely saved locally in IndexedDB.
              </div>
              <div className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 text-xs">
                <p className="font-bold text-[var(--text)]">How to connect Supabase (free):</p>
                <ol className="list-decimal space-y-1.5 pl-4 text-[var(--text-muted)]">
                  <li>Create a free project on supabase.com.</li>
                  <li>
                    Run <code className="text-[var(--primary-light)]">supabase/schema.sql</code> in
                    the Supabase SQL Editor.
                  </li>
                  <li>
                    Add <code className="text-[var(--primary-light)]">NEXT_PUBLIC_SUPABASE_URL</code>{' '}
                    and{' '}
                    <code className="text-[var(--primary-light)]">
                      NEXT_PUBLIC_SUPABASE_ANON_KEY
                    </code>{' '}
                    to <code className="text-[var(--primary-light)]">.env.local</code> (and your
                    host environment variables).
                  </li>
                </ol>
              </div>
            </div>
          ) : userEmail ? (
            <div className="space-y-3.5">
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                  Cloud Sync Active
                </div>
                <div className="mt-0.5 truncate text-sm font-bold">{userEmail}</div>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Bills, quick expenses, receipt photos, and settings sync across your devices.
                </p>
              </div>

              {localUnsyncedCount > 0 && (
                <div className="space-y-2 rounded-2xl border border-indigo-500/35 bg-indigo-500/10 p-3.5">
                  <p className="text-xs font-medium">
                    You have <strong>{localUnsyncedCount}</strong> local entr
                    {localUnsyncedCount === 1 ? 'y' : 'ies'} saved on this device before signing
                    in.
                  </p>
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={onUploadLocalToCloud}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    <UploadCloud className="h-4 w-4" />
                    Upload Local Data to Cloud
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={syncing}
                onClick={onSyncNow}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--border-light)] bg-[var(--card2)] px-4 py-2.5 text-sm font-semibold hover:border-indigo-500 disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Syncing...' : 'Sync Now'}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleSignOut}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-red-500/15 px-4 py-2.5 text-sm font-semibold text-red-400 hover:bg-red-500/25 disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg(null);
                  }}
                  className={`rounded-xl py-2 font-semibold transition ${
                    mode === 'signin' ? 'bg-indigo-600 text-white' : 'text-[var(--text-muted)]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setErrorMsg(null);
                  }}
                  className={`rounded-xl py-2 font-semibold transition ${
                    mode === 'signup' ? 'bg-indigo-600 text-white' : 'text-[var(--text-muted)]'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <form onSubmit={handleEmailAuth} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    autoCapitalize="none"
                    autoCorrect="off"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg2)] py-2.5 pr-10 pl-3.5 text-sm outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text)]"
                      title={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-2xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-500 disabled:opacity-50"
                >
                  {busy
                    ? 'Please wait...'
                    : mode === 'signin'
                    ? 'Sign In & Sync'
                    : 'Create Account'}
                </button>
              </form>

              <div className="relative py-1 text-center text-[11px] text-[var(--text-dim)]">
                <span className="bg-[var(--bg2)] px-2">or</span>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleMagicLink}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--border-light)] bg-[var(--card2)] px-4 py-2.5 text-xs font-semibold hover:border-indigo-500 disabled:opacity-50"
              >
                <Mail className="h-4 w-4" />
                Send Passwordless Magic Link
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
