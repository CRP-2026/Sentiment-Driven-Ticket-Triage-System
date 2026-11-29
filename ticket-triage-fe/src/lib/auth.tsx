import React, { createContext, useContext, useState } from "react";
import { api, setApiSessionToken } from "../api/client";
import type { AuthResponse, LoginIn, RegisterIn, UserOut } from "../api/schema";
import { isMockMode } from "./mockMode";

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

const DEMO_USERS: Record<string, UserOut> = {
  "admin@triage.shop": {
    id: 1,
    email: "admin@triage.shop",
    full_name: "Quản trị viên Triage",
    role: "admin",
    created_at: "2026-01-01T00:00:00.000Z",
  },
  "customer@triage.shop": {
    id: 2,
    email: "customer@triage.shop",
    full_name: "Khách hàng Triage",
    role: "customer",
    created_at: "2026-01-01T00:00:00.000Z",
  },
};

export const AuthProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserOut | null>(isMockMode ? DEMO_USERS["admin@triage.shop"] : null);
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
    login: async (credentials) => {
      if (!isMockMode) return authenticate("/auth/login", credentials);
      const demoUser = DEMO_USERS[credentials.email.toLowerCase()];
      if (!demoUser) throw new Error("Tài khoản demo không hợp lệ.");
      setError(null);
      setUser(demoUser);
      return demoUser;
    },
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
