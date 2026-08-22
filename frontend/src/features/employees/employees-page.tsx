import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { fullName, initials } from '@/lib/utils';
import { useAuth } from '@/features/auth/auth-context';
import type { EmployeeCard, Paginated } from '@/types/api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/common/page-header';
import { StatusDot, statusLabel } from '@/components/common/status-dot';
import { CardGridSkeleton, EmptyState, ErrorState } from '@/components/common/states';

export function EmployeesPage() {
  const { canManage } = useAuth();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Debounced so typing does not fire a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const { data, isPending, error } = useQuery({
    queryKey: ['employees', 'list', debouncedSearch],
    queryFn: () =>
      api.get<Paginated<EmployeeCard>>('/employees', { search: debouncedSearch, limit: 60 }),
  });

  return (
    <>
      <PageHeader
        title="Employees"
        description="Everyone in your company, with today's status at a glance."
        actions={
          canManage ? (
            <Button asChild>
              <Link to="/employees/new">
                <Plus />
                New
              </Link>
            </Button>
          ) : null
        }
      />

      <div className="relative mb-6 max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by name, ID or role"
          className="pl-9"
          aria-label="Search employees"
        />
      </div>

      {error ? <ErrorState error={error} /> : null}

      {isPending ? <CardGridSkeleton /> : null}

      {data && data.data.length === 0 ? (
        <EmptyState
          icon={<Users className="h-10 w-10" />}
          title={debouncedSearch ? 'No matching employees' : 'No employees yet'}
          description={
            debouncedSearch
              ? 'Try a different name, Login ID or job title.'
              : 'Add your first employee and Dayflow will generate their Login ID and password.'
          }
          action={
            canManage && !debouncedSearch ? (
              <Button asChild>
                <Link to="/employees/new">
                  <Plus />
                  Add an employee
                </Link>
              </Button>
            ) : null
          }
        />
      ) : null}

      {data && data.data.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.data.map((employee) => (
            <Card
              key={employee.id}
              role="button"
              tabIndex={0}
              onClick={() => navigate(`/employees/${employee.id}`)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  navigate(`/employees/${employee.id}`);
                }
              }}
              className="cursor-pointer p-4 transition-shadow hover:shadow-md focus-visible:shadow-md"
            >
              <div className="flex items-start gap-3">
                <Avatar className="h-12 w-12">
                  {employee.avatarUrl ? <AvatarImage src={employee.avatarUrl} alt="" /> : null}
                  <AvatarFallback>
                    {initials(employee.firstName, employee.lastName)}
                  </AvatarFallback>
                </Avatar>

                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{fullName(employee)}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {employee.jobPosition ?? 'No job title'}
                  </p>
                  <p className="mt-1 truncate font-mono text-xs text-muted-foreground">
                    {employee.loginId}
                  </p>
                </div>

                {/* Top-right status indicator, per the wireframe. */}
                <StatusDot status={employee.todayStatus} className="mt-1 shrink-0" />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {employee.department ? (
                  <Badge variant="secondary">{employee.department.name}</Badge>
                ) : null}
                {employee.role !== 'EMPLOYEE' ? (
                  <Badge variant="default">{employee.role}</Badge>
                ) : null}
                <span className="ml-auto text-xs text-muted-foreground">
                  {statusLabel(employee.todayStatus)}
                </span>
              </div>
            </Card>
          ))}
        </div>
      ) : null}
    </>
  );
}
