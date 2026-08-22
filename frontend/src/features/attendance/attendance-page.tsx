import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { api } from '@/lib/api';
import {
  cn,
  currentMonthKey,
  formatDate,
  formatTime,
  initials,
  monthLabel,
  shiftDay,
  shiftMonth,
  todayKey,
} from '@/lib/utils';
import { useAuth } from '@/features/auth/auth-context';
import type {
  AttendanceStatus,
  DayAttendance,
  MonthlyAttendance,
} from '@/types/api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PageHeader } from '@/components/common/page-header';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/common/states';

const STATUS_STYLE: Record<AttendanceStatus, { label: string; variant: 'success' | 'warning' | 'destructive' | 'default' }> = {
  PRESENT: { label: 'Present', variant: 'success' },
  HALF_DAY: { label: 'Half day', variant: 'warning' },
  ABSENT: { label: 'Absent', variant: 'destructive' },
  LEAVE: { label: 'Leave', variant: 'default' },
};

function StatusBadge({ status }: { status: AttendanceStatus }) {
  const meta = STATUS_STYLE[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}

export function AttendancePage() {
  const { canManage } = useAuth();

  return (
    <>
      <PageHeader
        title="Attendance"
        description="Check-in records, worked hours and payable days."
      />

      {canManage ? (
        <Tabs defaultValue="me">
          <TabsList>
            <TabsTrigger value="me">My attendance</TabsTrigger>
            <TabsTrigger value="team">Everyone</TabsTrigger>
          </TabsList>

          <TabsContent value="me">
            <MyAttendance />
          </TabsContent>

          <TabsContent value="team">
            <TeamAttendance />
          </TabsContent>
        </Tabs>
      ) : (
        <MyAttendance />
      )}
    </>
  );
}

/** Employee view — one month of their own records, day by day. */
function MyAttendance() {
  const [month, setMonth] = useState(currentMonthKey());

  const { data, isPending, error } = useQuery({
    queryKey: ['attendance', 'me', month],
    queryFn: () => api.get<MonthlyAttendance>('/attendance/me', { month }),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button variant="outline" size="icon" onClick={() => setMonth(shiftMonth(month, -1))}>
          <ChevronLeft />
          <span className="sr-only">Previous month</span>
        </Button>
        <span className="min-w-44 text-center text-sm font-medium">{monthLabel(month)}</span>
        <Button
          variant="outline"
          size="icon"
          onClick={() => setMonth(shiftMonth(month, 1))}
          disabled={month >= currentMonthKey()}
        >
          <ChevronRight />
          <span className="sr-only">Next month</span>
        </Button>
      </div>

      {error ? <ErrorState error={error} /> : null}

      {data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SummaryTile label="Days present" value={data.summary.daysPresent} />
          <SummaryTile label="Leaves taken" value={data.summary.leavesCount} />
          <SummaryTile label="Total working days" value={data.summary.totalWorkingDays} />
          <SummaryTile
            label="Payable days"
            value={data.summary.payableDays}
            hint="Unpaid leave and absences reduce this"
            highlight
          />
        </div>
      ) : null}

      <Card>
        <CardContent className="p-0">
          {isPending ? (
            <div className="p-6">
              <TableSkeleton />
            </div>
          ) : data && data.data.length === 0 ? (
            <EmptyState
              icon={<CalendarDays className="h-10 w-10" />}
              title="No attendance this month"
              description="Records appear here once you check in."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Check In</TableHead>
                  <TableHead>Check Out</TableHead>
                  <TableHead>Work Hours</TableHead>
                  <TableHead>Extra hours</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.data.map((row) => (
                  <TableRow key={row.date} className={rowTint(row.status)}>
                    <TableCell className="whitespace-nowrap font-medium">
                      {formatDate(row.date)}
                    </TableCell>
                    <TableCell className="tabular-nums">{formatTime(row.checkIn)}</TableCell>
                    <TableCell className="tabular-nums">{formatTime(row.checkOut)}</TableCell>
                    <TableCell className="tabular-nums">{row.workHours}</TableCell>
                    <TableCell className="tabular-nums">{row.extraHours}</TableCell>
                    <TableCell>
                      <StatusBadge status={row.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/** Admin and HR view — every employee on a single date. */
function TeamAttendance() {
  const [date, setDate] = useState(todayKey());
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const { data, isPending, error } = useQuery({
    queryKey: ['attendance', 'day', date, debouncedSearch],
    queryFn: () =>
      api.get<DayAttendance>('/attendance', { date, search: debouncedSearch, limit: 100 }),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => setDate(shiftDay(date, -1))}>
            <ChevronLeft />
            <span className="sr-only">Previous day</span>
          </Button>
          <Input
            type="date"
            value={date}
            max={todayKey()}
            onChange={(event) => setDate(event.target.value)}
            className="w-44"
            aria-label="Attendance date"
          />
          <Button
            variant="outline"
            size="icon"
            onClick={() => setDate(shiftDay(date, 1))}
            disabled={date >= todayKey()}
          >
            <ChevronRight />
            <span className="sr-only">Next day</span>
          </Button>
        </div>

        <div className="relative ml-auto w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search employees"
            className="pl-9"
            aria-label="Search employees"
          />
        </div>
      </div>

      {error ? <ErrorState error={error} /> : null}

      <Card>
        <CardContent className="p-0">
          {isPending ? (
            <div className="p-6">
              <TableSkeleton columns={6} />
            </div>
          ) : data && data.data.length === 0 ? (
            <EmptyState title="No employees match" description="Try a different search." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Check In</TableHead>
                  <TableHead>Check Out</TableHead>
                  <TableHead>Work Hours</TableHead>
                  <TableHead>Extra hours</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.data.map((row) => (
                  <TableRow key={row.employee.id} className={rowTint(row.status)}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="h-8 w-8">
                          {row.employee.avatarUrl ? (
                            <AvatarImage src={row.employee.avatarUrl} alt="" />
                          ) : null}
                          <AvatarFallback className="text-xs">
                            {initials(row.employee.firstName, row.employee.lastName)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate font-medium">
                            {row.employee.firstName} {row.employee.lastName}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {row.employee.jobPosition ?? '—'}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="tabular-nums">{formatTime(row.checkIn)}</TableCell>
                    <TableCell className="tabular-nums">{formatTime(row.checkOut)}</TableCell>
                    <TableCell className="tabular-nums">{row.workHours}</TableCell>
                    <TableCell className="tabular-nums">{row.extraHours}</TableCell>
                    <TableCell>
                      <StatusBadge status={row.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function SummaryTile({
  label,
  value,
  hint,
  highlight,
}: {
  label: string;
  value: number;
  hint?: string;
  highlight?: boolean;
}) {
  return (
    <Card className={cn(highlight && 'border-primary/40 bg-accent/40')}>
      <CardContent className="p-5">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
        {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  );
}

/** Subtle row tint by status — the badge carries the actual meaning. */
function rowTint(status: AttendanceStatus): string {
  switch (status) {
    case 'ABSENT':
      return 'bg-destructive/5';
    case 'HALF_DAY':
      return 'bg-warning/5';
    case 'LEAVE':
      return 'bg-primary/5';
    default:
      return '';
  }
}
