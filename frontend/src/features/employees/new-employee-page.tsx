import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, Copy, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { todayKey } from '@/lib/utils';
import { useAuth } from '@/features/auth/auth-context';
import type { CreateEmployeeResponse, Department, EmployeeCard, Paginated } from '@/types/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PageHeader } from '@/components/common/page-header';

const NONE = '__none__';

export function NewEmployeePage() {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    role: 'EMPLOYEE',
    jobPosition: '',
    departmentId: NONE,
    managerId: NONE,
    workLocation: '',
    dateOfJoining: todayKey(),
    mobile: '',
    monthlyWage: '',
  });

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [credentials, setCredentials] = useState<CreateEmployeeResponse['credentials'] | null>(null);

  const { data: departments } = useQuery({
    queryKey: ['departments'],
    queryFn: () => api.get<Department[]>('/departments'),
  });

  const { data: employees } = useQuery({
    queryKey: ['employees', 'list', ''],
    queryFn: () => api.get<Paginated<EmployeeCard>>('/employees', { limit: 100 }),
  });

  const set = (field: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [field]: value }));

  const mutation = useMutation({
    mutationFn: () =>
      api.post<CreateEmployeeResponse>('/employees', {
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        role: form.role,
        jobPosition: form.jobPosition || undefined,
        departmentId: form.departmentId === NONE ? undefined : form.departmentId,
        managerId: form.managerId === NONE ? undefined : form.managerId,
        workLocation: form.workLocation || undefined,
        dateOfJoining: form.dateOfJoining,
        mobile: form.mobile || undefined,
        // Wage is Admin-only; sending it as HR would be rejected with 403.
        ...(isAdmin && form.monthlyWage ? { monthlyWage: form.monthlyWage } : {}),
      }),
    onSuccess: (response) => {
      setCredentials(response.credentials);
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        toast.error(error.message);
        if (error.details) {
          setFieldErrors(
            Object.fromEntries(error.details.map((detail) => [detail.path, detail.message])),
          );
        }
      } else {
        toast.error('Could not create the employee');
      }
    },
  });

  return (
    <>
      <PageHeader
        title="Onboard an employee"
        description="Dayflow generates their Login ID and a temporary password automatically."
      />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          setFieldErrors({});
          mutation.mutate();
        }}
        className="space-y-6"
        noValidate
      >
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base">Identity</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field
              id="firstName"
              label="First Name"
              value={form.firstName}
              onChange={(value) => set('firstName', value)}
              error={fieldErrors.firstName}
              required
              autoFocus
            />
            <Field
              id="lastName"
              label="Last Name"
              value={form.lastName}
              onChange={(value) => set('lastName', value)}
              error={fieldErrors.lastName}
            />
            <Field
              id="email"
              label="Work Email"
              type="email"
              value={form.email}
              onChange={(value) => set('email', value)}
              error={fieldErrors.email}
              required
            />
            <Field
              id="mobile"
              label="Mobile"
              value={form.mobile}
              onChange={(value) => set('mobile', value)}
              error={fieldErrors.mobile}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base">Role &amp; position</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="role">Access role</Label>
              <Select value={form.role} onValueChange={(value) => set('role', value)}>
                <SelectTrigger id="role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="EMPLOYEE">Employee</SelectItem>
                  <SelectItem value="HR">HR Officer</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                HR Officers can onboard and approve leave, but never see salaries.
              </p>
            </div>

            <Field
              id="jobPosition"
              label="Job Position"
              value={form.jobPosition}
              onChange={(value) => set('jobPosition', value)}
              error={fieldErrors.jobPosition}
            />

            <div className="space-y-2">
              <Label htmlFor="departmentId">Department</Label>
              <Select
                value={form.departmentId}
                onValueChange={(value) => set('departmentId', value)}
              >
                <SelectTrigger id="departmentId">
                  <SelectValue placeholder="Select a department" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>No department</SelectItem>
                  {departments?.map((department) => (
                    <SelectItem key={department.id} value={department.id}>
                      {department.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="managerId">Manager</Label>
              <Select value={form.managerId} onValueChange={(value) => set('managerId', value)}>
                <SelectTrigger id="managerId">
                  <SelectValue placeholder="Select a manager" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>No manager</SelectItem>
                  {employees?.data.map((employee) => (
                    <SelectItem key={employee.id} value={employee.id}>
                      {employee.firstName} {employee.lastName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Field
              id="workLocation"
              label="Work Location"
              value={form.workLocation}
              onChange={(value) => set('workLocation', value)}
              error={fieldErrors.workLocation}
            />

            <Field
              id="dateOfJoining"
              label="Date of Joining"
              type="date"
              value={form.dateOfJoining}
              onChange={(value) => set('dateOfJoining', value)}
              error={fieldErrors.dateOfJoining}
              hint="The Login ID embeds this year, so it cannot be changed later."
              required
            />
          </CardContent>
        </Card>

        {/* Hidden entirely for HR — the API rejects a wage from a non-Admin. */}
        {isAdmin ? (
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-base">Salary</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field
                id="monthlyWage"
                label="Month Wage"
                value={form.monthlyWage}
                onChange={(value) => set('monthlyWage', value.replace(/[^\d.]/g, ''))}
                error={fieldErrors.monthlyWage}
                hint="Optional now — components are computed from this. Minimum ₹24,997."
              />
            </CardContent>
          </Card>
        ) : null}

        <div className="flex gap-3">
          <Button type="submit" loading={mutation.isPending}>
            <UserPlus />
            Create employee
          </Button>
          <Button type="button" variant="ghost" onClick={() => navigate('/')}>
            Cancel
          </Button>
        </div>
      </form>

      <CredentialsDialog
        credentials={credentials}
        onClose={() => {
          setCredentials(null);
          navigate('/');
        }}
      />
    </>
  );
}

/**
 * The temporary password exists in readable form exactly once. The dialog says
 * so plainly, because there is no way to recover it afterwards.
 */
function CredentialsDialog({
  credentials,
  onClose,
}: {
  credentials: CreateEmployeeResponse['credentials'] | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function copyBoth() {
    if (!credentials) return;
    await navigator.clipboard.writeText(
      `Login ID: ${credentials.loginId}\nTemporary password: ${credentials.temporaryPassword}`,
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Dialog open={Boolean(credentials)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Employee created</DialogTitle>
          <DialogDescription>
            Hand these credentials over now. They will be asked to set their own password on
            first sign-in.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 rounded-lg border border-border bg-muted/50 p-4">
          <div>
            <p className="text-xs text-muted-foreground">Login ID</p>
            <p className="font-mono text-sm font-medium">{credentials?.loginId}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Temporary password</p>
            <p className="font-mono text-sm font-medium">{credentials?.temporaryPassword}</p>
          </div>
        </div>

        <div className="flex gap-3 rounded-md border border-warning/40 bg-warning/10 p-3 text-xs">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <p>
            This password is shown only once and cannot be retrieved again. If it is lost, an
            Admin has to reset it.
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={copyBoth}>
            {copied ? <Check /> : <Copy />}
            {copied ? 'Copied' : 'Copy both'}
          </Button>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  type = 'text',
  required,
  autoFocus,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  type?: string;
  required?: boolean;
  autoFocus?: boolean;
}) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        required={required}
        autoFocus={autoFocus}
      />
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
