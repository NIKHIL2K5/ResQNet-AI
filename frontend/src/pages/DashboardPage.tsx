import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, Users, Flame, Package, Truck, ShieldCheck, Navigation, AlertOctagon, ArrowRight, MapPin
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell
} from 'recharts';
import { MapContainer, TileLayer, Circle, Marker } from 'react-leaflet';
import L from 'leaflet';
import { apiFetch } from '../lib/api';
import { PAGE_ROLES, hasRole } from '../lib/rbac';
import { AnimatedNumber, StaggerReveal } from '../lib/motion';
import { useAuthStore } from '../store/authStore';
import { Card, CardHeader, StatusBadge, SimulatedBadge } from '../components/ui/primitives';
import { ResQLoader } from '../components/ui/ResQLoader';

interface DashboardData {
  kpis: {
    activeIncidents: number;
    totalAffectedPopulation: number;
    criticalEmergencies: number;
    availableSupplies: number;
    vehiclesAvailable: number;
    totalVehicles: number;
    pendingApprovals: number;
    activeDeliveries: number;
    resourceShortages: number;
  };
  resourceUtilization: Array<{ category: string; onHand: number; reserved: number; available: number }>;
  deliveryProgress: Array<{ status: string; count: number }>;
  recentIncidents: Array<{
    id: string;
    code: string;
    title: string;
    severity: string;
    status: string;
    latitude: number;
    longitude: number;
    totalAffectedPopulation: number;
    isSimulated: boolean;
    createdAt: string;
    affectedZones?: Array<{ id: string; latitude: number; longitude: number; radiusKm: number; severity: string }>;
  }>;
  recentExecutions: Array<{
    id: string;
    agentName: string;
    status: string;
    providerUsed: string | null;
    modelUsed: string | null;
    fallbackUsed: boolean;
    latencyMs: number;
    startedAt: string;
  }>;
  recentAuditLogs: Array<{
    id: string;
    action: string;
    resourceType: string;
    createdAt: string;
    actor?: { fullName: string } | null;
  }>;
}

const PIE_COLORS = ['#2563EB', '#0D9488', '#F59E0B', '#DC2626', '#6366F1'];

const miniIncidentIcon = L.divIcon({
  className: 'mini-inc-dot',
  html: '<div style="width:12px;height:12px;border-radius:9999px;background:#DC2626;border:2px solid #fff;box-shadow:0 0 8px rgba(220,38,38,0.6)"></div>',
  iconSize: [12, 12],
  iconAnchor: [6, 6],
});

