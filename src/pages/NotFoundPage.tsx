import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-md rounded-xl border border-[#2C2C2C] bg-[#1C1C1C] p-8 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#FF7939] tabular-nums">
        404
      </p>
      <h1 className="mt-1 text-xl font-bold text-[#F5F5F2]">Page not found</h1>
      <p className="mt-2 text-sm text-[#929292]">
        The page you opened does not exist or may have moved.
      </p>
      <div className="mt-6 flex justify-center gap-3">
        <Link
          to="/matches"
          className="rounded-md bg-[#FF7939] px-4 py-2 text-xs font-bold uppercase tracking-[0.05em] text-[#151515] hover:bg-[#E86629]"
        >
          View matches
        </Link>
        <Link
          to="/matches/demo"
          className="rounded-md border border-[#2C2C2C] bg-[#242424] px-4 py-2 text-xs font-semibold uppercase tracking-[0.05em] text-[#F5F5F2] hover:border-[#3C3C3C]"
        >
          Open demo match
        </Link>
      </div>
    </div>
  );
}
