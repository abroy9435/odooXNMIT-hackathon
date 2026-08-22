import { cn } from '@/lib/utils';

/**
 * The Dayflow mark: a sun arc over a flowing baseline — the workday rising and
 * the flow through it. Drawn inline rather than loaded as an asset so it
 * inherits currentColor and stays crisp at every size.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={cn('h-8 w-8', className)}
      role="img"
      aria-label="Dayflow"
    >
      <rect width="32" height="32" rx="9" className="fill-primary" />
      {/* Sun arc */}
      <path
        d="M9 18a7 7 0 0 1 14 0"
        stroke="currentColor"
        className="text-primary-foreground"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* Flow line */}
      <path
        d="M7 22.5c2.2 0 2.2 1.8 4.5 1.8s2.3-1.8 4.5-1.8 2.2 1.8 4.5 1.8 2.3-1.8 4.5-1.8"
        stroke="currentColor"
        className="text-primary-foreground/80"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <circle cx="16" cy="10.5" r="1.9" className="fill-brand-warm" />
    </svg>
  );
}

export function Wordmark({
  className,
  showMark = true,
}: {
  className?: string;
  showMark?: boolean;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      {showMark ? <LogoMark /> : null}
      <span className="font-display text-lg font-bold tracking-tight">Dayflow</span>
    </span>
  );
}
