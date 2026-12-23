export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="64" height="64" rx="14" fill="#111815" />
      <circle cx="32" cy="32" r="20" fill="#B91C1C" />
      <path
        d="M18 19c8 8 20 8 28 0"
        fill="none"
        stroke="#F6F7F5"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="3 3"
      />
      <path
        d="M18 45c8-8 20-8 28 0"
        fill="none"
        stroke="#F6F7F5"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="3 3"
      />
      <path
        d="M14 29c12 4 24 4 36 0"
        fill="none"
        stroke="#F6F7F5"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M14 35c12-4 24-4 36 0"
        fill="none"
        stroke="#F6F7F5"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
