interface TeamCrestProps {
  code: string;
  color: string;
  size?: 'sm' | 'md';
}

export function TeamCrest({ code, color, size = 'md' }: TeamCrestProps) {
  const dimensions = size === 'sm' ? 'h-7 w-7 text-[10px]' : 'h-9 w-9 text-xs';
  return (
    <span
      className={`${dimensions} inline-flex shrink-0 items-center justify-center rounded-md font-bold tracking-wide text-white`}
      style={{ backgroundColor: color }}
      aria-hidden="true"
    >
      {code.slice(0, 3).toUpperCase()}
    </span>
  );
}
