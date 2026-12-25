import { AlertCircle } from 'lucide-react';

interface ErrorBannerProps {
  message: string;
  onRetry?: () => void;
  tone?: 'error' | 'warning';
}

export function ErrorBanner({ message, onRetry, tone = 'error' }: ErrorBannerProps) {
  const styles =
    tone === 'warning'
      ? 'border-[#593221] bg-[#281B15] text-[#F5F5F2]'
      : 'border-[#5C2323] bg-[#2A1414] text-[#F5F5F2]';

  const iconColor = tone === 'warning' ? 'text-[#FF7939]' : 'text-[#EF4444]';

  return (
    <div
      className={`flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${styles}`}
      role="alert"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded-md border border-[#3C3C3C] bg-[#1C1C1C] px-2.5 py-1 text-xs font-medium text-[#F5F5F2] transition-colors hover:bg-[#242424] cursor-pointer"
        >
          Retry
        </button>
      )}
    </div>
  );
}
