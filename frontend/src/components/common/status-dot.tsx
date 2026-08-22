import { Plane } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { TodayStatus } from '@/types/api';

const STATUS_META: Record<TodayStatus, { label: string; dot: string }> = {
  PRESENT: { label: 'Present in office', dot: 'bg-success' },
  ON_LEAVE: { label: 'On leave', dot: '' },
  ABSENT: { label: 'Absent', dot: 'bg-warning' },
};

/**
 * The dashboard card indicator. Status is never colour-only — every dot
 * carries a title and screen-reader label, so it still reads correctly
 * without colour vision.
 */
export function StatusDot({ status, className }: { status: TodayStatus; className?: string }) {
  const meta = STATUS_META[status];

  if (status === 'ON_LEAVE') {
    return (
      <span className={cn('inline-flex items-center text-primary', className)} title={meta.label}>
        <Plane className="h-4 w-4" aria-hidden />
        <span className="sr-only">{meta.label}</span>
      </span>
    );
  }

  return (
    <span className={cn('inline-flex items-center', className)} title={meta.label}>
      <span className={cn('block h-2.5 w-2.5 rounded-full', meta.dot)} aria-hidden />
      <span className="sr-only">{meta.label}</span>
    </span>
  );
}

export function statusLabel(status: TodayStatus): string {
  return STATUS_META[status].label;
}
