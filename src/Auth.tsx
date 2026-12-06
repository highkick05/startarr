import React, { useState, useEffect, createContext, useContext, useCallback, useRef } from 'react';
import { Lock, User } from 'lucide-react';
import { StartarrLogo } from './components/StartarrLogo';

let inMemoryAuthToken: string | null = null;
let beforeLogoutFlushHandler: (() => Promise<void> | void) | null = null;

export const getAuthToken = (): string | null => inMemoryAuthToken;

export const setAuthToken = (token: string | null) => {
  inMemoryAuthToken = token;
};

export const registerBeforeLogoutFlush = (handler: (() => Promise<void> | void) | null) => {
  beforeLogoutFlushHandler = handler;
};

const PROFILE_CACHE_KEYS = [
  'cache_user_id',
  'shortcuts',
  'activeBackground',
  'tintColor',
  'tintOpacity',
  'uiOpacity',
  'uiBlur',
  'layoutSize',
  'showRecycleBin',
  'recycleBin'
];

export const clearProfileLocalCache = () => {
  try {
    localStorage.removeItem('auth_token');
    for (const key of PROFILE_CACHE_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
  try {
    const earlyStyle = document.getElementById('early-bg-style');
    if (earlyStyle) earlyStyle.textContent = '';
    const earlyPreload = document.getElementById('early-bg-preload');
    if (earlyPreload) earlyPreload.remove();
  } catch {
    // Ignore DOM cleanup errors
  }
};

const syncUserCacheScope = (userId: number | string) => {
  try {
    localStorage.removeItem('auth_token');
    const idStr = String(userId);
    const cachedOwner = localStorage.getItem('cache_user_id');
    if (cachedOwner !== idStr) {
      clearProfileLocalCache();
      localStorage.setItem('cache_user_id', idStr);
    }
  } catch {
    // Ignore storage errors
  }
};

export interface AuthResult {
  ok: boolean;
  error?: string;
}

export const AuthContext = createContext<any>(null);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [profileVersion, setProfileVersion] = useState(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    try {
      // Remove any legacy persisted token from older builds
      localStorage.removeItem('auth_token');
    } catch {
      // Ignore storage errors
    }

    const token = getAuthToken();
    fetch('/api/auth/me', {
      credentials: 'include',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    })
      .then(async res => {
        if (!res.ok) throw new Error('Not signed in');
        return res.json();
      })
      .then(data => {
        if (!isMountedRef.current) return;
        if (data?.token) {
          setAuthToken(data.token);
        }
        if (data?.user) {
          syncUserCacheScope(data.user.id);
          setUser(data.user);
        } else {
          setAuthToken(null);
          clearProfileLocalCache();
          setUser(null);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!isMountedRef.current) return;
        setAuthToken(null);
        clearProfileLocalCache();
        setUser(null);
        setLoading(false);
      });

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const login = useCallback(async (username: string, password: string): Promise<AuthResult> => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest'
        },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data?.error || 'Invalid username or password' };
      }

      if (data?.token) {
        setAuthToken(data.token);
      }

      if (data?.user) {
        syncUserCacheScope(data.user.id);
        setUser(data.user);
        return { ok: true };
      }

      const token = data?.token || getAuthToken();
      const meRes = await fetch('/api/auth/me', {
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (!meRes.ok) {
        return { ok: false, error: 'Unable to verify session' };
      }
      const meData = await meRes.json();
      if (meData?.token) setAuthToken(meData.token);
      if (meData?.user) {
        syncUserCacheScope(meData.user.id);
        setUser(meData.user);
        return { ok: true };
      }
      return { ok: false, error: 'Invalid session response' };
    } catch (e) {
      console.error(e);
      return { ok: false, error: 'Unable to reach server' };
    }
  }, []);

  const register = useCallback(async (username: string, password: string): Promise<AuthResult> => {
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest'
        },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data?.error || 'Username might be taken' };
      }

      if (data?.token) {
        setAuthToken(data.token);
      }

      if (data?.user) {
        syncUserCacheScope(data.user.id);
        setUser(data.user);
        return { ok: true };
      }

      const token = data?.token || getAuthToken();
      const meRes = await fetch('/api/auth/me', {
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (!meRes.ok) {
        return { ok: false, error: 'Unable to verify session' };
      }
      const meData = await meRes.json();
      if (meData?.token) setAuthToken(meData.token);
      if (meData?.user) {
        syncUserCacheScope(meData.user.id);
        setUser(meData.user);
        return { ok: true };
      }
      return { ok: false, error: 'Invalid session response' };
    } catch (e) {
      console.error(e);
      return { ok: false, error: 'Unable to reach server' };
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      if (beforeLogoutFlushHandler) {
        await beforeLogoutFlushHandler();
      }
    } catch (e) {
      console.warn('Pre-logout flush warning:', e);
    }

    try {
      const token = getAuthToken();
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
    } catch (e) {
      console.error(e);
    } finally {
      setAuthToken(null);
      clearProfileLocalCache();
      setUser(null);
    }
  }, []);

  const reloadProfile = useCallback(() => {
    clearProfileLocalCache();
    if (user?.id !== undefined) {
      try {
        localStorage.setItem('cache_user_id', String(user.id));
      } catch {
        // Ignore storage errors
      }
    }
    setProfileVersion(v => v + 1);
  }, [user?.id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-950 flex items-center justify-center text-white">
        <div className="flex flex-col items-center gap-4">
          <StartarrLogo size="md" />
          <span className="text-xs text-neutral-400 tracking-wide">Checking session...</span>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ user, login, register, logout, reloadProfile }}>
      {user ? (
        <React.Fragment key={`${user.id}-${profileVersion}`}>
          {children}
        </React.Fragment>
      ) : (
        <AuthScreen />
      )}
    </AuthContext.Provider>
  );
};

