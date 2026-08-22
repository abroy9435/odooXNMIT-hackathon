import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { api, setUnauthorisedHandler, tokenStore } from '@/lib/api';
import type { AuthResponse, AuthUser, CompanySummary, Role } from '@/types/api';

interface MeResponse {
  user: AuthUser;
  company: CompanySummary & { workingDaysPerWeek: number; standardWorkMinutes: number };
}

interface AuthContextValue {
  user: AuthUser | null;
  company: CompanySummary | null;
  /** True until the initial session restore finishes. */
  loading: boolean;
  signIn: (identifier: string, password: string) => Promise<AuthUser>;
  registerCompany: (input: RegisterCompanyInput) => Promise<AuthUser>;
  signOut: () => void;
  /** Clears the forced-password-change gate after a successful change. */
  markPasswordChanged: () => void;
  is: (...roles: Role[]) => boolean;
  isAdmin: boolean;
  canManage: boolean;
}

export interface RegisterCompanyInput {
  companyName: string;
  name: string;
  email: string;
  phone?: string;
  logoUrl?: string;
  password: string;
  confirmPassword: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [company, setCompany] = useState<CompanySummary | null>(null);
  const [loading, setLoading] = useState(true);

  const signOut = useCallback(() => {
    tokenStore.clear();
    setUser(null);
    setCompany(null);
  }, []);

  // The API layer calls this when a token is rejected mid-session, so an
  // expired token drops the session instead of failing every request silently.
  useEffect(() => {
    setUnauthorisedHandler(() => {
      setUser(null);
      setCompany(null);
    });
  }, []);

  // Restore the session on load. The token alone is not trusted — /auth/me
  // re-reads the user so a deactivated account or changed role takes effect
  // immediately rather than at token expiry.
  useEffect(() => {
    let cancelled = false;

    async function restore() {
      if (!tokenStore.get()) {
        setLoading(false);
        return;
      }

      try {
        const me = await api.get<MeResponse>('/auth/me');
        if (!cancelled) {
          setUser(me.user);
          setCompany(me.company);
        }
      } catch {
        if (!cancelled) signOut();
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void restore();
    return () => {
      cancelled = true;
    };
  }, [signOut]);

  const applySession = useCallback((response: AuthResponse) => {
    tokenStore.set(response.token);
    setUser(response.user);
    setCompany(response.company);
    return response.user;
  }, []);

  const signIn = useCallback(
    async (identifier: string, password: string) => {
      const response = await api.post<AuthResponse>(
        '/auth/login',
        { identifier, password },
        { skipAuthRedirect: true },
      );
      return applySession(response);
    },
    [applySession],
  );

  const registerCompany = useCallback(
    async (input: RegisterCompanyInput) => {
      const response = await api.post<AuthResponse>('/auth/register-company', input, {
        skipAuthRedirect: true,
      });
      return applySession(response);
    },
    [applySession],
  );

  const markPasswordChanged = useCallback(() => {
    setUser((current) => (current ? { ...current, mustChangePassword: false } : current));
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      company,
      loading,
      signIn,
      registerCompany,
      signOut,
      markPasswordChanged,
      is: (...roles: Role[]) => (user ? roles.includes(user.role) : false),
      isAdmin: user?.role === 'ADMIN',
      // Admin and HR share the management surface — onboarding and approvals.
      canManage: user?.role === 'ADMIN' || user?.role === 'HR',
    }),
    [user, company, loading, signIn, registerCompany, signOut, markPasswordChanged],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside an AuthProvider');
  return context;
}
