import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { setApiSessionToken } from "../api/client";
import type { LoginIn, RegisterIn, UserOut } from "../api/schema";
import { useServices } from "../services/ServiceProvider";

export type AuthContextValue = {
  token: string | null;
  user: UserOut | null;
  isInitializing: boolean;
  isBusy: boolean;
  error: string | null;
  clearError: () => void;
  login: (credentials: LoginIn) => Promise<UserOut>;
  register: (details: RegisterIn) => Promise<UserOut>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const services = useServices();
  const [token, setToken] = useState<string | null>(() => services.tokenStorage.getToken());
  const [user, setUser] = useState<UserOut | null>(null);
  const [isInitializing, setIsInitializing] = useState<boolean>(() => Boolean(services.tokenStorage.getToken()));
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearSession = useCallback(() => {
    services.tokenStorage.setToken(null);
    setApiSessionToken(null);
    setToken(null);
    setUser(null);
  }, [services]);

  useEffect(() => {
    services.setUnauthorizedHandler(() => {
      clearSession();
    });
    return () => {
      services.setUnauthorizedHandler(null);
    };
  }, [services, clearSession]);

  useEffect(() => {
    const storedToken = services.tokenStorage.getToken();
    if (!storedToken) {
      setApiSessionToken(null);
      setToken(null);
      setUser(null);
      setIsInitializing(false);
      return;
    }

    let cancelled = false;
    setApiSessionToken(storedToken);
    setToken(storedToken);
    setIsInitializing(true);

    services.auth
      .me()
      .then((me) => {
        if (!cancelled) {
          setUser(me);
        }
      })
      .catch(() => {
        if (!cancelled) {
          clearSession();
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsInitializing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [services, clearSession]);

  const authenticate = useCallback(
    async (mode: "login" | "register", payload: LoginIn | RegisterIn): Promise<UserOut> => {
      setIsBusy(true);
      setError(null);
      try {
        const response =
          mode === "login"
            ? await services.auth.login(payload as LoginIn)
            : await services.auth.register(payload as RegisterIn);
        services.tokenStorage.setToken(response.access_token);
        setApiSessionToken(response.access_token);
        setToken(response.access_token);
        setUser(response.user);
        setIsInitializing(false);
        return response.user;
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message.replace(/^\[\d+\]\s*/, "")
            : "Không thể kết nối dịch vụ xác thực.",
        );
        throw cause;
      } finally {
        setIsBusy(false);
      }
    },
    [services],
  );

  const login = useCallback((credentials: LoginIn) => authenticate("login", credentials), [authenticate]);
  const register = useCallback((details: RegisterIn) => authenticate("register", details), [authenticate]);
  const logout = useCallback(() => {
    clearSession();
    setError(null);
  }, [clearSession]);
  const clearError = useCallback(() => setError(null), []);

  const value: AuthContextValue = {
    token,
    user,
    isInitializing,
    isBusy,
    error,
    clearError,
    login,
    register,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}

export function useOptionalAuth(): AuthContextValue | null {
  return useContext(AuthContext);
}
