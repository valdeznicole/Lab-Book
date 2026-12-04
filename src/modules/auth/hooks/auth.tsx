import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { authRepo } from '../data/repository';
import type { Profile } from '../../../shared/data/types';

interface AuthState { profile: Profile | null; loading: boolean; error: string | null; refresh: () => Promise<void> }
const Ctx = createContext<AuthState>({ profile: null, loading: true, error: null, refresh: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try { setProfile(await authRepo.getSession()); setError(null); }
    catch { setError('Unable to connect. Check your internet connection and try again.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    void refresh();
    const off = authRepo.onAuthChange(refresh);
    const resume = () => { void refresh(); };
    window.addEventListener('comlab:resume', resume);
    return () => { off(); window.removeEventListener('comlab:resume', resume); };
  }, [refresh]);
  return <Ctx.Provider value={{ profile, loading, error, refresh }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
