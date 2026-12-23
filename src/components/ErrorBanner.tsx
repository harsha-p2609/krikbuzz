import { AlertCircle } from 'lucide-react';

interface ErrorBannerProps {
  message: string;
  onRetry?: () => void;
  tone?: 'error' | 'warning';
}

export function ErrorBanner({ message, onRetry, tone = 'error' }: ErrorBannerProps) {
  const styles =
    tone === 'warning'
      ? 'border-amber-300 bg-amber-50 text-amber-950'
      : 'border-red-200 bg-red-50 text-red-900';

  return (
    <div
      className={`flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${styles}`}
      role="alert"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded-md border border-current/25 px-2.5 py-1 text-xs font-medium hover:bg-black/5 cursor-pointer"
        >
          Retry
        </button>
      )}
    </div>
  );
}
