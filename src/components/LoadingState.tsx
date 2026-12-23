export function LoadingState({ label = 'Loading match data' }: { label?: string }) {
  return (
    <div className="space-y-3 py-6" role="status" aria-live="polite" aria-label={label}>
      <div className="h-24 w-full animate-pulse rounded-lg bg-[#E4E7E1]" />
      <div className="h-12 w-full animate-pulse rounded-lg bg-[#E4E7E1]" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="h-28 animate-pulse rounded-lg bg-[#E4E7E1]" />
        <div className="h-28 animate-pulse rounded-lg bg-[#E4E7E1]" />
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}
