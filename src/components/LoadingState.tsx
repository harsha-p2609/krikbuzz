export function LoadingState({ label = 'Loading match data' }: { label?: string }) {
  return (
    <div className="space-y-3 py-6" role="status" aria-live="polite" aria-label={label}>
      <div className="h-32 w-full animate-pulse rounded-xl border border-[#2C2C2C] bg-[#1C1C1C]" />
      <div className="h-12 w-full animate-pulse rounded-lg border border-[#2C2C2C] bg-[#1C1C1C]" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="h-32 animate-pulse rounded-lg border border-[#2C2C2C] bg-[#1C1C1C]" />
        <div className="h-32 animate-pulse rounded-lg border border-[#2C2C2C] bg-[#1C1C1C]" />
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}
