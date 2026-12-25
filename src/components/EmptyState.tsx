import type { ReactNode } from 'react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}

export function EmptyState({ title, description, action, icon }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#343434] bg-[#1C1C1C] px-6 py-10 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-[#2C2C2C] bg-[#242424] text-[#929292]">
        {icon || <Inbox className="h-5 w-5" aria-hidden="true" />}
      </div>
      <h3 className="text-sm font-semibold text-[#F5F5F2]">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-[#929292]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
