import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  authClient,
  type AuthSession,
  type AuthSessionResponse,
  type AuthUser,
  type RolePolicyView,
} from '../api/authClient.ts';
import { bindInMemoryAuthHandlers } from '../api/demoClient.ts';

interface AuthContextValue {
  isAuthenticated: boolean;
  user: AuthUser | null;
  session: AuthSession | null;
  policy: RolePolicyView | null;
  accessToken: string | null;
  refreshToken: string | null;
  applySessionResponse: (res: AuthSessionResponse) => Promise<void>;
  refreshSessionNow: () => Promise<string | null>;
  signOutSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// Tokens are strictly held in React memory (never persisted to localStorage or sessionStorage)
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [policy, setPolicy] = useState<RolePolicyView | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);

  const accessTokenRef = useRef<string | null>(null);
  const refreshTokenRef = useRef<string | null>(null);

  const clearSessionState = useCallback(() => {
    accessTokenRef.current = null;
    refreshTokenRef.current = null;
    setAccessToken(null);
    setRefreshToken(null);
    setUser(null);
    setSession(null);
    setPolicy(null);
  }, []);

  const applySessionResponse = useCallback(async (res: AuthSessionResponse) => {
    accessTokenRef.current = res.accessToken;
    refreshTokenRef.current = res.refreshToken;
    setAccessToken(res.accessToken);
    setRefreshToken(res.refreshToken);
    setUser(res.user);
    setSession(res.session);
    try {
      const me = await authClient.me(res.accessToken);
      setPolicy(me.policy);
      setUser(me.user);
      setSession(me.session);
    } catch {
      // Fallback safely if /me call fails
    }
  }, []);

  const refreshSessionNow = useCallback(async (): Promise<string | null> => {
    const rt = refreshTokenRef.current;
    if (!rt) {
      clearSessionState();
      return null;
    }
    try {
      const res = await authClient.refresh(rt);
      await applySessionResponse(res);
      return res.accessToken;
    } catch {
      clearSessionState();
      return null;
    }
  }, [applySessionResponse, clearSessionState]);

  const signOutSession = useCallback(async () => {
    const token = accessTokenRef.current;
    if (token) {
      try {
        await authClient.logout(token);
      } catch {
        // Ignore network/expired error during logout cleanup
      }
    }
    clearSessionState();
  }, [clearSessionState]);

  useEffect(() => {
    bindInMemoryAuthHandlers(
      () => accessTokenRef.current,
      refreshSessionNow
    );
  }, [refreshSessionNow]);

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated: Boolean(accessToken && user),
        user,
        session,
        policy,
        accessToken,
        refreshToken,
        applySessionResponse,
        refreshSessionNow,
        signOutSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>.');
  }
  return ctx;
}
