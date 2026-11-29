import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api } from '../services/apiClient.js';
import type { AuthStatus } from './types.js';

interface AuthContextValue {
  readonly status: AuthStatus;
  readonly markAuthenticated: () => void;
  readonly markAnonymous: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Resolves session state once with the API so navigation can react to it. */
export function AuthProvider({ children }: { readonly children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('checking');

  useEffect(() => {
    let active = true;
    void api
      .me()
      .then(() => {
        if (active) setStatus('authenticated');
      })
      .catch(() => {
        // A missing, expired or unreachable session means the user must sign in.
        if (active) setStatus('anonymous');
      });
    return () => {
      active = false;
    };
  }, []);

  const markAuthenticated = useCallback(() => setStatus('authenticated'), []);
  const markAnonymous = useCallback(() => setStatus('anonymous'), []);
  const value = useMemo(
    () => ({ status, markAuthenticated, markAnonymous }),
    [status, markAuthenticated, markAnonymous],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
