import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LogIn, LogOut, Settings, User } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { cn, formatMinutes, formatTime, initials } from '@/lib/utils';
import { useAuth } from '@/features/auth/auth-context';
import type { CurrentSession } from '@/types/api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const NAV_ITEMS = [
  { to: '/', label: 'Employees', end: true },
  { to: '/attendance', label: 'Attendance', end: false },
  { to: '/time-off', label: 'Time Off', end: false },
];

export function AppShell() {
  const { user, company, signOut, isAdmin } = useAuth();
  const navigate = useNavigate();

  if (!user) return null;

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
          <NavLink to="/" className="flex shrink-0 items-center gap-2">
            {company?.logoUrl ? (
              <img src={company.logoUrl} alt="" className="h-8 w-8 rounded-md object-cover" />
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground">
                {company?.code ?? 'DF'}
              </span>
            )}
            <span className="hidden text-sm font-semibold sm:block">
              {company?.name ?? 'Dayflow'}
            </span>
          </NavLink>

          <nav className="flex items-center gap-1" aria-label="Main">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-md px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-accent text-accent-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            <CheckInSystray />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="rounded-full ring-offset-background transition-opacity hover:opacity-80"
                  aria-label="Account menu"
                >
                  <Avatar>
                    {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt="" /> : null}
                    <AvatarFallback>{initials(user.firstName, user.lastName)}</AvatarFallback>
                  </Avatar>
                </button>
              </DropdownMenuTrigger>

              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <p className="text-sm font-medium">
                    {user.firstName} {user.lastName}
                  </p>
                  <p className="mt-0.5 font-mono text-xs font-normal text-muted-foreground">
                    {user.loginId}
                  </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />

                <DropdownMenuItem onSelect={() => navigate('/me')}>
                  <User />
                  My Profile
                </DropdownMenuItem>

                {isAdmin ? (
                  <DropdownMenuItem onSelect={() => navigate('/settings')}>
                    <Settings />
                    Settings
                  </DropdownMenuItem>
                ) : null}

                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    signOut();
                    navigate('/signin');
                  }}
                >
                  <LogOut />
                  Log Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}

/**
 * The check-in control from the wireframe. Shows "Check IN" when idle and
 * "Since HH:MM" with a check-out action once a session is open.
 */
function CheckInSystray() {
  const queryClient = useQueryClient();

  const { data: session } = useQuery({
    queryKey: ['attendance', 'current'],
    queryFn: () => api.get<CurrentSession>('/attendance/current'),
    // Keeps the elapsed time roughly honest without a per-second timer.
    refetchInterval: 60_000,
  });

  const mutation = useMutation({
    mutationFn: (action: 'check-in' | 'check-out') =>
      api.post<unknown>(`/attendance/${action}`),
    onSuccess: (_data, action) => {
      toast.success(action === 'check-in' ? 'Checked in' : 'Checked out');
      // The status dot on the dashboard and the attendance tables both derive
      // from this, so refresh everything attendance-shaped.
      void queryClient.invalidateQueries({ queryKey: ['attendance'] });
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : 'Could not update attendance');
    },
  });

  const checkedIn = session?.checkedIn ?? false;
  const completed = Boolean(session?.checkOut);

  if (completed) {
    return (
      <div className="hidden text-right text-xs text-muted-foreground sm:block">
        <p className="font-medium text-foreground">Done for today</p>
        <p>{formatMinutes(session?.workedMinutes ?? 0)} worked</p>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      {checkedIn ? (
        <div className="hidden text-right text-xs text-muted-foreground sm:block">
          <p className="font-medium text-foreground">Since {formatTime(session?.checkIn)}</p>
          <p>{formatMinutes(session?.workedMinutes ?? 0)} so far</p>
        </div>
      ) : null}

      <Button
        size="sm"
        variant={checkedIn ? 'outline' : 'default'}
        loading={mutation.isPending}
        onClick={() => mutation.mutate(checkedIn ? 'check-out' : 'check-in')}
      >
        {checkedIn ? <LogOut /> : <LogIn />}
        {checkedIn ? 'Check Out' : 'Check In'}
      </Button>
    </div>
  );
}
