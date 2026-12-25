import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from '../types/cricket';
import { api, detectDataMode } from '../lib/api';
import { localDemoEngine } from '../lib/mockService';
import { storage } from '../lib/storage';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  dataMode: 'api' | 'mock';
  modeReady: boolean;
  login: (email: string, password: string) => Promise<User>;
  signup: (email: string, password: string, name: string) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => storage.getUser());
  const [token, setToken] = useState<string | null>(() => storage.getToken());
  const [dataMode, setDataMode] = useState<'api' | 'mock'>('mock');
  const [modeReady, setModeReady] = useState(false);

  useEffect(() => {
    let active = true;
    detectDataMode().then(async (mode) => {
      if (!active) return;
      setDataMode(mode);

      const currentToken = storage.getToken();
      if (currentToken) {
        if (mode === 'mock') {
          if (currentToken.startsWith('mock.')) {
            const valid = localDemoEngine.resolveUser(currentToken);
            if (!valid) {
              storage.setToken(null);
              storage.setUser(null);
              setToken(null);
              setUser(null);
            }
          }
        } else {
          try {
            const res = await api.me();
            if (!active) return;
            storage.setUser(res.user);
            setUser(res.user);
          } catch {
            if (!active) return;
            storage.setToken(null);
            storage.setUser(null);
            setToken(null);
            setUser(null);
          }
        }
      }
      if (active) setModeReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    const res = await api.login(email, password);
    storage.setToken(res.token);
    storage.setUser(res.user);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const signup = useCallback(async (email: string, password: string, name: string): Promise<User> => {
    const res = await api.signup(email, password, name);
    storage.setToken(res.token);
    storage.setUser(res.user);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    storage.setToken(null);
    storage.setUser(null);
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, token, dataMode, modeReady, login, signup, logout }),
    [user, token, dataMode, modeReady, login, signup, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
