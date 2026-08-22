import type { ReactNode } from 'react';

/** Centred card on a subtle gradient — shared by sign in, sign up and change password. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-accent/40 to-background px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center justify-center gap-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-lg font-bold text-primary-foreground">
            D
          </span>
          <span className="text-lg font-semibold tracking-tight">Dayflow</span>
        </div>
        {children}
      </div>
    </div>
  );
}
