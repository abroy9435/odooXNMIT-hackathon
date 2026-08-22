import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Wordmark } from '@/components/brand/logo';

/** Centred card on the brand wash — shared by sign in, sign up and change password. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-12">
      <div
        className="pointer-events-none absolute inset-0"
        style={{ backgroundImage: 'var(--surface-glow)' }}
        aria-hidden
      />
      <div className="pointer-events-none absolute inset-0 grid-backdrop" aria-hidden />

      <div className="relative w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Link to="/" className="rounded-lg">
            <Wordmark />
          </Link>
        </div>
        {children}
      </div>
    </div>
  );
}
