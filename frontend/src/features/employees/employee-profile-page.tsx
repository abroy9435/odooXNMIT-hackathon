import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Save, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { formatDate, fullName, initials } from '@/lib/utils';
import { useAuth } from '@/features/auth/auth-context';
import { SalaryTab } from '@/features/payroll/salary-tab';
import type { EmployeeDetail, Skill } from '@/types/api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { ErrorState } from '@/components/common/states';

/**
 * One component serves both entry points from the wireframe: opening a card
 * from the dashboard (read-only) and "My Profile" (editable where permitted).
 * `mode` decides which.
 */
export function EmployeeProfilePage({ mode }: { mode: 'view' | 'self' }) {
  const params = useParams<{ id: string }>();
  const { user } = useAuth();

  const employeeId = mode === 'self' ? user?.employeeId : params.id;

  const { data, isPending, error } = useQuery({
    queryKey: ['employees', employeeId],
    queryFn: () => api.get<EmployeeDetail>(`/employees/${employeeId}`),
    enabled: Boolean(employeeId),
  });

  if (isPending) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (error) return <ErrorState error={error} />;
  if (!data) return null;

  // Editing is only offered on My Profile. Opening a card from the dashboard
  // is view-only, exactly as the wireframe specifies.
  const editable = mode === 'self' && data.canEdit;

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-5 p-6">
          <Avatar className="h-20 w-20">
            {data.avatarUrl ? <AvatarImage src={data.avatarUrl} alt="" /> : null}
            <AvatarFallback className="text-xl">
              {initials(data.firstName, data.lastName)}
            </AvatarFallback>
          </Avatar>

          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight">{fullName(data)}</h1>
            <p className="text-muted-foreground">{data.jobPosition ?? 'No job title'}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="font-mono">
                {data.user.loginId}
              </Badge>
              {data.department ? <Badge variant="outline">{data.department.name}</Badge> : null}
              {data.user.role !== 'EMPLOYEE' ? <Badge>{data.user.role}</Badge> : null}
              {!data.user.isActive ? <Badge variant="destructive">Deactivated</Badge> : null}
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="resume">
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="resume">Resume</TabsTrigger>
          <TabsTrigger value="private">Private Info</TabsTrigger>
          {/* Not rendered at all for HR — hiding is not the control, but there
              is no reason to show a tab the API will refuse. */}
          {data.canSeeSalary ? <TabsTrigger value="salary">Salary Info</TabsTrigger> : null}
          {editable ? <TabsTrigger value="security">Security</TabsTrigger> : null}
        </TabsList>

        <TabsContent value="resume">
          <ResumeTab employee={data} editable={editable} />
        </TabsContent>

        <TabsContent value="private">
          <PrivateInfoTab employee={data} editable={editable} />
        </TabsContent>

        {data.canSeeSalary ? (
          <TabsContent value="salary">
            <SalaryTab employeeId={data.id} />
          </TabsContent>
        ) : null}

        {editable ? (
          <TabsContent value="security">
            <SecurityTab />
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  );
}

// ------------------------------------------------------------------ resume

function ResumeTab({ employee, editable }: { employee: EmployeeDetail; editable: boolean }) {
  const queryClient = useQueryClient();
  const [aboutJob, setAboutJob] = useState(employee.aboutJob ?? '');
  const [aboutHobbies, setAboutHobbies] = useState(employee.aboutHobbies ?? '');

  const mutation = useMutation({
    mutationFn: () =>
      api.patch(`/employees/${employee.id}`, { aboutJob, aboutHobbies }),
    onSuccess: () => {
      toast.success('Profile updated');
      void queryClient.invalidateQueries({ queryKey: ['employees', employee.id] });
    },
    onError: (error) =>
      toast.error(error instanceof ApiError ? error.message : 'Could not save'),
  });

  const dirty =
    aboutJob !== (employee.aboutJob ?? '') || aboutHobbies !== (employee.aboutHobbies ?? '');

  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Contact</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <ReadField label="Login ID" value={employee.user.loginId} mono />
            <ReadField label="Email" value={employee.user.email} />
            <ReadField label="Mobile" value={employee.mobile} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Position</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <ReadField label="Job Position" value={employee.jobPosition} />
            <ReadField label="Department" value={employee.department?.name} />
            <ReadField
              label="Manager"
              value={employee.manager ? fullName(employee.manager) : null}
            />
            <ReadField label="Location" value={employee.workLocation} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">What I love about my job</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {editable ? (
            <Textarea
              value={aboutJob}
              onChange={(event) => setAboutJob(event.target.value)}
              placeholder="Tell your colleagues what you enjoy about your work."
              rows={4}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              {employee.aboutJob || 'Nothing added yet.'}
            </p>
          )}
        </CardContent>

        <CardHeader className="pb-3 pt-0">
          <CardTitle className="text-base">My interests and hobbies</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {editable ? (
            <Textarea
              value={aboutHobbies}
              onChange={(event) => setAboutHobbies(event.target.value)}
              placeholder="What do you get up to outside work?"
              rows={4}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              {employee.aboutHobbies || 'Nothing added yet.'}
            </p>
          )}

          {editable ? (
            <Button
              onClick={() => mutation.mutate()}
              loading={mutation.isPending}
              disabled={!dirty}
            >
              <Save />
              Save
            </Button>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <SkillsCard
          employee={employee}
          editable={editable}
          kind="SKILL"
          title="Skills"
        />
        <SkillsCard
          employee={employee}
          editable={editable}
          kind="CERTIFICATION"
          title="Certifications"
        />
      </div>
    </div>
  );
}

