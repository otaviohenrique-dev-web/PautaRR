import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { PublicConfigDTO, SessionDTO } from '@shared/api-types';
import { api, setSessionExpiredHandler } from '../lib/api';

type AuthStatus = 'loading' | 'anonymous' | 'authenticated';

interface AuthContextValue {
  status: AuthStatus;
  session: SessionDTO | null;
  config: PublicConfigDTO | null;
  configError: boolean;
  /** A sessão terminou enquanto a pessoa usava a aplicação. */
  expired: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  acknowledgeExpired: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [session, setSession] = useState<SessionDTO | null>(null);
  const [config, setConfig] = useState<PublicConfigDTO | null>(null);
  const [configError, setConfigError] = useState(false);
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    let active = true;
    api<PublicConfigDTO>('/config')
      .then((c) => active && setConfig(c))
      .catch(() => active && setConfigError(true));
    api<SessionDTO>('/auth/sessao')
      .then((s) => {
        if (!active) return;
        setSession(s);
        setStatus('authenticated');
      })
      .catch(() => active && setStatus('anonymous'));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => setExpired(true));
    return () => setSessionExpiredHandler(null);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const s = await api<SessionDTO>('/auth/login', { method: 'POST', body: { email, password } });
    setSession(s);
    setExpired(false);
    setStatus('authenticated');
  }, []);

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      /* mesmo sem resposta do servidor, encerramos a sessão neste navegador */
    }
    setSession(null);
    setExpired(false);
    setStatus('anonymous');
  }, []);

  const acknowledgeExpired = useCallback(() => {
    setExpired(false);
    setSession(null);
    setStatus('anonymous');
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ status, session, config, configError, expired, login, logout, acknowledgeExpired }),
    [status, session, config, configError, expired, login, logout, acknowledgeExpired],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth fora de AuthProvider');
  return ctx;
}