const AuthScreen = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { login, register } = useContext(AuthContext);

  useEffect(() => {
    try {
      const earlyStyle = document.getElementById('early-bg-style');
      if (earlyStyle) earlyStyle.textContent = '';
    } catch {
      // Ignore DOM errors
    }

    fetch('/api/auth/status', {
      credentials: 'include',
      headers: { 'X-Requested-With': 'XMLHttpRequest' }
    })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data && data.hasUsers === false) {
          setIsLogin(false);
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const result: AuthResult = isLogin
        ? await login(username, password)
        : await register(username, password);
      if (!result.ok) {
        setError(result.error || (isLogin ? 'Invalid username or password' : 'Username might be taken'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-black flex items-center justify-center font-sans text-neutral-100 p-4">
      <div className="w-full max-w-sm bg-neutral-900/50 backdrop-blur-xl border border-neutral-800 rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center mb-8 justify-center">
          <StartarrLogo size="lg" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs text-center">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-neutral-500 px-1">Username</label>
            <div className="relative">
              <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-600" />
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={e => setUsername(e.target.value)}
                className="w-full bg-black/50 border border-neutral-800 text-neutral-200 text-sm rounded-xl py-2.5 pl-9 pr-4 focus:outline-none focus:border-neutral-600 focus:ring-1 focus:ring-neutral-600 transition-all placeholder-neutral-600"
                placeholder="Enter username"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-neutral-500 px-1">Password</label>
            <div className="relative">
              <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-600" />
              <input
                type="password"
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full bg-black/50 border border-neutral-800 text-neutral-200 text-sm rounded-xl py-2.5 pl-9 pr-4 focus:outline-none focus:border-neutral-600 focus:ring-1 focus:ring-neutral-600 transition-all placeholder-neutral-600"
                placeholder="Enter password"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-neutral-100 text-black font-semibold text-sm rounded-xl py-2.5 mt-2 hover:bg-white disabled:opacity-60 transition-colors flex items-center justify-center space-x-2"
          >
            <span>
              {submitting
                ? (isLogin ? 'Signing In...' : 'Creating Account...')
                : (isLogin ? 'Sign In' : 'Create Account')}
            </span>
          </button>
        </form>

        <div className="mt-5 text-center">
          <button
            type="button"
            onClick={() => {
              setIsLogin(!isLogin);
              setError('');
            }}
            className="text-xs text-neutral-500 hover:text-neutral-300 transition-colors"
          >
            {isLogin ? "Need an account? Sign up" : "Have an account? Sign in"}
          </button>
        </div>
      </div>
    </div>
  );
};