export function DashboardPage() {
  const role = useAuthStore((s) => s.user?.role);
  const canApprovals = hasRole(role, PAGE_ROLES['/approvals']);
  const canAiCommand = hasRole(role, PAGE_ROLES['/ai-command']);
  const canAudit = hasRole(role, PAGE_ROLES['/audit-logs']);

  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiFetch<DashboardData>('/dashboard'),
    refetchInterval: 15000,
  });

  if (isLoading) {
    return (
      <ResQLoader
        title="Synchronizing Emergency Operations"
        subtitle="LOADING LIVE TELEMETRY, INVENTORY & FLEET READINESS..."
      />
    );
  }

  // Keep showing the last good snapshot if a background refresh fails.
  if (!data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-[#DC2626]">
        Failed to load dashboard data: {error instanceof Error ? error.message : 'Backend unavailable'}
      </div>
    );
  }

  const numericKpis = [
    { label: 'Active Incidents', value: data.kpis.activeIncidents, icon: AlertTriangle, tone: 'text-[#2563EB]', ring: 'border-l-[#2563EB]' },
    { label: 'Affected Population', value: data.kpis.totalAffectedPopulation, icon: Users, tone: 'text-amber-600', ring: 'border-l-amber-500' },
    { label: 'Critical Emergencies', value: data.kpis.criticalEmergencies, icon: Flame, tone: 'text-[#DC2626]', ring: 'border-l-[#DC2626]' },
    { label: 'Available Supplies', value: data.kpis.availableSupplies, icon: Package, tone: 'text-[#0D9488]', ring: 'border-l-[#0D9488]' },
    {
      label: 'Vehicles Available',
      value: data.kpis.vehiclesAvailable,
      suffix: ` / ${data.kpis.totalVehicles}`,
      icon: Truck,
      tone: 'text-[#2563EB]',
      ring: 'border-l-[#2563EB]',
    },
    { label: 'Pending Approvals', value: data.kpis.pendingApprovals, icon: ShieldCheck, tone: 'text-amber-600', ring: 'border-l-amber-500' },
    { label: 'Active Deliveries', value: data.kpis.activeDeliveries, icon: Navigation, tone: 'text-[#0D9488]', ring: 'border-l-[#0D9488]' },
    { label: 'Resource Shortages', value: data.kpis.resourceShortages, icon: AlertOctagon, tone: 'text-[#DC2626]', ring: 'border-l-[#DC2626]' },
  ];

  const primaryIncident = data.recentIncidents[0];

  return (
    <div className="space-y-6">
      {/* Editorial + Immediate Action Command Hero */}
      <div className="resq-surface flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-widest text-[#0D9488]">
            Active Situation Command
          </div>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-[#12304A] sm:text-3xl">
            <span className="font-serif text-3xl font-normal italic text-[#2563EB] sm:text-4xl">Coordinated</span>{' '}
            Emergency Operations
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">
            Real-time telemetry across incidents, deterministic supply reserves, fleet dispatch, and human approvals.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/incidents"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#12304A] shadow-sm transition-colors hover:bg-[#F8FAFC]"
          >
            Incidents <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            to="/map"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#12304A] shadow-sm transition-colors hover:bg-[#F8FAFC]"
          >
            <MapPin className="h-3.5 w-3.5 text-[#0D9488]" /> Live Ops Map
          </Link>
          {canApprovals && (
            <Link
              to="/approvals"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#1D4ED8]"
            >
              Approval Center ({data.kpis.pendingApprovals})
            </Link>
          )}
        </div>
      </div>

      {/* Staggered GSAP KPI Grid */}
      <StaggerReveal className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {numericKpis.map((k) => {
          const Icon = k.icon;
          return (
            <Card key={k.label} interactive className={`gsap-item border-l-4 p-4 ${k.ring}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#64748B]">{k.label}</span>
                <Icon className={`h-4 w-4 ${k.tone}`} />
              </div>
              <div className="mt-2.5 flex items-baseline gap-1 font-mono text-2xl font-bold tabular-nums text-[#12304A]">
                <AnimatedNumber value={k.value} />
                {k.suffix && <span className="text-sm font-medium text-[#64748B]">{k.suffix}</span>}
              </div>
            </Card>
          );
        })}
      </StaggerReveal>

      {/* Desktop Asymmetric Tactical Overview: Live Map + Resource Chart + Delivery Chart */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="overflow-hidden xl:col-span-5">
          <CardHeader
            title="Live Tactical Sector Map"
            subtitle={primaryIncident ? `${primaryIncident.code} • ${primaryIncident.affectedZones?.length || 0} active zone(s)` : 'Hyderabad Operations Sector'}
            action={
              <Link to="/map" className="text-xs font-semibold text-[#2563EB] hover:underline">
                Full Map →
              </Link>
            }
          />
          <div className="h-64 w-full">
            <MapContainer
              center={
                primaryIncident ? [primaryIncident.latitude, primaryIncident.longitude] : [17.385, 78.515]
              }
              zoom={11}
              scrollWheelZoom={false}
              className="h-full w-full"
            >
              <TileLayer
                attribution="&copy; OpenStreetMap"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {data.recentIncidents.map((inc) => (
                <React.Fragment key={inc.id}>
                  <Marker position={[inc.latitude, inc.longitude]} icon={miniIncidentIcon} />
                  {(inc.affectedZones || []).map((z) => (
                    <Circle
                      key={z.id}
                      center={[z.latitude, z.longitude]}
                      radius={(z.radiusKm || 2.5) * 1000}
                      pathOptions={{
                        color: z.severity === 'CRITICAL' ? '#DC2626' : '#0D9488',
                        fillOpacity: 0.16,
                      }}
                    />
                  ))}
                </React.Fragment>
              ))}
            </MapContainer>
          </div>
        </Card>

        <Card className="xl:col-span-4">
          <CardHeader title="Resource Stock & Reservations" subtitle="Available vs Reserved by supply category" />
          <div className="h-64 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.resourceUtilization}>
                <XAxis dataKey="category" tick={{ fill: '#64748B', fontSize: 10 }} />
                <YAxis tick={{ fill: '#64748B', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#E2E8F0', color: '#12304A', borderRadius: 10, fontSize: 12 }} />
                <Bar dataKey="available" name="Available" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="reserved" name="Reserved" fill="#0D9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="xl:col-span-3">
          <CardHeader title="Delivery Progress" subtitle="Dispatch & fulfillment state" />
          <div className="h-64 p-4">
            {data.deliveryProgress.length === 0 ? (
              <div className="flex h-full items-center justify-center text-center text-xs text-[#64748B]">
                No deliveries dispatched yet. Approve a relief plan to generate orders.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.deliveryProgress} dataKey="count" nameKey="status" cx="50%" cy="50%" outerRadius={72} label>
                    {data.deliveryProgress.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#E2E8F0', color: '#12304A', borderRadius: 10, fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      {/* Role-Aware Feeds Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card interactive>
          <CardHeader title="Incident Activity Feed" subtitle="Select any incident to assess or orchestrate" />
          <div className="divide-y divide-[#E2E8F0]">
            {data.recentIncidents.map((inc) => (
              <Link
                key={inc.id}
                to={`/incidents/${inc.id}`}
                className="block px-5 py-3.5 transition-colors hover:bg-[#F8FAFC]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#2563EB]">{inc.code}</span>
                  <div className="flex items-center gap-1.5">
                    <SimulatedBadge isSimulated={inc.isSimulated} />
                    <StatusBadge status={inc.severity} />
                  </div>
                </div>
                <div className="mt-1 truncate text-sm font-semibold text-[#12304A]">{inc.title}</div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-[#64748B]">
                  <span className="tabular-nums">Pop: {inc.totalAffectedPopulation.toLocaleString()}</span>
                  <StatusBadge status={inc.status} />
                </div>
              </Link>
            ))}
          </div>
        </Card>

        {canAiCommand && (
          <Card interactive>
            <CardHeader title="Agent Execution Timeline" subtitle="Persisted AI agent & deterministic fallback runs" />
            <div className="divide-y divide-[#E2E8F0]">
              {data.recentExecutions.length === 0 ? (
                <div className="p-5 text-xs text-[#64748B]">No agent runs persisted yet.</div>
              ) : (
                data.recentExecutions.slice(0, 6).map((ex) => (
                  <Link
                    key={ex.id}
                    to={`/ai-command/executions/${ex.id}`}
                    className="block px-5 py-3.5 transition-colors hover:bg-[#F8FAFC]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#12304A]">{ex.agentName}</span>
                      <StatusBadge status={ex.status} />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[#64748B]">
                      <span className="truncate">
                        {ex.providerUsed ? `${ex.providerUsed} / ${ex.modelUsed}` : 'Deterministic Fallback'}
                      </span>
                      <span className="font-mono tabular-nums">{ex.latencyMs} ms</span>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </Card>
        )}

        {canAudit && (
          <Card interactive>
            <CardHeader title="Recent Audit Activity" subtitle="Immutable operational governance log" />
            <div className="divide-y divide-[#E2E8F0]">
              {data.recentAuditLogs.slice(0, 6).map((log) => (
                <div key={log.id} className="px-5 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#0D9488]">{log.action}</span>
                    <span className="font-mono text-[10px] text-[#64748B]">
                      {new Date(log.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-[#64748B]">
                    {log.resourceType} • {log.actor?.fullName || 'System'}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
