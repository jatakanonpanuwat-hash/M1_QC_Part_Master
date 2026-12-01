import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  getAuthState,
  login as apiLogin,
  setAuthToken,
  setupFirstAdmin,
  type AuthUser,
} from '../utils/apiClient';

export interface SetupData {
  username: string;
  password: string;
  display_name: string;
  employee_id?: string;
  admin_secret?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  needsSetup: boolean;
  setupNeedsSecret: boolean;
  loading: boolean;
  loadError: string | null;
  retry: () => void;
  login: (username: string, password: string) => Promise<void>;
  setup: (data: SetupData) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// สถานะ login ทั้งเว็บ — โหลดครั้งเดียวตอนเปิดเว็บ (ตรวจ token ที่จำไว้ว่ายังใช้ได้ไหม)
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [setupNeedsSecret, setSetupNeedsSecret] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const s = await getAuthState();
    setUser(s.user);
    setNeedsSetup(s.needsSetup);
    setSetupNeedsSecret(s.setupNeedsSecret);
    setLoadError(null);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      await refresh();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'เชื่อมต่อ server ไม่ได้');
    } finally {
      setLoading(false);
    }
  }, [refresh]);

  useEffect(() => {
    load();
  }, [load]);

  const login = useCallback(async (username: string, password: string) => {
    const r = await apiLogin(username, password);
    setAuthToken(r.token);
    setUser(r.user);
    setNeedsSetup(false);
  }, []);

  const setup = useCallback(async (data: SetupData) => {
    const r = await setupFirstAdmin(data);
    setAuthToken(r.token);
    setUser(r.user);
    setNeedsSetup(false);
  }, []);

  const logout = useCallback(() => {
    setAuthToken(null);
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, needsSetup, setupNeedsSecret, loading, loadError, retry: load, login, setup, logout }),
    [user, needsSetup, setupNeedsSecret, loading, loadError, load, login, setup, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth ต้องใช้ภายใต้ <AuthProvider>');
  return ctx;
}