function SkillsCard({
  employee,
  editable,
  kind,
  title,
}: {
  employee: EmployeeDetail;
  editable: boolean;
  kind: Skill['kind'];
  title: string;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');

  const items = employee.skills.filter((skill) => skill.kind === kind);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['employees', employee.id] });

  const addMutation = useMutation({
    mutationFn: () => api.post(`/employees/${employee.id}/skills`, { name, kind }),
    onSuccess: () => {
      setName('');
      void invalidate();
    },
    onError: (error) =>
      toast.error(error instanceof ApiError ? error.message : 'Could not add'),
  });

  const removeMutation = useMutation({
    mutationFn: (skillId: string) =>
      api.delete(`/employees/${employee.id}/skills/${skillId}`),
    onSuccess: invalidate,
  });

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing added yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {items.map((skill) => (
              <Badge key={skill.id} variant="secondary" className="py-1 pr-1.5">
                {skill.name}
                {editable ? (
                  <button
                    type="button"
                    onClick={() => removeMutation.mutate(skill.id)}
                    className="ml-1 rounded-full p-0.5 hover:bg-background"
                    aria-label={`Remove ${skill.name}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                ) : null}
              </Badge>
            ))}
          </div>
        )}

        {editable ? (
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (name.trim()) addMutation.mutate();
            }}
          >
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={kind === 'SKILL' ? 'e.g. TypeScript' : 'e.g. AWS Certified'}
              aria-label={`Add ${title.toLowerCase()}`}
            />
            <Button type="submit" variant="outline" size="icon" loading={addMutation.isPending}>
              <Plus />
            </Button>
          </form>
        ) : null}
      </CardContent>
    </Card>
  );
}

// ------------------------------------------------------------------ private

function PrivateInfoTab({
  employee,
  editable,
}: {
  employee: EmployeeDetail;
  editable: boolean;
}) {
  const queryClient = useQueryClient();
  const [mobile, setMobile] = useState(employee.mobile ?? '');
  const [residingAddress, setResidingAddress] = useState(employee.residingAddress ?? '');

  const mutation = useMutation({
    mutationFn: () => api.patch(`/employees/${employee.id}`, { mobile, residingAddress }),
    onSuccess: () => {
      toast.success('Details updated');
      void queryClient.invalidateQueries({ queryKey: ['employees', employee.id] });
    },
    onError: (error) =>
      toast.error(error instanceof ApiError ? error.message : 'Could not save'),
  });

  const dirty =
    mobile !== (employee.mobile ?? '') || residingAddress !== (employee.residingAddress ?? '');

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Personal</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <ReadField label="Date of Birth" value={formatDate(employee.dateOfBirth)} />
          <ReadField label="Personal Email" value={employee.personalEmail} />
          <ReadField label="Nationality" value={employee.nationality} />
          <ReadField label="Gender" value={titleCase(employee.gender)} />
          <ReadField label="Marital Status" value={titleCase(employee.maritalStatus)} />
          <ReadField label="Date of Joining" value={formatDate(employee.dateOfJoining)} />

          {/* The two fields an employee may change on their own record. */}
          {editable ? (
            <>
              <div className="space-y-2 pt-2">
                <Label htmlFor="mobile">Mobile</Label>
                <Input
                  id="mobile"
                  value={mobile}
                  onChange={(event) => setMobile(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="address">Residing Address</Label>
                <Textarea
                  id="address"
                  value={residingAddress}
                  onChange={(event) => setResidingAddress(event.target.value)}
                  rows={3}
                />
              </div>
              <Button
                onClick={() => mutation.mutate()}
                loading={mutation.isPending}
                disabled={!dirty}
              >
                <Save />
                Save
              </Button>
            </>
          ) : (
            <>
              <ReadField label="Mobile" value={employee.mobile} />
              <ReadField label="Residing Address" value={employee.residingAddress} />
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Bank Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <ReadField label="Account Number" value={employee.accountNumber} mono />
          <ReadField label="Bank Name" value={employee.bankName} />
          <ReadField label="IFSC Code" value={employee.ifscCode} mono />
          <ReadField label="PAN No" value={employee.panNo} mono />
          <ReadField label="UAN No" value={employee.uanNo} mono />
          <ReadField label="Emp Code" value={employee.empCode} mono />
        </CardContent>
      </Card>
    </div>
  );
}

function SecurityTab() {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Password</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Change the password you use to sign in to Dayflow.
        </p>
        <Button asChild variant="outline">
          <a href="/change-password">Change password</a>
        </Button>
      </CardContent>
    </Card>
  );
}

// ------------------------------------------------------------------ helpers

function ReadField({
  label,
  value,
  mono,
}: {
  label: string;
  value?: string | null;
  mono?: boolean;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,9rem)_1fr] items-baseline gap-3">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className={`text-sm ${mono ? 'font-mono' : ''}`}>{value || '—'}</span>
    </div>
  );
}

function titleCase(value?: string | null): string | null {
  if (!value) return null;
  return value.charAt(0) + value.slice(1).toLowerCase();
}
