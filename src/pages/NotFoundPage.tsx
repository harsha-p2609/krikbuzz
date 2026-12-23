import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-md rounded-xl border border-[#E2E5E0] bg-white p-8 text-center">
      <p className="text-xs font-semibold uppercase tracking-wide text-[#4B5550] tabular-nums">
        404
      </p>
      <h1 className="mt-1 text-xl font-bold text-[#111815]">Page not found</h1>
      <p className="mt-2 text-sm text-[#4B5550]">
        The page you opened does not exist or may have moved.
      </p>
      <div className="mt-5 flex justify-center gap-3">
        <Link
          to="/"
          className="rounded-md bg-[#0B6E4F] px-4 py-2 text-sm font-semibold text-white hover:bg-[#09573F]"
        >
          View matches
        </Link>
        <Link
          to="/matches/demo"
          className="rounded-md border border-[#E2E5E0] px-4 py-2 text-sm font-semibold text-[#111815] hover:bg-[#F1F3EF]"
        >
          Open demo match
        </Link>
      </div>
    </div>
  );
}
