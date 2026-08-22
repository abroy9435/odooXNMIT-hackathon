import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  CalendarCheck,
  Clock3,
  FileText,
  IdCard,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LogoMark, Wordmark } from '@/components/brand/logo';

const FEATURES = [
  {
    icon: Clock3,
    title: 'Attendance that adds up',
    body: 'Check in and out in a click. Worked hours, overtime and payable days are computed from the record, not retyped into a spreadsheet.',
  },
  {
    icon: CalendarCheck,
    title: 'Time off without the chasing',
    body: 'Balances everyone can see, requests that count working days correctly, and approvals that update attendance the moment they land.',
  },
  {
    icon: Wallet,
    title: 'Salary that reconciles',
    body: 'Set one wage. Every component derives from it and totals back to it exactly — visible to admins, never to HR officers.',
  },
  {
    icon: IdCard,
    title: 'Identity built in',
    body: 'Employee IDs generate themselves from your company, the person and their joining year. No registry to maintain by hand.',
  },
  {
    icon: ShieldCheck,
    title: 'Roles that actually hold',
    body: 'Admin, HR and employee boundaries are enforced on the server for every request — not just hidden in the interface.',
  },
  {
    icon: FileText,
    title: 'Documents in one place',
    body: 'Contracts, certificates and ID proofs stored against the employee they belong to, with access rules per file.',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Register your company',
    body: 'Sign up once. Dayflow creates your company, your admin account and your leave policies.',
  },
  {
    step: '02',
    title: 'Invite your people',
    body: 'Add an email address. They join with Google, and land in your company already set up.',
  },
  {
    step: '03',
    title: 'Run the workday',
    body: 'Attendance, leave and payroll stay in step, because they read from the same records.',
  },
];

export function LandingPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Wordmark />
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to="/signin">Sign in</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/signup">Get started</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* ---------------------------------------------------------- hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 grid-backdrop" aria-hidden />
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[420px]"
          style={{ backgroundImage: 'var(--surface-glow)' }}
          aria-hidden
        />

        <div className="relative mx-auto max-w-4xl px-5 pb-20 pt-24 text-center sm:pt-32">
          <span className="animate-rise inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground shadow-card">
            <BadgeCheck className="h-3.5 w-3.5 text-primary" />
            Attendance, leave and payroll in one place
          </span>

          <h1
            className="animate-rise mt-7 text-balance text-5xl font-extrabold leading-[1.05] sm:text-6xl"
            style={{ animationDelay: '60ms' }}
          >
            Every workday,{' '}
            <span className="brand-text-gradient">perfectly aligned</span>
          </h1>

          <p
            className="animate-rise mx-auto mt-6 max-w-2xl text-pretty text-lg text-muted-foreground"
            style={{ animationDelay: '120ms' }}
          >
            Dayflow is the HR system for teams who are tired of reconciling three
            spreadsheets to answer one question. Onboarding, attendance, time off
            and salary — all reading from the same source.
          </p>

          <div
            className="animate-rise mt-9 flex flex-wrap items-center justify-center gap-3"
            style={{ animationDelay: '180ms' }}
          >
            <Button asChild size="lg">
              <Link to="/signup">
                Register your company
                <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/signin">I already have an account</Link>
            </Button>
          </div>

          <p
            className="animate-rise mt-4 text-xs text-muted-foreground"
            style={{ animationDelay: '220ms' }}
          >
            Employees don't sign up — your HR team invites them.
          </p>
        </div>

        <ProductPreview />
      </section>

      {/* ------------------------------------------------------ features */}
      <section className="mx-auto max-w-6xl px-5 py-24">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold sm:text-4xl">
            The whole employee record, joined up
          </h2>
          <p className="mt-4 text-muted-foreground">
            Each module writes to the same records, so a leave approval moves
            attendance and payable days without anyone re-entering it.
          </p>
        </div>

        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <div
              key={feature.title}
              className="group rounded-lg border border-border bg-card p-6 shadow-card transition-shadow hover:shadow-lift"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-[0.7rem] bg-accent text-accent-foreground transition-transform group-hover:scale-105">
                <feature.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-5 text-base font-semibold">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {feature.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* --------------------------------------------------- how it works */}
      <section className="border-y border-border bg-muted/40">
        <div className="mx-auto max-w-6xl px-5 py-24">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold sm:text-4xl">Running in three steps</h2>
          </div>

          <ol className="mt-14 grid gap-8 md:grid-cols-3">
            {STEPS.map((item) => (
              <li key={item.step} className="relative">
                <span className="font-display text-5xl font-extrabold text-primary/15">
                  {item.step}
                </span>
                <h3 className="mt-3 text-lg font-semibold">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {item.body}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------------------ cta */}
      <section className="mx-auto max-w-6xl px-5 py-24">
        <div className="brand-gradient relative overflow-hidden rounded-[1.25rem] px-8 py-16 text-center">
          <h2 className="text-3xl font-bold text-white sm:text-4xl">
            Start with your company today
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-white/85">
            Set it up in a minute. Invite your team when you're ready.
          </p>
          <Button asChild size="lg" variant="secondary" className="mt-8">
            <Link to="/signup">
              Register your company
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 sm:flex-row">
          <Wordmark />
          <p className="text-sm text-muted-foreground">
            Every workday, perfectly aligned.
          </p>
        </div>
      </footer>
    </div>
  );
}

/**
 * A static mock of the dashboard rather than a screenshot — it restyles with
 * the theme and never goes stale when the real UI changes.
 */
function ProductPreview() {
  return (
    <div className="relative mx-auto max-w-5xl px-5 pb-24">
      <div
        className="animate-rise overflow-hidden rounded-[1rem] border border-border bg-card shadow-lift"
        style={{ animationDelay: '280ms' }}
      >
        <div className="flex items-center gap-2 border-b border-border bg-muted/50 px-4 py-3">
          <LogoMark className="h-5 w-5" />
          <span className="text-xs font-medium text-muted-foreground">
            Employees · Attendance · Time Off
          </span>
          <span className="ml-auto flex items-center gap-1.5 rounded-full bg-success/12 px-2.5 py-1 text-[11px] font-medium text-success">
            <span className="h-1.5 w-1.5 rounded-full bg-success" />
            Checked in 09:12
          </span>
        </div>

        <div className="grid gap-4 p-5 sm:grid-cols-3">
          {[
            { name: 'Asha Rao', role: 'Product Designer', tone: 'success', label: 'Present' },
            { name: 'John Doe', role: 'Backend Engineer', tone: 'primary', label: 'On leave' },
            { name: 'Ravi Kumar', role: 'QA Engineer', tone: 'warning', label: 'Absent' },
          ].map((person) => (
            <div key={person.name} className="rounded-lg border border-border p-4">
              <div className="flex items-start justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
                  {person.name
                    .split(' ')
                    .map((part) => part[0])
                    .join('')}
                </div>
                <span
                  className={`h-2 w-2 rounded-full ${
                    person.tone === 'success'
                      ? 'bg-success'
                      : person.tone === 'primary'
                        ? 'bg-primary'
                        : 'bg-warning'
                  }`}
                />
              </div>
              <p className="mt-3 text-sm font-medium">{person.name}</p>
              <p className="text-xs text-muted-foreground">{person.role}</p>
              <p className="mt-2 text-[11px] text-muted-foreground">{person.label}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
