interface TeamCrestProps {
  code: string;
  color: string;
  size?: 'sm' | 'md';
}

export function TeamCrest({ code, color, size = 'md' }: TeamCrestProps) {
  const dimensions = size === 'sm' ? 'h-8 w-8 text-[10px]' : 'h-11 w-11 text-xs';
  // Keep crests refined and matte on dark broadcast surfaces.
  const displayAccent = color.toLowerCase() === '#1d4ed8' ? '#2B2B2B' : color;
  return (
    <span
      className={`${dimensions} inline-flex shrink-0 items-center justify-center rounded-md border border-white/15 font-bold tracking-[0.06em] text-[#F5F5F2]`}
      style={{ backgroundColor: displayAccent }}
      aria-hidden="true"
    >
      {code.slice(0, 3).toUpperCase()}
    </span>
  );
}
