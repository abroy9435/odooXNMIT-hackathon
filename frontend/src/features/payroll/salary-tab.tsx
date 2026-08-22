import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Info, Save } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { formatCurrency } from '@/lib/utils';
import { useAuth } from '@/features/auth/auth-context';
import type { SalaryBreakdown, SalaryResponse } from '@/types/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ErrorState, TableSkeleton } from '@/components/common/states';

export function SalaryTab({ employeeId }: { employeeId: string }) {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();

  const { data, isPending, error } = useQuery({
    queryKey: ['employees', employeeId, 'salary'],
    queryFn: () => api.get<SalaryResponse>(`/employees/${employeeId}/salary`),
  });

  const [wage, setWage] = useState('');
  const [preview, setPreview] = useState<SalaryBreakdown | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    if (data?.configured) setWage(data.monthlyWage);
  }, [data]);

  // Live preview while typing. Debounced, and computed by the same service the
  // save path uses, so what the Admin sees is exactly what gets stored.
  useEffect(() => {
    if (!isAdmin || !wage || Number(wage) <= 0) {
      setPreview(null);
      setPreviewError(null);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setPreview(await api.post<SalaryBreakdown>('/salary/preview', { monthlyWage: wage }));
        setPreviewError(null);
      } catch (caught) {
        setPreview(null);
        setPreviewError(caught instanceof ApiError ? caught.message : 'Could not compute');
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [wage, isAdmin]);

  const saveMutation = useMutation({
    mutationFn: () => api.put<SalaryResponse>(`/employees/${employeeId}/salary`, { monthlyWage: wage }),
    onSuccess: () => {
      toast.success('Salary structure saved');
      void queryClient.invalidateQueries({ queryKey: ['employees', employeeId, 'salary'] });
    },
    onError: (caught) => {
      toast.error(caught instanceof ApiError ? caught.message : 'Could not save the salary');
    },
  });

  if (isPending) return <TableSkeleton rows={6} columns={3} />;
  if (error) return <ErrorState error={error} />;
  if (!data) return null;

  // Prefer the live preview so the table tracks the input; fall back to what
  // is stored once the field is untouched.
  const breakdown: SalaryBreakdown | null = preview ?? (data.configured ? data : null);
  const dirty = data.configured ? wage !== data.monthlyWage : Boolean(wage);

  return (
    <div className="space-y-6">
      {!data.configured && !isAdmin ? (
        <div className="flex gap-3 rounded-lg border border-border bg-muted/50 p-4 text-sm text-muted-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p>No salary structure has been set up yet. Your Admin will configure this.</p>
        </div>
      ) : null}

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Wage</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2">
            <Label htmlFor="monthlyWage">Month Wage</Label>
            {isAdmin ? (
              <Input
                id="monthlyWage"
                inputMode="decimal"
                value={wage}
                onChange={(event) => setWage(event.target.value.replace(/[^\d.]/g, ''))}
                placeholder="50000.00"
                aria-invalid={Boolean(previewError)}
              />
            ) : (
              <p className="text-lg font-semibold">
                {formatCurrency(data.configured ? data.monthlyWage : null)}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label>Yearly Wage</Label>
            <p className="text-lg font-semibold">{formatCurrency(breakdown?.yearlyWage)}</p>
          </div>

          <div className="space-y-2">
            <Label>Working days / week</Label>
            <p className="text-lg font-semibold">
              {data.configured ? data.workingDaysPerWeek : data.defaults.workingDaysPerWeek}
            </p>
          </div>

          <div className="space-y-2">
            <Label>Break time</Label>
            <p className="text-lg font-semibold">
              {(data.configured ? data.breakMinutes : data.defaults.breakMinutes) / 60} hrs
            </p>
          </div>
        </CardContent>

        {previewError ? (
          <CardContent className="pt-0">
            <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {previewError}
            </p>
          </CardContent>
        ) : null}

        {isAdmin ? (
          <CardContent className="flex items-center gap-3 pt-0">
            <Button
              onClick={() => saveMutation.mutate()}
              loading={saveMutation.isPending}
              disabled={!dirty || Boolean(previewError) || !wage}
            >
              <Save />
              Save salary structure
            </Button>
            {dirty ? (
              <p className="text-xs text-muted-foreground">Unsaved changes</p>
            ) : null}
          </CardContent>
        ) : null}
      </Card>

      {breakdown ? (
        <>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Salary Components</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Component</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">% of Basic</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {breakdown.components.map((component) => (
                    <TableRow key={component.type}>
                      <TableCell>
                        <p className="font-medium">{component.label}</p>
                        <p className="mt-0.5 max-w-md text-xs text-muted-foreground">
                          {component.description}
                        </p>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right font-medium tabular-nums">
                        {formatCurrency(component.amount)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums text-muted-foreground">
                        {component.percentOfBasic}%
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <Separator className="my-4" />

              {/* Shows the invariant holding: components must total the wage. */}
              <div className="flex items-center justify-between px-4 text-sm">
                <span className="font-medium">Gross (components total)</span>
                <span className="font-semibold tabular-nums">
                  {formatCurrency(breakdown.gross)}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Provident Fund &amp; Tax Deductions</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableBody>
                  <DeductionRow
                    label="Employee PF"
                    note={`Calculated on the basic salary at ${breakdown.deductions.pfRatePercent}%`}
                    amount={breakdown.deductions.employeePf}
                  />
                  <DeductionRow
                    label="Employer PF"
                    note="A company cost — this does not reduce take-home pay"
                    amount={breakdown.deductions.employerPf}
                  />
                  <DeductionRow
                    label="Professional Tax"
                    note="Deducted from the gross salary"
                    amount={breakdown.deductions.professionalTax}
                  />
                </TableBody>
              </Table>

              <Separator className="my-4" />

              <div className="flex items-center justify-between px-4">
                <span className="text-sm font-medium">Net take-home</span>
                <span className="text-lg font-semibold tabular-nums text-success">
                  {formatCurrency(breakdown.net)}
                </span>
              </div>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}

function DeductionRow({
  label,
  note,
  amount,
}: {
  label: string;
  note: string;
  amount: string;
}) {
  return (
    <TableRow>
      <TableCell>
        <p className="font-medium">{label}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>
      </TableCell>
      <TableCell className="whitespace-nowrap text-right font-medium tabular-nums">
        {formatCurrency(amount)}
      </TableCell>
    </TableRow>
  );
}
