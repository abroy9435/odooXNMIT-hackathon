import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Save } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import type { Company, Department } from '@/types/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/common/page-header';
import { ErrorState } from '@/components/common/states';

export function SettingsPage() {
  const queryClient = useQueryClient();

  const { data, isPending, error } = useQuery({
    queryKey: ['company'],
    queryFn: () => api.get<Company>('/company'),
  });

  const [form, setForm] = useState({
    name: '',
    phone: '',
    workingDaysPerWeek: '5',
    standardWorkMinutes: '480',
    breakMinutes: '60',
    pfRatePercent: '12',
    professionalTax: '200',
  });

  useEffect(() => {
    if (!data) return;
    setForm({
      name: data.name,
      phone: data.phone ?? '',
      workingDaysPerWeek: String(data.workingDaysPerWeek),
      standardWorkMinutes: String(data.standardWorkMinutes),
      breakMinutes: String(data.breakMinutes),
      pfRatePercent: data.pfRatePercent,
      professionalTax: data.professionalTax,
    });
  }, [data]);

  const mutation = useMutation({
    mutationFn: () =>
      api.patch<Company>('/company', {
        name: form.name,
        phone: form.phone || null,
        workingDaysPerWeek: Number(form.workingDaysPerWeek),
        standardWorkMinutes: Number(form.standardWorkMinutes),
        breakMinutes: Number(form.breakMinutes),
        pfRatePercent: Number(form.pfRatePercent),
        professionalTax: Number(form.professionalTax),
      }),
    onSuccess: () => {
      toast.success('Company settings saved');
      void queryClient.invalidateQueries({ queryKey: ['company'] });
    },
    onError: (caught) =>
      toast.error(caught instanceof ApiError ? caught.message : 'Could not save settings'),
  });

  const set = (field: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [field]: value }));

  if (isPending) return <Skeleton className="h-96 w-full" />;
  if (error) return <ErrorState error={error} />;

  return (
    <>
      <PageHeader
        title="Company settings"
        description="Defaults inherited by new employees, and your department list."
      />

      <div className="space-y-6">
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base">Company</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name">Company Name</Label>
              <Input
                id="name"
                value={form.name}
                onChange={(event) => set('name', event.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="code">Company Code</Label>
              <Input id="code" value={data?.code ?? ''} disabled aria-describedby="code-hint" />
              {/* Immutable: every Login ID already embeds this. */}
              <p id="code-hint" className="text-xs text-muted-foreground">
                Fixed — existing Login IDs are built from this code.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                value={form.phone}
                onChange={(event) => set('phone', event.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" value={data?.email ?? ''} disabled />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base">Work schedule &amp; payroll defaults</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <NumberField
              id="workingDaysPerWeek"
              label="Working days per week"
              value={form.workingDaysPerWeek}
              onChange={(value) => set('workingDaysPerWeek', value)}
              hint="5 means Monday to Friday"
            />
            <NumberField
              id="standardWorkMinutes"
              label="Standard day (minutes)"
              value={form.standardWorkMinutes}
              onChange={(value) => set('standardWorkMinutes', value)}
              hint="480 = 8 hours; hours beyond this count as extra"
            />
            <NumberField
              id="breakMinutes"
              label="Break time (minutes)"
              value={form.breakMinutes}
              onChange={(value) => set('breakMinutes', value)}
            />
            <NumberField
              id="pfRatePercent"
              label="PF rate (%)"
              value={form.pfRatePercent}
              onChange={(value) => set('pfRatePercent', value)}
            />
            <NumberField
              id="professionalTax"
              label="Professional tax (₹)"
              value={form.professionalTax}
              onChange={(value) => set('professionalTax', value)}
            />
          </CardContent>
          <CardContent className="pt-0">
            <Button onClick={() => mutation.mutate()} loading={mutation.isPending}>
              <Save />
              Save settings
            </Button>
            <p className="mt-3 text-xs text-muted-foreground">
              These apply to employees onboarded from now on. Salary structures already agreed
              are left untouched.
            </p>
          </CardContent>
        </Card>

        <DepartmentsCard />
      </div>
    </>
  );
}

function DepartmentsCard() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');

  const { data } = useQuery({
    queryKey: ['departments'],
    queryFn: () => api.get<Department[]>('/departments'),
  });

  const mutation = useMutation({
    mutationFn: () => api.post('/departments', { name }),
    onSuccess: () => {
      setName('');
      void queryClient.invalidateQueries({ queryKey: ['departments'] });
    },
    onError: (error) =>
      toast.error(error instanceof ApiError ? error.message : 'Could not add the department'),
  });

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="text-base">Departments</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {data && data.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {data.map((department) => (
              <Badge key={department.id} variant="secondary" className="py-1">
                {department.name}
                <span className="ml-1.5 opacity-70">{department.employeeCount}</span>
              </Badge>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No departments yet.</p>
        )}

        <form
          className="flex max-w-sm gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim()) mutation.mutate();
          }}
        >
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Engineering"
            aria-label="New department name"
          />
          <Button type="submit" variant="outline" size="icon" loading={mutation.isPending}>
            <Plus />
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function NumberField({
  id,
  label,
  value,
  onChange,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/[^\d.]/g, ''))}
        aria-describedby={hint ? `${id}-hint` : undefined}
      />
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
