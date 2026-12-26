import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, User as UserIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { computeMatchState } from '../lib/cricketMath';
import { storage } from '../lib/storage';
import type { BallEvent, MatchSummary } from '../types/cricket';
import { BrandMark } from '../components/BrandMark';
import { ErrorBanner } from '../components/ErrorBanner';

const CricketBackgroundCanvas = lazy(
  () => import('../components/three/CricketBackgroundCanvas'),
);

export function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const { login, signup, logout, dataMode } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [previewMatch, setPreviewMatch] = useState<MatchSummary | null>(null);
  const [previewBalls, setPreviewBalls] = useState<BallEvent[]>([]);

  const isSignup = mode === 'signup';

  useEffect(() => {
    let active = true;
    async function loadPreview() {
      try {
        const matches = await api.getMatches();
        const demo = matches.find((m) => m.id === 'demo') || matches[0];
        if (!active || !demo) return;
        setPreviewMatch(demo);
        const balls = await api.getBallsSince(demo.id, 0);
        if (!active) return;
        setPreviewBalls(balls);
      } catch {
        // Preview degrades gracefully without blocking authentication.
      }
    }
    void loadPreview();
    return () => {
      active = false;
    };
  }, []);

  const previewState = useMemo(
    () => (previewMatch ? computeMatchState(previewMatch, previewBalls) : null),
    [previewMatch, previewBalls],
  );

  useEffect(() => {
    setError(null);
  }, [mode]);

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
      storage.setGuestSession(false);
      navigate('/matches/demo');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  function handleContinueAsFan() {
    // Ensure guest entry never retains an elevated admin session.
    logout();
    storage.setGuestSession(true);
    navigate('/matches/demo');
  }

  const activeInnings = previewState?.activeInnings || null;

  return (
    <div className="relative min-h-screen w-full text-[#F5F5F2]">
      {/* Layer 1: Full-screen 3D stadium Canvas (entire 100vw x 100vh viewport) */}
      <Suspense
        fallback={
          <div
            aria-hidden="true"
            style={{
              position: 'fixed',
              inset: 0,
              width: '100vw',
              height: '100vh',
              zIndex: 0,
              background:
                'radial-gradient(circle at 50% 35%, rgba(255,121,57,0.14) 0%, #111111 72%)',
            }}
          />
        }
      >
        <CricketBackgroundCanvas />
      </Suspense>

      {/* Layer 2: Subtle uniform full-screen dark overlay for readability */}
      <div
        aria-hidden="true"
        className="pointer-events-none"
        style={{
          position: 'fixed',
          inset: 0,
          width: '100vw',
          height: '100vh',
          zIndex: 1,
          background:
            'radial-gradient(ellipse at 38% 45%, rgba(13,14,15,0.16) 0%, rgba(13,14,15,0.38) 100%)',
        }}
      />

      {/* Layers 3 & 4: Transparent two-column foreground sharing the same 3D background */}
      <div className="relative z-10 flex min-h-screen w-full flex-col bg-transparent lg:flex-row">
        {/* Layer 3: Left-side branding, headline, and live scoreboard (fully transparent) */}
        <section
          aria-label="Live stadium view"
          className="hidden bg-transparent flex-col justify-between p-10 lg:flex lg:w-[60%]"
        >
          <div className="flex items-center gap-4">
            <Link to="/" className="inline-flex items-center gap-3">
              <BrandMark size={34} />
              <span className="text-base font-bold uppercase tracking-[0.08em] text-[#F5F5F2] drop-shadow">
                Krikbuzz <span className="text-[#FF7939]">Live</span>
              </span>
            </Link>

            <span className="inline-flex items-center gap-2 rounded-full border border-[#593221] bg-[#151515]/80 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#FF7939] backdrop-blur-sm">
              <span
                className="h-1.5 w-1.5 rounded-full bg-[#FF7939] animate-live-dot"
                aria-hidden="true"
              />
              Live Match
            </span>
          </div>

          <div className="animate-auth-enter max-w-lg space-y-4">
            <h2 className="text-3xl font-bold leading-[1.08] tracking-[-0.03em] text-[#F5F5F2] drop-shadow xl:text-[42px]">
              Every Ball. Every Moment.
              <br />
              <span className="text-[#FF7939]">Every Prediction.</span>
            </h2>

            <div className="inline-flex flex-wrap items-center gap-5 rounded-xl border border-[#303030] bg-[#151515]/80 px-4 py-3 backdrop-blur-md">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#929292]">
                  {previewMatch?.title || 'Mumbai Strikers vs Bengaluru XI'}
                </p>
                <div className="mt-0.5 flex items-baseline gap-2 tabular-nums">
                  <span className="text-2xl font-bold text-[#F5F5F2]">
                    {activeInnings
                      ? `${activeInnings.battingTeam} ${activeInnings.runs}/${activeInnings.wickets}`
                      : 'DEMO LIVE'}
                  </span>
                  {activeInnings && (
                    <span className="text-xs text-[#929292]">
                      ({activeInnings.overs} ov · RR {activeInnings.runRate.toFixed(2)})
                    </span>
                  )}
                </div>
              </div>
              <span className="hidden h-7 w-px bg-[#303030] sm:block" aria-hidden="true" />
              <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#929292]">
                {dataMode === 'api' ? 'Live API' : 'Local Demo'}
              </p>
            </div>
          </div>
        </section>

        {/* Layer 4: Right-side floating login form (column is transparent, no divider) */}
        <section
          aria-label={isSignup ? 'Sign up form' : 'Sign in form'}
          className="flex min-h-screen flex-1 flex-col items-center justify-center bg-transparent px-5 py-8 sm:px-10 lg:w-[40%] lg:flex-none lg:px-10"
        >
          <div className="w-full max-w-[380px]">
            {/* Mobile compact brand bar */}
            <div className="mb-6 flex items-center justify-between lg:hidden">
              <Link to="/" className="inline-flex items-center gap-2.5">
                <BrandMark size={30} />
                <span className="text-sm font-bold uppercase tracking-[0.07em] text-[#F5F5F2]">
                  Krikbuzz <span className="text-[#FF7939]">Live</span>
                </span>
              </Link>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#593221] bg-[#151515]/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[#FF7939] backdrop-blur-sm">
                <span
                  className="h-1.5 w-1.5 rounded-full bg-[#FF7939] animate-live-dot"
                  aria-hidden="true"
                />
                Live
              </span>
            </div>

            <div
              key={mode}
              className="animate-auth-slide p-6 sm:p-8"
              style={{
                background: 'rgba(21, 21, 21, 0.2)',
                backdropFilter: 'blur(6px)',
                WebkitBackdropFilter: 'blur(6px)',
                border: '1px solid rgba(255, 255, 255, 0.14)',
                borderRadius: '18px',
              }}
            >
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#F5F5F2]">
                  {isSignup ? 'Create Account' : 'Welcome Back'}
                </h1>
                <p className="mt-1.5 text-sm text-[#B8B8B2]">
                  {isSignup
                    ? 'Join the live match desk for predictions and fan chat.'
                    : 'Sign in to experience every moment of the game.'}
                </p>
              </div>

              {error && (
                <div className="mt-5">
                  <ErrorBanner message={error} />
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                {isSignup && (
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#F5F5F2]"
                    >
                      Full name
                    </label>
                    <div className="relative mt-1.5">
                      <UserIcon
                        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#929292]"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-name"
                        type="text"
                        required
                        minLength={2}
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Aarav Patel"
                        style={{ backgroundColor: 'rgba(20, 20, 20, 0.55)' }}
                      className="w-full rounded-lg border border-white/15 py-2.5 pr-3 pl-9 text-sm text-[#F5F5F2] placeholder:text-[#929292] transition-all focus:border-[#FF7939] focus:shadow-[0_0_0_3px_rgba(255,121,57,0.16)] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#F5F5F2]"
                  >
                    Email address
                  </label>
                  <div className="relative mt-1.5">
                    <Mail
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#929292]"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      style={{ backgroundColor: 'rgba(20, 20, 20, 0.55)' }}
                      className="w-full rounded-lg border border-white/15 py-2.5 pr-3 pl-9 text-sm text-[#F5F5F2] placeholder:text-[#929292] transition-all focus:border-[#FF7939] focus:shadow-[0_0_0_3px_rgba(255,121,57,0.16)] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-semibold uppercase tracking-[0.05em] text-[#F5F5F2]"
                  >
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <Lock
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#929292]"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete={isSignup ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      style={{ backgroundColor: 'rgba(20, 20, 20, 0.55)' }}
                      className="w-full rounded-lg border border-white/15 py-2.5 pr-10 pl-9 text-sm text-[#F5F5F2] placeholder:text-[#929292] transition-all focus:border-[#FF7939] focus:shadow-[0_0_0_3px_rgba(255,121,57,0.16)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-[#929292] transition-colors hover:text-[#F5F5F2] cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#FF7939] px-4 py-2.5 text-sm font-bold text-[#151515] transition-all hover:bg-[#E86629] active:scale-[0.985] disabled:opacity-60 cursor-pointer"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>
                    {busy
                      ? isSignup
                        ? 'Creating account...'
                        : 'Signing in...'
                      : isSignup
                        ? 'Create Account'
                        : 'Login'}
                  </span>
                </button>
              </form>

              <div className="my-5 flex items-center gap-3">
                <span className="h-px flex-1 bg-white/15" aria-hidden="true" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#B8B8B2]">
                  OR
                </span>
                <span className="h-px flex-1 bg-white/15" aria-hidden="true" />
              </div>

              <button
                type="button"
                onClick={handleContinueAsFan}
                className="group inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/25 bg-transparent px-4 py-2.5 text-sm font-semibold text-[#F5F5F2] transition-all hover:border-[#FF7939] hover:bg-[#FF7939]/15 hover:text-[#FF7939] active:scale-[0.985] cursor-pointer"
              >
                <span>Continue as Fan</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>

              <p className="mt-5 text-center text-xs text-[#B8B8B2]">
                {isSignup ? (
                  <>
                    Already have an account?{' '}
                    <Link
                      to="/login"
                      className="font-semibold text-[#FF7939] transition-colors hover:underline"
                    >
                      Sign in
                    </Link>
                  </>
                ) : (
                  <>
                    New to Krikbuzz Live?{' '}
                    <Link
                      to="/signup"
                      className="font-semibold text-[#FF7939] transition-colors hover:underline"
                    >
                      Create an account
                    </Link>
                  </>
                )}
              </p>
            </div>

            <p className="mt-5 text-center text-[11px] text-[#929292]">
              By continuing, you agree to our{' '}
              <Link to="/terms" className="underline transition-colors hover:text-[#F5F5F2]">
                Terms and Conditions
              </Link>{' '}
              and{' '}
              <Link to="/privacy" className="underline transition-colors hover:text-[#F5F5F2]">
                Privacy Policy
              </Link>
              .
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
