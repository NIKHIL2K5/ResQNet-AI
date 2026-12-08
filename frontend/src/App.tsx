import React, { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ShieldAlert, WifiOff } from 'lucide-react';
import { useAuthStore } from './store/authStore';
import { ApiError, apiFetch, isAuthRejection } from './lib/api';
import { toast, errorMessage } from './lib/toast';
import { Toaster } from './components/ui/Toaster';
import { PAGE_ROLES, hasRole } from './lib/rbac';
import { connectSocket, disconnectSocket } from './lib/socket';
import { CommandShell } from './components/layout/CommandShell';
import { ResQLoader } from './components/ui/ResQLoader';

const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const OperationsMapPage = lazy(() => import('./pages/OperationsMapPage').then((m) => ({ default: m.OperationsMapPage })));
const IncidentsListPage = lazy(() => import('./pages/IncidentsPages').then((m) => ({ default: m.IncidentsListPage })));
const IncidentDetailPage = lazy(() => import('./pages/IncidentsPages').then((m) => ({ default: m.IncidentDetailPage })));
const InventoryPage = lazy(() => import('./pages/SupplyChainPages').then((m) => ({ default: m.InventoryPage })));
const WarehousesPage = lazy(() => import('./pages/SupplyChainPages').then((m) => ({ default: m.WarehousesPage })));
const SuppliersPage = lazy(() => import('./pages/SupplyChainPages').then((m) => ({ default: m.SuppliersPage })));
const FleetPage = lazy(() => import('./pages/FleetAndRoutesPages').then((m) => ({ default: m.FleetPage })));
const RoutesPage = lazy(() => import('./pages/FleetAndRoutesPages').then((m) => ({ default: m.RoutesPage })));
const ReliefPlansPage = lazy(() => import('./pages/ReliefExecutionPages').then((m) => ({ default: m.ReliefPlansPage })));
const ReliefOrdersPage = lazy(() => import('./pages/ReliefExecutionPages').then((m) => ({ default: m.ReliefOrdersPage })));
const DeliveriesPage = lazy(() => import('./pages/ReliefExecutionPages').then((m) => ({ default: m.DeliveriesPage })));
const ApprovalCenterPage = lazy(() => import('./pages/ApprovalCenterPage').then((m) => ({ default: m.ApprovalCenterPage })));
const AICommandCenterPage = lazy(() => import('./pages/AICommandPages').then((m) => ({ default: m.AICommandCenterPage })));
const AgentExecutionDetailPage = lazy(() => import('./pages/AICommandPages').then((m) => ({ default: m.AgentExecutionDetailPage })));
const ProviderHealthPage = lazy(() => import('./pages/AICommandPages').then((m) => ({ default: m.ProviderHealthPage })));
const KnowledgeBasePage = lazy(() => import('./pages/KnowledgeBasePage').then((m) => ({ default: m.KnowledgeBasePage })));
const AIAssistantPage = lazy(() => import('./pages/AIAssistantPage').then((m) => ({ default: m.AIAssistantPage })));
const AnalyticsPage = lazy(() => import('./pages/GovernancePages').then((m) => ({ default: m.AnalyticsPage })));
const AuditLogsPage = lazy(() => import('./pages/GovernancePages').then((m) => ({ default: m.AuditLogsPage })));
const SettingsPage = lazy(() => import('./pages/GovernancePages').then((m) => ({ default: m.SettingsPage })));

const queryClient = new QueryClient({
  // Surface every failed action/load to the operator instead of failing silently.
  mutationCache: new MutationCache({
    onError: (error, _vars, _ctx, mutation) => {
      // Mutations with their own onError render the error inline already.
      if (mutation.options.onError || mutation.meta?.silent) return;
      toast.error(errorMessage(error, 'The action could not be completed.'));
    },
  }),
  queryCache: new QueryCache({
    onError: (error, query) => {
      if (query.meta?.silent) return;
      // Background refetch failures keep showing cached data; only report the first failure.
      if (query.state.data !== undefined && query.state.fetchFailureCount > 1) return;
      toast.error(errorMessage(error, 'Failed to load data.'));
    },
  }),
  defaultOptions: {
    queries: {
      // Retry once for transient failures (network / 5xx); never retry client errors like 401/403/404.
      retry: (failureCount, error) =>
        failureCount < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
      staleTime: 5000,
      refetchOnWindowFocus: false,
    },
  },
});

function RoleGuard({ path, element }: { path: string; element: React.ReactElement }) {
  const role = useAuthStore((s) => s.user?.role);
  const allowed = PAGE_ROLES[path] || [];
  if (!hasRole(role, allowed)) {
    return (
      <div className="mx-auto mt-12 max-w-lg rounded-2xl border border-red-200 bg-white p-6 text-center shadow-rim-sm">
        <ShieldAlert className="mx-auto h-10 w-10 text-[#DC2626]" />
        <h2 className="mt-3 text-base font-bold text-[#12304A]">Access Restricted for Role: {role}</h2>
        <p className="mt-2 text-xs text-[#64748B]">
          This command view is restricted to authorized operational roles ({allowed.join(', ')}).
        </p>
        <Link
          to="/"
          className="mt-4 inline-block rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
        >
          Return to Dashboard
        </Link>
      </div>
    );
  }
  return element;
}

