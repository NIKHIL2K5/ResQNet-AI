import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Map, AlertTriangle, Package, Warehouse, Factory, Truck, Route,
  ClipboardList, ShoppingCart, Navigation, Cpu, ShieldCheck, BarChart3, ScrollText,
  Settings, Activity, LogOut, Menu, X, BookOpen, Sparkles
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { apiFetch } from '../../lib/api';
import { disconnectSocket } from '../../lib/socket';
import { PAGE_ROLES, hasRole } from '../../lib/rbac';
import { PageReveal, TelemetryFlowSignal } from '../../lib/motion';
import { RAGFloatingAssistant } from '../rag/RAGFloatingAssistant';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { BrandMark, BrandName } from '../ui/BrandMark';

const NAV_GROUPS = [
  {
    label: 'Command',
    items: [
      { to: '/', label: 'Dashboard Overview', icon: LayoutDashboard },
      { to: '/map', label: 'Operations Map', icon: Map },
      { to: '/incidents', label: 'Incidents', icon: AlertTriangle },
      { to: '/approvals', label: 'Approval Center', icon: ShieldCheck },
    ],
  },
  {
    label: 'Supply & Fleet',
    items: [
      { to: '/inventory', label: 'Resource Inventory', icon: Package },
      { to: '/warehouses', label: 'Warehouses', icon: Warehouse },
      { to: '/suppliers', label: 'Suppliers', icon: Factory },
      { to: '/fleet', label: 'Fleet & Drivers', icon: Truck },
      { to: '/routes', label: 'Route Planning', icon: Route },
    ],
  },
  {
    label: 'Relief Execution',
    items: [
      { to: '/relief-plans', label: 'Relief Plans', icon: ClipboardList },
      { to: '/relief-orders', label: 'Relief Orders', icon: ShoppingCart },
      { to: '/deliveries', label: 'Delivery Tracking', icon: Navigation },
    ],
  },
  {
    label: 'AI & Governance',
    items: [
      { to: '/assistant', label: 'AI Assistant (RAG)', icon: Sparkles },
      { to: '/knowledge', label: 'Knowledge Base', icon: BookOpen },
      { to: '/ai-command', label: 'AI Command Center', icon: Cpu },
      { to: '/provider-health', label: 'Provider Health', icon: Activity },
      { to: '/analytics', label: 'Analytics', icon: BarChart3 },
      { to: '/audit-logs', label: 'Audit Logs', icon: ScrollText },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export function CommandShell({ socketConnected }: { socketConnected: boolean }) {
  const { user, clearSession } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // ignore network errors on logout
    }
    disconnectSocket();
    clearSession();
    navigate('/login');
  };

  const visibleNavGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => hasRole(user?.role, PAGE_ROLES[item.to] || [])),
  })).filter((group) => group.items.length > 0);

  const mobileQuickLinks = [
    { to: '/', label: 'Overview', icon: LayoutDashboard },
    { to: '/map', label: 'Map', icon: Map },
    { to: '/incidents', label: 'Incidents', icon: AlertTriangle },
    hasRole(user?.role, PAGE_ROLES['/approvals'])
      ? { to: '/approvals', label: 'Approvals', icon: ShieldCheck }
      : { to: '/deliveries', label: 'Deliveries', icon: Navigation },
  ];

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#12304A]">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          className="fixed inset-0 z-30 bg-[#12304A]/35 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Desktop-First Collapsible Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[#E2E8F0] bg-[#FFFFFF] transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <div className="flex items-center gap-3">
            <BrandMark size={36} className="drop-shadow-sm" />
            <div>
              <BrandName className="block text-sm font-bold tracking-tight text-[#12304A]" />
              <div className="text-[10px] font-semibold uppercase tracking-widest text-[#0D9488]">
                Ops Command
              </div>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            aria-label="Close menu"
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F8FAFC] lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {visibleNavGroups.map((group) => (
            <div key={group.label}>
              <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-[#64748B]">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        `flex min-h-[38px] items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-all duration-150 ${
                          isActive
                            ? 'bg-blue-50 text-[#2563EB] ring-1 ring-blue-200'
                            : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#12304A]'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-[#E2E8F0] p-3">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
            <div className="truncate font-semibold text-[#12304A]">{user?.fullName || 'Operator'}</div>
            <div className="mt-0.5 truncate font-mono text-[10px] font-medium text-[#2563EB]">
              {user?.role || 'VIEWER'}
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="mt-2 flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white py-1.5 text-xs font-medium text-[#64748B] transition-colors hover:bg-[#F8FAFC] hover:text-[#12304A]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col pb-16 lg:pb-0">
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white/90 px-4 py-3 backdrop-blur-xl lg:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#12304A] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-[11px]">
              <span
                className={`h-2 w-2 rounded-full ${
                  socketConnected ? 'bg-[#0D9488] animate-pulse' : 'bg-amber-500'
                }`}
              />
              <span className="font-medium text-[#12304A]">
                {socketConnected ? 'Live Telemetry' : 'Polling'}
              </span>
              <TelemetryFlowSignal active={socketConnected} />
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 lg:p-6">
          <PageReveal routeKey={location.pathname}>
            <ErrorBoundary resetKey={location.pathname}>
              <Outlet />
            </ErrorBoundary>
          </PageReveal>
        </main>
      </div>

      {/* Mobile Bottom Quick-Action Bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[#E2E8F0] bg-white/95 px-2 py-1.5 backdrop-blur-xl lg:hidden">
        {mobileQuickLinks.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex min-h-[44px] min-w-[64px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[10px] font-medium ${
                  isActive ? 'text-[#2563EB]' : 'text-[#64748B]'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
      <RAGFloatingAssistant className="bottom-20 lg:bottom-6" />
    </div>
  );
}
