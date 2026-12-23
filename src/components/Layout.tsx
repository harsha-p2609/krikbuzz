import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LogOut, ShieldCheck, User as UserIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAuth } from '../context/AuthContext';
import { BrandMark } from './BrandMark';

export function Layout({ children }: { children: ReactNode }) {
  const { user, dataMode, modeReady, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/');
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7F5] text-[#111815]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-[#0B6E4F] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-[#E2E5E0] bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-5">
            <Link
              to="/"
              className="inline-flex items-center gap-2.5 text-base font-bold tracking-tight text-[#111815]"
            >
              <BrandMark size={28} />
              <span>Krikbuzz Live</span>
            </Link>

            <nav aria-label="Primary" className="hidden items-center gap-1 sm:flex">
              <NavLink
                to="/"
                end
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#E6F3EE] text-[#0B6E4F]'
                      : 'text-[#4B5550] hover:bg-[#F1F3EF] hover:text-[#111815]'
                  }`
                }
              >
                Matches
              </NavLink>
              <NavLink
                to="/matches/demo"
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#E6F3EE] text-[#0B6E4F]'
                      : 'text-[#4B5550] hover:bg-[#F1F3EF] hover:text-[#111815]'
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
                className="hidden rounded-full border border-[#E2E5E0] bg-[#F6F7F5] px-2.5 py-0.5 text-xs font-medium text-[#4B5550] md:inline-flex"
                title={
                  dataMode === 'api'
                    ? 'Connected to live backend API and WebSocket hub'
                    : 'Running local browser demo simulation because no backend API responded'
                }
              >
                {dataMode === 'api' ? 'Live API' : 'Local demo'}
              </span>
            )}

            {user ? (
              <div className="flex items-center gap-2">
                <span className="hidden items-center gap-1.5 rounded-md border border-[#E2E5E0] bg-[#F6F7F5] px-2.5 py-1 text-xs font-medium text-[#111815] sm:inline-flex">
                  {user.role === 'admin' ? (
                    <ShieldCheck className="h-3.5 w-3.5 text-[#0B6E4F]" aria-hidden="true" />
                  ) : (
                    <UserIcon className="h-3.5 w-3.5 text-[#4B5550]" aria-hidden="true" />
                  )}
                  <span className="max-w-[120px] truncate">{user.name}</span>
                  <span className="rounded bg-[#E2E5E0] px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-[#4B5550]">
                    {user.role}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E5E0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111815] hover:bg-[#F1F3EF] cursor-pointer"
                  aria-label="Log out"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Log out</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="rounded-md px-3 py-1.5 text-sm font-medium text-[#111815] hover:bg-[#F1F3EF]"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="rounded-md bg-[#0B6E4F] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#09573F]"
                >
                  Sign up
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-5">
        {children}
      </main>

      <footer className="mt-10 border-t border-[#E2E5E0] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-5 text-xs text-[#4B5550] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[#111815]">Krikbuzz Live</span>
            <span>Real-time cricket match centre</span>
          </div>
          <nav aria-label="Legal and navigation" className="flex flex-wrap items-center gap-4">
            <Link to="/" className="hover:text-[#111815] hover:underline">
              Matches
            </Link>
            <Link to="/matches/demo" className="hover:text-[#111815] hover:underline">
              Demo Match
            </Link>
            <Link to="/privacy" className="hover:text-[#111815] hover:underline">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-[#111815] hover:underline">
              Terms and Conditions
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
