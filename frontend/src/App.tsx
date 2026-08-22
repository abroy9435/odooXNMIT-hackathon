import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/features/auth/auth-context';
import { AppShell } from '@/components/layout/app-shell';
import { LandingPage } from '@/features/marketing/landing-page';
import { SignInPage } from '@/features/auth/sign-in-page';
import { SignUpPage } from '@/features/auth/sign-up-page';
import { ChangePasswordPage } from '@/features/auth/change-password-page';
import { DashboardPage } from '@/features/dashboard/dashboard-page';
import { EmployeesPage } from '@/features/employees/employees-page';
import { EmployeeProfilePage } from '@/features/employees/employee-profile-page';
import { NewEmployeePage } from '@/features/employees/new-employee-page';
import { AttendancePage } from '@/features/attendance/attendance-page';
import { TimeOffPage } from '@/features/timeoff/time-off-page';
import { SettingsPage } from '@/features/company/settings-page';
import type { Role } from '@/types/api';

export default function App() {
  return (
    <Routes>
      {/* Public marketing page. Signed-in users go straight to their dashboard
          rather than being shown a pitch for a product they already use. */}
      <Route path="/" element={<RootRoute />} />
      <Route path="/signin" element={<SignInPage />} />
      <Route path="/signup" element={<SignUpPage />} />

      <Route element={<RequireAuth />}>
        <Route path="/change-password" element={<ChangePasswordPage />} />

        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/employees" element={<EmployeesPage />} />
          <Route path="/me" element={<EmployeeProfilePage mode="self" />} />
          <Route path="/employees/:id" element={<EmployeeProfilePage mode="view" />} />

          <Route element={<RequireRole roles={['ADMIN', 'HR']} />}>
            <Route path="/employees/new" element={<NewEmployeePage />} />
          </Route>

          <Route path="/attendance" element={<AttendancePage />} />
          <Route path="/time-off" element={<TimeOffPage />} />

          <Route element={<RequireRole roles={['ADMIN']} />}>
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function RootRoute() {
  const { user, loading } = useAuth();

  if (loading) return <FullPageSpinner />;
  return user ? <Navigate to="/dashboard" replace /> : <LandingPage />;
}

/**
 * Gates the authenticated area and enforces the forced password change as a
 * hard redirect — a user on a system-generated password can reach nothing
 * else. The API refuses those requests too; this only avoids rendering screens
 * that would fail.
 */
function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to="/signin" replace />;

  if (user.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }

  return <Outlet />;
}

function RequireRole({ roles }: { roles: Role[] }) {
  const { user } = useAuth();

  // Redirect rather than render a 403 — the nav never links here for these
  // roles, so arriving means a stale link or a typed URL.
  if (!user || !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;

  return <Outlet />;
}

function FullPageSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      <span className="sr-only">Loading</span>
    </div>
  );
}
