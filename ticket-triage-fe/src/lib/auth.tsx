import React, { createContext, useContext, useState } from "react";
import { api, setApiSessionToken } from "../api/client";
import type { AuthResponse, LoginIn, RegisterIn, UserOut } from "../api/schema";

type AuthContextValue = {
  token: string | null;
  user: UserOut | null;
  isBusy: boolean;
  error: string | null;
  login: (credentials: LoginIn) => Promise<UserOut>;
  register: (details: RegisterIn) => Promise<UserOut>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserOut | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const authenticate = async (path: string, payload: LoginIn | RegisterIn): Promise<UserOut> => {
    setIsBusy(true);
    setError(null);
    try {
      const response = await api.post<AuthResponse>(path, payload);
      setApiSessionToken(response.access_token);
      setToken(response.access_token);
      setUser(response.user);
      return response.user;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message.replace(/^\[\d+\]\s*/, "") : "Không thể kết nối dịch vụ xác thực.");
      throw cause;
    } finally {
      setIsBusy(false);
    }
  };

  const value: AuthContextValue = {
    token,
    user,
    isBusy,
    error,
    login: (credentials) => authenticate("/auth/login", credentials),
    register: (details) => authenticate("/auth/register", details),
    logout: () => {
      setApiSessionToken(null);
      setToken(null);
      setUser(null);
      setError(null);
    },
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