function ProtectedRoutes() {
  const { user, accessToken, isHydrated, setSession, clearSession, setHydrated } = useAuthStore();
  const [socketConnected, setSocketConnected] = useState(false);
  const [hydrateError, setHydrateError] = useState<string | null>(null);
  const [hydrateAttempt, setHydrateAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      setHydrateError(null);
      if (!accessToken) {
        setHydrated();
        return;
      }
      if (user) {
        setHydrated();
        return;
      }
      try {
        const me = await apiFetch<any>('/auth/me');
        if (active) {
          setSession(me, accessToken, useAuthStore.getState().csrfToken || '');
        }
      } catch (err) {
        if (!active) return;
        // Only an explicit auth rejection ends the session. Network errors, aborted requests
        // (page reloads), rate limits and 5xx keep the stored session so the user is not logged out.
        if (isAuthRejection(err)) clearSession();
        else setHydrateError(errorMessage(err, 'Unable to reach the ResQNet server.'));
      }
    }
    hydrate();
    return () => {
      active = false;
    };
  }, [accessToken, user, setSession, clearSession, setHydrated, hydrateAttempt]);

  useEffect(() => {
    if (!user || !accessToken) return;
    const sock = connectSocket(queryClient);
    if (!sock) return;

    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    sock.on('connect', onConnect);
    sock.on('disconnect', onDisconnect);
    setSocketConnected(sock.connected);

    return () => {
      sock.off('connect', onConnect);
      sock.off('disconnect', onDisconnect);
      disconnectSocket();
    };
  }, [user, accessToken]);

  if (hydrateError && !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 text-center shadow-rim-sm">
          <WifiOff className="mx-auto h-10 w-10 text-amber-600" />
          <h2 className="mt-3 text-base font-bold text-[#12304A]">Cannot verify your session</h2>
          <p className="mt-2 text-xs text-[#64748B]">{hydrateError}</p>
          <div className="mt-4 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => setHydrateAttempt((n) => n + 1)}
              className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => clearSession()}
              className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#12304A] hover:bg-[#F8FAFC]"
            >
              Sign in again
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isHydrated) {
    return (
      <ResQLoader
        fullScreen
        title="ResQNet AI Command Center"
        subtitle="VERIFYING OPERATOR SESSION & RBAC CREDENTIALS..."
      />
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <Routes>
      <Route element={<CommandShell socketConnected={socketConnected} />}>
        <Route path="/" element={<RoleGuard path="/" element={<DashboardPage />} />} />
        <Route path="/map" element={<RoleGuard path="/map" element={<OperationsMapPage />} />} />
        <Route path="/incidents" element={<RoleGuard path="/incidents" element={<IncidentsListPage />} />} />
        <Route path="/incidents/:id" element={<RoleGuard path="/incidents/:id" element={<IncidentDetailPage />} />} />
        <Route path="/inventory" element={<RoleGuard path="/inventory" element={<InventoryPage />} />} />
        <Route path="/warehouses" element={<RoleGuard path="/warehouses" element={<WarehousesPage />} />} />
        <Route path="/suppliers" element={<RoleGuard path="/suppliers" element={<SuppliersPage />} />} />
        <Route path="/fleet" element={<RoleGuard path="/fleet" element={<FleetPage />} />} />
        <Route path="/routes" element={<RoleGuard path="/routes" element={<RoutesPage />} />} />
        <Route path="/relief-plans" element={<RoleGuard path="/relief-plans" element={<ReliefPlansPage />} />} />
        <Route path="/relief-orders" element={<RoleGuard path="/relief-orders" element={<ReliefOrdersPage />} />} />
        <Route path="/deliveries" element={<RoleGuard path="/deliveries" element={<DeliveriesPage />} />} />
        <Route path="/ai-command" element={<RoleGuard path="/ai-command" element={<AICommandCenterPage />} />} />
        <Route
          path="/ai-command/executions/:id"
          element={<RoleGuard path="/ai-command/executions/:id" element={<AgentExecutionDetailPage />} />}
        />
        <Route path="/approvals" element={<RoleGuard path="/approvals" element={<ApprovalCenterPage />} />} />
        <Route path="/analytics" element={<RoleGuard path="/analytics" element={<AnalyticsPage />} />} />
        <Route path="/audit-logs" element={<RoleGuard path="/audit-logs" element={<AuditLogsPage />} />} />
        <Route path="/settings" element={<RoleGuard path="/settings" element={<SettingsPage />} />} />
        <Route path="/provider-health" element={<RoleGuard path="/provider-health" element={<ProviderHealthPage />} />} />
        <Route path="/knowledge" element={<RoleGuard path="/knowledge" element={<KnowledgeBasePage />} />} />
        <Route path="/assistant" element={<RoleGuard path="/assistant" element={<AIAssistantPage />} />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Toaster />
        <Routes>
          <Route path="/login" element={<Suspense fallback={<ResQLoader fullScreen title="ResQNet AI" subtitle="LOADING SECURE SIGN-IN..." />}><LoginPage /></Suspense>} />
          <Route path="/about" element={<Suspense fallback={<ResQLoader fullScreen title="ResQNet AI" subtitle="LOADING PLATFORM OVERVIEW..." />}><AboutPage /></Suspense>} />
          <Route path="/*" element={<Suspense fallback={<ResQLoader fullScreen title="ResQNet AI Command Center" subtitle="LOADING OPERATIONAL VIEW..." />}><ProtectedRoutes /></Suspense>} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
export default App;
