import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, ShieldCheck, User as UserIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAuth } from '../context/AuthContext';
import { storage } from '../lib/storage';
import { BrandMark } from './BrandMark';

export function Layout({ children }: { children: ReactNode }) {
  const { user, dataMode, modeReady, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthRoute = location.pathname === '/login' || location.pathname === '/signup';

  function handleLogout() {
    logout();
    storage.setGuestSession(false);
    navigate('/login');
  }

  if (isAuthRoute) {
    return (
      <div className="min-h-screen bg-[#151515] text-[#F5F5F2]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-[#FF7939] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#151515]"
        >
          Skip to main content
        </a>
        <main id="main-content" className="min-h-screen">
          {children}
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#151515] text-[#F5F5F2]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-[#FF7939] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#151515]"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-[#2C2C2C] bg-[#151515]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-6">
            <Link
              to="/matches"
              className="inline-flex items-center gap-2.5 text-sm font-bold tracking-tight text-[#F5F5F2] uppercase"
            >
              <BrandMark size={28} />
              <span className="tracking-[0.06em]">
                Krikbuzz <span className="text-[#FF7939]">Live</span>
              </span>
            </Link>

            <nav aria-label="Primary" className="hidden items-center gap-1 sm:flex">
              <NavLink
                to="/matches"
                end
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.06em] transition-colors ${
                    isActive
                      ? 'bg-[#281B15] text-[#FF7939] border border-[#593221]'
                      : 'text-[#929292] hover:bg-[#1C1C1C] hover:text-[#F5F5F2] border border-transparent'
                  }`
                }
              >
                Matches
              </NavLink>
              <NavLink
                to="/matches/demo"
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.06em] transition-colors ${
                    isActive
                      ? 'bg-[#281B15] text-[#FF7939] border border-[#593221]'
                      : 'text-[#929292] hover:bg-[#1C1C1C] hover:text-[#F5F5F2] border border-transparent'
                  }`
                }
              >
                Demo Match
              </NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {modeReady && (
              <span
                className="hidden items-center gap-1.5 rounded-full border border-[#2C2C2C] bg-[#1C1C1C] px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.05em] text-[#929292] md:inline-flex"
                title={
                  dataMode === 'api'
                    ? 'Connected to live backend API and WebSocket hub'
                    : 'Running local browser demo simulation because no backend API responded'
                }
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    dataMode === 'api' ? 'bg-[#FF7939]' : 'bg-[#929292]'
                  }`}
                  aria-hidden="true"
                />
                {dataMode === 'api' ? 'Live API' : 'Local demo'}
              </span>
            )}

            {user ? (
              <div className="flex items-center gap-2">
                <span className="hidden items-center gap-1.5 rounded-md border border-[#2C2C2C] bg-[#1C1C1C] px-2.5 py-1 text-xs font-medium text-[#F5F5F2] sm:inline-flex">
                  {user.role === 'admin' ? (
                    <ShieldCheck className="h-3.5 w-3.5 text-[#FF7939]" aria-hidden="true" />
                  ) : (
                    <UserIcon className="h-3.5 w-3.5 text-[#929292]" aria-hidden="true" />
                  )}
                  <span className="max-w-[120px] truncate">{user.name}</span>
                  <span className="rounded bg-[#242424] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#929292]">
                    {user.role}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#2C2C2C] bg-[#1C1C1C] px-2.5 py-1.5 text-xs font-medium text-[#F5F5F2] transition-colors hover:border-[#3C3C3C] hover:bg-[#242424] cursor-pointer"
                  aria-label="Log out"
                >
                  <LogOut className="h-3.5 w-3.5 text-[#929292]" aria-hidden="true" />
                  <span className="hidden sm:inline">Log out</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="rounded-md px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.05em] text-[#F5F5F2] transition-colors hover:bg-[#1C1C1C]"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="rounded-md bg-[#FF7939] px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.05em] text-[#151515] transition-colors hover:bg-[#E86629]"
                >
                  Sign up
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {children}
      </main>

      <footer className="mt-12 border-t border-[#2C2C2C] bg-[#151515]">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-[#929292] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="font-semibold uppercase tracking-[0.06em] text-[#F5F5F2]">
              Krikbuzz Live
            </span>
            <span className="text-[#3C3C3C]" aria-hidden="true">/</span>
            <span>Real-time cricket match centre</span>
          </div>
          <nav aria-label="Legal and navigation" className="flex flex-wrap items-center gap-5">
            <Link to="/matches" className="transition-colors hover:text-[#F5F5F2]">
              Matches
            </Link>
            <Link to="/matches/demo" className="transition-colors hover:text-[#F5F5F2]">
              Demo Match
            </Link>
            <Link to="/privacy" className="transition-colors hover:text-[#F5F5F2]">
              Privacy Policy
            </Link>
            <Link to="/terms" className="transition-colors hover:text-[#F5F5F2]">
              Terms and Conditions
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
