import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ErrorBanner } from '../components/ErrorBanner';

export function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const { login, signup, dataMode } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSignup = mode === 'signup';

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (isSignup) {
        await signup(email, password, name);
      } else {
        await login(email, password);
      }
      navigate('/matches/demo');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="rounded-xl border border-[#E2E5E0] bg-white p-6">
        <h1 className="text-xl font-bold tracking-tight text-[#111815]">
          {isSignup ? 'Create a fan account' : 'Log in to Krikbuzz Live'}
        </h1>
        <p className="mt-1 text-sm text-[#4B5550]">
          {isSignup
            ? 'Sign up to submit over predictions, climb the leaderboard, and join fan chat.'
            : 'Use your account to predict overs and chat during live matches.'}
        </p>

        {error && (
          <div className="mt-4">
            <ErrorBanner message={error} />
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {isSignup && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-semibold text-[#111815]">
                Full name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                minLength={2}
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Patel"
                className="mt-1.5 w-full rounded-md border border-[#CBD1C7] px-3 py-2 text-sm text-[#111815] focus:border-[#0B6E4F] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-semibold text-[#111815]">
              Email address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5 w-full rounded-md border border-[#CBD1C7] px-3 py-2 text-sm text-[#111815] focus:border-[#0B6E4F] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-semibold text-[#111815]">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="mt-1.5 w-full rounded-md border border-[#CBD1C7] px-3 py-2 text-sm text-[#111815] focus:border-[#0B6E4F] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-md bg-[#0B6E4F] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#09573F] disabled:opacity-60 cursor-pointer"
          >
            {busy
              ? isSignup
                ? 'Creating account...'
                : 'Signing in...'
              : isSignup
                ? 'Sign up'
                : 'Log in'}
          </button>
        </form>

        {!isSignup && dataMode === 'mock' && (
          <div className="mt-4 rounded-md border border-[#E2E5E0] bg-[#FAFBF9] p-3 text-xs text-[#4B5550]">
            <p className="font-semibold text-[#111815]">Local demo admin account</p>
            <p className="mt-0.5 tabular-nums">
              Email: <code>admin@krikbuzz.local</code> · Password: <code>admin123</code>
            </p>
          </div>
        )}

        <p className="mt-5 text-center text-xs text-[#4B5550]">
          {isSignup ? (
            <>
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-[#0B6E4F] hover:underline">
                Log in
              </Link>
            </>
          ) : (
            <>
              New to Krikbuzz Live?{' '}
              <Link to="/signup" className="font-semibold text-[#0B6E4F] hover:underline">
                Create an account
              </Link>
            </>
          )}
        </p>

        <p className="mt-3 text-center text-[11px] text-[#6B746F]">
          By continuing, you agree to our{' '}
          <Link to="/terms" className="underline hover:text-[#111815]">
            Terms and Conditions
          </Link>{' '}
          and{' '}
          <Link to="/privacy" className="underline hover:text-[#111815]">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
