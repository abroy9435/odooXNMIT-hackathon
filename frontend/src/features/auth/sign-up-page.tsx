import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { useAuth } from './auth-context';
import { AuthLayout } from './auth-layout';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/**
 * Mirrors the backend's company-code derivation so the user can see what their
 * employees' Login IDs will look like before committing to a company name.
 */
function previewCompanyCode(companyName: string): string {
  const words = companyName
    .split(/\s+/)
    .map((word) => word.toUpperCase().replace(/[^A-Z]/g, ''))
    .filter(Boolean);

  if (words.length === 0) return '';
  const raw = words.length >= 2 ? `${words[0]![0]}${words[1]![0]}` : words[0]!.slice(0, 2);
  return raw.padEnd(2, 'X').slice(0, 2);
}

export function SignUpPage() {
  const { registerCompany, user } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    companyName: '',
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const codePreview = useMemo(() => previewCompanyCode(form.companyName), [form.companyName]);

  if (user) return <Navigate to="/" replace />;

  const update = (field: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [field]: event.target.value }));

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    if (form.password !== form.confirmPassword) {
      setFieldErrors({ confirmPassword: 'Passwords do not match' });
      return;
    }

    setSubmitting(true);

    try {
      await registerCompany({
        companyName: form.companyName,
        name: form.name,
        email: form.email,
        phone: form.phone || undefined,
        password: form.password,
        confirmPassword: form.confirmPassword,
      });
      navigate('/', { replace: true });
    } catch (caught) {
      if (caught instanceof ApiError) {
        setError(caught.message);
        // Surface per-field messages under their inputs rather than only at the top.
        if (caught.details) {
          setFieldErrors(
            Object.fromEntries(caught.details.map((detail) => [detail.path, detail.message])),
          );
        }
      } else {
        setError('Could not create the company. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <Card>
        <CardContent className="p-8">
          <div className="mb-6 text-center">
            <h1 className="text-xl font-semibold tracking-tight">Register your company</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              This creates your company and your Admin account.
            </p>
          </div>

          <div className="mb-6 flex gap-3 rounded-md border border-border bg-muted/50 p-3 text-xs text-muted-foreground">
            <Building2 className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Employees do not sign up here. Once registered, you add them from the dashboard and
              Dayflow generates their Login ID and first password.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Field
              id="companyName"
              label="Company Name"
              value={form.companyName}
              onChange={update('companyName')}
              error={fieldErrors.companyName}
              placeholder="Odoo India"
              required
              autoFocus
              hint={
                codePreview
                  ? `Employee IDs will look like ${codePreview}JODO${new Date().getFullYear()}0001`
                  : undefined
              }
            />

            <Field
              id="name"
              label="Your Name"
              value={form.name}
              onChange={update('name')}
              error={fieldErrors.name}
              placeholder="Jane Sharma"
              required
            />

            <Field
              id="email"
              label="Email"
              type="email"
              value={form.email}
              onChange={update('email')}
              error={fieldErrors.email}
              autoComplete="email"
              required
            />

            <Field
              id="phone"
              label="Phone"
              value={form.phone}
              onChange={update('phone')}
              error={fieldErrors.phone}
              optional
            />

            <Field
              id="password"
              label="Password"
              type="password"
              value={form.password}
              onChange={update('password')}
              error={fieldErrors.password}
              autoComplete="new-password"
              hint="At least 8 characters, with a letter and a digit."
              required
            />

            <Field
              id="confirmPassword"
              label="Confirm Password"
              type="password"
              value={form.confirmPassword}
              onChange={update('confirmPassword')}
              error={fieldErrors.confirmPassword}
              autoComplete="new-password"
              required
            />

            {error ? (
              <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}

            <Button type="submit" className="w-full" loading={submitting}>
              Create company
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Already have an account?{' '}
            <Link to="/signin" className="font-medium text-primary hover:underline">
              Sign In
            </Link>
          </p>
        </CardContent>
      </Card>
    </AuthLayout>
  );
}

function Field({
  id,
  label,
  hint,
  error,
  optional,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
}) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        {label}
        {optional ? <span className="ml-1 font-normal opacity-70">(optional)</span> : null}
      </Label>
      <Input id={id} aria-invalid={Boolean(error)} aria-describedby={describedBy} {...props} />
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
