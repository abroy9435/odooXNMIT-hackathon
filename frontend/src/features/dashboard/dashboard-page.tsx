import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Clock3,
  Inbox,
  LogIn,
  Plane,
  User,
  Users,
} from 'lucide-react';
import { api } from '@/lib/api';
import { cn, currentMonthKey, formatDate, formatMinutes, formatTime, initials } from '@/lib/utils';
import { useAuth } from '@/features/auth/auth-context';
import type {
  CurrentSession,
  EmployeeCard,
  LeaveBalance,
  LeaveRequest,
  MonthlyAttendance,
  Paginated,
} from '@/types/api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * The landing screen after sign-in, per SRS 3.2. Employees get quick access
 * plus their own status; Admin and HR additionally get the approval queue and
 * a read on who is in today.
 *
 * Everything here is assembled from existing endpoints — no dashboard-specific
 * API was needed.
 */
export function DashboardPage() {
  const { user, canManage } = useAuth();
  const month = currentMonthKey();

  const { data: session } = useQuery({
    queryKey: ['attendance', 'current'],
    queryFn: () => api.get<CurrentSession>('/attendance/current'),
  });

  const { data: attendance } = useQuery({
    queryKey: ['attendance', 'me', month],
    queryFn: () => api.get<MonthlyAttendance>('/attendance/me', { month }),
  });

  const { data: balances } = useQuery({
    queryKey: ['leave', 'balances'],
    queryFn: () => api.get<LeaveBalance[]>('/leave/balances'),
  });

  const { data: requests, isPending: requestsLoading } = useQuery({
    queryKey: ['leave', 'requests'],
    queryFn: () => api.get<Paginated<LeaveRequest>>('/leave/requests', { limit: 50 }),
  });

  const { data: employees, isPending: employeesLoading } = useQuery({
    queryKey: ['employees', 'dashboard-roster'],
    queryFn: () => api.get<Paginated<EmployeeCard>>('/employees', { limit: 100 }),
  });

  const pending = requests?.data.filter((r) => r.status === 'PENDING') ?? [];
  const myRecent = requests?.data.slice(0, 4) ?? [];

  const present = employees?.data.filter((e) => e.todayStatus === 'PRESENT').length ?? 0;
  const onLeave = employees?.data.filter((e) => e.todayStatus === 'ON_LEAVE').length ?? 0;
  const headcount = employees?.meta.total ?? 0;

  return (
    <div className="space-y-8">
      {/* -------------------------------------------------------- greeting */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{greeting()}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">
            {user?.firstName}
          </h1>
        </div>

        <SessionPill session={session} />
      </div>

      {/* ---------------------------------------------- manager action row */}
      {canManage ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            icon={Inbox}
            label="Awaiting your approval"
            value={pending.length}
            loading={requestsLoading}
            tone={pending.length > 0 ? 'warning' : 'default'}
            href="/time-off"
            hint={pending.length > 0 ? 'Needs attention' : 'All clear'}
          />
          <StatCard
            icon={CheckCircle2}
            label="In office today"
            value={present}
            loading={employeesLoading}
            tone="success"
          />
          <StatCard
            icon={Users}
            label="Total employees"
            value={headcount}
            loading={employeesLoading}
            href="/employees"
          />
        </div>
      ) : null}

      {/* ---------------------------------------------------- quick access */}
      <section>
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Quick access
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <QuickCard
            to="/me"
            icon={User}
            title="My Profile"
            body="Personal details, bank and skills"
          />
          <QuickCard
            to="/attendance"
            icon={Clock3}
            title="Attendance"
            body="Your month, hours and payable days"
          />
          <QuickCard
            to="/time-off"
            icon={CalendarCheck}
            title="Time Off"
            body="Balances and requests"
          />
          <QuickCard
            to="/employees"
            icon={Users}
            title="Employees"
            body="Everyone in the company"
          />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* ------------------------------------------------ this month */}
        <Card className="lg:col-span-2">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">This month</h2>
              <Button asChild variant="ghost" size="sm">
                <Link to="/attendance">
                  View all
                  <ArrowRight />
                </Link>
              </Button>
            </div>

            {attendance ? (
              <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Metric label="Days present" value={attendance.summary.daysPresent} />
                <Metric label="Leaves taken" value={attendance.summary.leavesCount} />
                <Metric label="Working days" value={attendance.summary.totalWorkingDays} />
                <Metric
                  label="Payable days"
                  value={attendance.summary.payableDays}
                  highlight
                />
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-16" />
                ))}
              </div>
            )}

            <div className="mt-6 border-t border-border pt-5">
              <h3 className="text-sm font-medium">Recent time off</h3>

              {myRecent.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">
                  No requests yet. Your time off will appear here.
                </p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {myRecent.map((request) => (
                    <li key={request.id} className="flex items-center gap-3 text-sm">
                      <Avatar className="h-7 w-7">
                        {request.employee.avatarUrl ? (
                          <AvatarImage src={request.employee.avatarUrl} alt="" />
                        ) : null}
                        <AvatarFallback className="text-[10px]">
                          {initials(request.employee.firstName, request.employee.lastName)}
                        </AvatarFallback>
                      </Avatar>

                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-medium">{request.leaveType.name}</span>
                        <span className="text-muted-foreground">
                          {' · '}
                          {formatDate(request.startDate)} — {formatDate(request.endDate)}
                        </span>
                      </span>

                      <StatusBadge status={request.status} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>

        {/* --------------------------------------------------- balances */}
        <Card>
          <CardContent className="p-6">
            <h2 className="text-base font-semibold">Leave balance</h2>

            {balances ? (
              <ul className="mt-5 space-y-4">
                {balances.map((balance) => (
                  <li key={balance.leaveType.id}>
                    <div className="flex items-baseline justify-between">
                      <span className="text-sm">{balance.leaveType.name}</span>
                      <span className="font-display text-lg font-bold">
                        {balance.unlimited ? '∞' : balance.availableDays}
                      </span>
                    </div>

                    {!balance.unlimited && balance.allocatedDays ? (
                      <div
                        className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
                        role="img"
                        aria-label={`${balance.usedDays} of ${balance.allocatedDays} days used`}
                      >
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{
                            width: `${Math.min(100, (Number(balance.usedDays) / Number(balance.allocatedDays)) * 100)}%`,
                          }}
                        />
                      </div>
                    ) : null}

                    <p className="mt-1.5 text-xs text-muted-foreground">
                      {balance.unlimited
                        ? `${balance.usedDays} days taken`
                        : `${balance.usedDays} of ${balance.allocatedDays} used`}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-5 space-y-4">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-14" />
                ))}
              </div>
            )}

            <Button asChild className="mt-6 w-full" variant="outline">
              <Link to="/time-off">Request time off</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* ------------------------------------------- approval queue (mgr) */}
      {canManage && pending.length > 0 ? (
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">
                Pending approvals
                <Badge variant="warning" className="ml-2">
                  {pending.length}
                </Badge>
              </h2>
              <Button asChild variant="ghost" size="sm">
                <Link to="/time-off">
                  Review all
                  <ArrowRight />
                </Link>
              </Button>
            </div>

            <ul className="mt-4 divide-y divide-border">
              {pending.slice(0, 5).map((request) => (
                <li key={request.id} className="flex items-center gap-3 py-3 text-sm">
                  <Avatar className="h-8 w-8">
                    {request.employee.avatarUrl ? (
                      <AvatarImage src={request.employee.avatarUrl} alt="" />
                    ) : null}
                    <AvatarFallback className="text-[10px]">
                      {initials(request.employee.firstName, request.employee.lastName)}
                    </AvatarFallback>
                  </Avatar>

                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {request.employee.firstName} {request.employee.lastName}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {request.leaveType.name} · {request.days} day
                      {request.days === '1.0' ? '' : 's'} ·{' '}
                      {formatDate(request.startDate)}
                    </p>
                  </div>

                  <Button asChild size="sm" variant="outline">
                    <Link to="/time-off">Review</Link>
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {canManage && onLeave > 0 ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Plane className="h-4 w-4 text-primary" />
          {onLeave} {onLeave === 1 ? 'person is' : 'people are'} on approved leave today.
        </p>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------ pieces

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function SessionPill({ session }: { session?: CurrentSession }) {
  if (!session) return null;

  if (session.checkOut) {
    return (
      <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-2 text-sm">
        <CheckCircle2 className="h-4 w-4 text-success" />
        Done for today · {formatMinutes(session.workedMinutes)} worked
      </span>
    );
  }

  if (session.checkedIn) {
    return (
      <span className="inline-flex items-center gap-2 rounded-full border border-success/30 bg-success/10 px-3.5 py-2 text-sm text-success">
        <span className="h-2 w-2 rounded-full bg-success" />
        Checked in since {formatTime(session.checkIn)}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-2 text-sm text-muted-foreground">
      <LogIn className="h-4 w-4" />
      Not checked in yet
    </span>
  );
}

function QuickCard({
  to,
  icon: Icon,
  title,
  body,
}: {
  to: string;
  icon: typeof User;
  title: string;
  body: string;
}) {
  return (
    <Link
      to={to}
      className="group rounded-lg border border-border bg-card p-5 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lift"
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-[0.6rem] bg-accent text-accent-foreground">
        <Icon className="h-5 w-5" />
      </div>
      <p className="mt-4 font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
      <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100">
        Open <ArrowRight className="h-3.5 w-3.5" />
      </span>
    </Link>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  tone = 'default',
  href,
  hint,
  loading,
}: {
  icon: typeof Users;
  label: string;
  value: number;
  tone?: 'default' | 'success' | 'warning';
  href?: string;
  hint?: string;
  loading?: boolean;
}) {
  const content = (
    <Card
      className={cn(
        'transition-shadow',
        href && 'hover:shadow-lift',
        tone === 'warning' && value > 0 && 'border-warning/40 bg-warning/5',
      )}
    >
      <CardContent className="flex items-center gap-4 p-5">
        <div
          className={cn(
            'flex h-11 w-11 items-center justify-center rounded-[0.7rem]',
            tone === 'success' && 'bg-success/12 text-success',
            tone === 'warning' && 'bg-warning/15 text-warning',
            tone === 'default' && 'bg-accent text-accent-foreground',
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
        <div>
          {/* A zero while loading reads as a real figure, so hold a skeleton
              until the number is actually known. */}
          {loading ? (
            <Skeleton className="h-8 w-10" />
          ) : (
            <p className="font-display text-2xl font-bold tabular-nums">{value}</p>
          )}
          <p className="text-sm text-muted-foreground">{label}</p>
          {hint && !loading ? (
            <p className="text-xs text-muted-foreground/80">{hint}</p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );

  return href ? <Link to={href}>{content}</Link> : content;
}

function Metric({
  label,
  value,
  highlight,
}: {
  label: string;
  value: number;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        'rounded-lg border border-border p-4',
        highlight && 'border-primary/30 bg-accent/40',
      )}
    >
      <p className="font-display text-2xl font-bold tabular-nums">{value}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: LeaveRequest['status'] }) {
  const variant =
    status === 'APPROVED'
      ? 'success'
      : status === 'PENDING'
        ? 'warning'
        : status === 'REJECTED'
          ? 'destructive'
          : 'secondary';

  return (
    <Badge variant={variant}>
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </Badge>
  );
}
