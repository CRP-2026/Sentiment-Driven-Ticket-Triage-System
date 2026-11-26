import React from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AppShell } from "./components/layout/AppShell";
import { InboxPage } from "./pages/InboxPage";
import { TesterPage } from "./pages/TesterPage";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { StorefrontPage } from "./pages/StorefrontPage";
import { ProductDetailPage } from "./pages/ProductDetailPage";
import { AuthPage } from "./pages/AuthPage";
import { AdminAccessDeniedPage } from "./pages/AdminAccessDeniedPage";
import { AuthProvider, useAuth } from "./lib/auth";
import { ServiceProvider } from "./services/ServiceProvider";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export const AdminGate: React.FC = () => {
  const { user, isInitializing } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return (
      <main className="access-denied-page" role="status">
        <div className="access-denied-card">
          <p>Đang xác thực phiên quản trị...</p>
        </div>
      </main>
    );
  }

  if (!user) {
    const nextUrl = `${location.pathname}${location.search}`;
    return (
      <Navigate
        to={`/login?next=${encodeURIComponent(nextUrl)}`}
        replace
        state={{ from: nextUrl }}
      />
    );
  }

  if (user.role !== "admin") {
    return <Navigate to="/admin/access-denied" replace />;
  }

  return <AppShell />;
};

export const AppRoutes: React.FC = () => (
  <Routes>
    <Route path="/" element={<StorefrontPage />} />
    <Route path="/products/:slug" element={<ProductDetailPage />} />
    <Route path="/login" element={<AuthPage mode="login" />} />
    <Route path="/register" element={<AuthPage mode="register" />} />
    <Route path="/tester" element={<Navigate to="/admin/tester" replace />} />
    <Route path="/analytics" element={<Navigate to="/admin/analytics" replace />} />
    <Route path="/admin/access-denied" element={<AdminAccessDeniedPage />} />
    <Route path="/admin" element={<AdminGate />}>
      <Route index element={<Navigate to="inbox" replace />} />
      <Route path="inbox" element={<InboxPage />} />
      <Route path="tester" element={<TesterPage />} />
      <Route path="analytics" element={<AnalyticsPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Route>
    <Route path="*" element={<NotFoundPage />} />
  </Routes>
);

export const App: React.FC = () => (
  <ServiceProvider>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  </ServiceProvider>
);

export default App;
