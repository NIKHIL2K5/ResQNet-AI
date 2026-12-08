import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { apiFetch } from '../lib/api';
import {
  AnalyticsSummary,
  AuditLogRecord,
  ReliefPlanRecord,
  UserAccountRecord,
} from '../lib/types';
import { toast } from '../lib/toast';
import { Card, CardHeader, StatusBadge } from '../components/ui/primitives';
import { useAuthStore } from '../store/authStore';

export function AnalyticsPage() {
  const { data } = useQuery({
    queryKey: ['analytics'],
    queryFn: () => apiFetch<AnalyticsSummary>('/analytics'),
  });

  const agentChartData = (data?.executionsByAgent || []).map((row) => ({
    name: `${String(row.agentName ?? 'agent').replace('_agent', '')} (${row.status})`,
    count: row._count?.id || 0,
    avgLatencyMs: Math.round(row._avg?.latencyMs || 0),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#12304A]">Operational Analytics</h1>
        <p className="text-xs text-[#64748B]">Agent execution latency, provider reliability, and relief plan metrics.</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Agent Execution Count & Latency" />
          <div className="h-72 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={agentChartData}>
                <XAxis dataKey="name" tick={{ fill: '#64748B', fontSize: 10 }} />
                <YAxis tick={{ fill: '#64748B', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#E2E8F0', color: '#12304A', fontSize: 12 }} />
                <Bar dataKey="count" name="Executions" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="avgLatencyMs" name="Avg Latency (ms)" fill="#0D9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHeader title="Recent Relief Plans Optimization Summary" />
          <div className="divide-y divide-[#E2E8F0] p-4 text-xs">
            {(data?.recentPlans || []).map((p: ReliefPlanRecord) => (
              <div key={p.id} className="flex items-center justify-between py-2.5">
                <span className="font-mono font-semibold text-[#2563EB]">{p.code}</span>
                <div className="flex gap-2">
                  <StatusBadge status={p.optimizationStatus} />
                  <StatusBadge status={p.status} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

export function AuditLogsPage() {
  const [actionFilter, setActionFilter] = useState('');
  const [debouncedFilter, setDebouncedFilter] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebouncedFilter(actionFilter.trim()), 400);
    return () => clearTimeout(t);
  }, [actionFilter]);
  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['audit-logs', debouncedFilter],
    queryFn: () =>
      apiFetch<AuditLogRecord[]>(`/audit-logs${debouncedFilter ? `?action=${encodeURIComponent(debouncedFilter)}` : ''}`),
    placeholderData: (prev) => prev,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#12304A]">Immutable Audit Logs</h1>
          <p className="text-xs text-[#64748B]">
            Cryptographically correlated security, approval, inventory, and dispatch trail.
          </p>
        </div>
        <input
          placeholder="Filter by action (e.g. RELIEF_PLAN_APPROVED)..."
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="w-72 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#12304A] focus:border-[#2563EB] focus:outline-none"
        />
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Resource</th>
                <th className="px-4 py-3">Correlation ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {isLoading ? (
                <tr><td colSpan={5} className="px-4 py-6 text-[#64748B]">Loading audit logs...</td></tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3 text-[#64748B]">{new Date(l.createdAt).toLocaleString()}</td>
                    <td className="px-4 py-3 font-mono font-semibold text-[#0D9488]">{l.action}</td>
                    <td className="px-4 py-3 text-[#12304A]">{l.actor?.fullName || 'System'} ({l.actorRole || 'SYS'})</td>
                    <td className="px-4 py-3 text-[#64748B]">{l.resourceType} {l.resourceId ? `(${l.resourceId.slice(0, 8)})` : ''}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#64748B]">{l.correlationId || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function SettingsPage() {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'EMERGENCY_COORDINATOR';

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch<UserAccountRecord[]>('/users'),
    enabled: isAdmin,
  });

  const roleMutation = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) =>
      apiFetch(`/users/${id}/role`, { method: 'PATCH', body: JSON.stringify({ role }) }),
    onSuccess: (_res, { role }) => {
      toast.success(`Role updated to ${role.replace(/_/g, ' ')}.`);
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#12304A]">Platform Settings & Access Control</h1>
        <p className="text-xs text-[#64748B]">
          Role-Based Access Control (RBAC), Neon PostgreSQL & Cloudinary cloud configuration, and operational safety policies.
        </p>
      </div>

      <Card className="p-5 text-xs">
        <h3 className="text-sm font-semibold text-[#12304A]">System Architecture & Safety Disclosures</h3>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[#64748B]">
          <li>Database Provider: <strong className="text-[#12304A]">Neon Cloud PostgreSQL</strong> (zero local database dependency).</li>
          <li>Image Media Storage: <strong className="text-[#12304A]">Cloudinary Cloud Storage</strong> (zero local disk image storage).</li>
          <li>Human-in-the-Loop Guarantee: AI agents cannot reserve inventory or dispatch emergency vehicles autonomously.</li>
          <li>Demonstrator Notice: Synthetic Hyderabad flood figures are for software evaluation only.</li>
        </ul>
      </Card>

      {isAdmin && (
        <Card>
          <CardHeader title="Operator Accounts & RBAC Roles" />
          <div className="divide-y divide-[#E2E8F0]">
            {users.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs">
                <div>
                  <div className="font-semibold text-[#12304A]">{u.fullName}</div>
                  <div className="text-[#64748B]">{u.email}</div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={u.role?.name} />
                  {user?.role === 'SUPER_ADMIN' && (
                    <select
                      value={u.role?.name ?? ''}
                      disabled={u.id === user.id || (roleMutation.isPending && roleMutation.variables?.id === u.id)}
                      title={u.id === user.id ? 'You cannot change your own role' : undefined}
                      onChange={(e) => roleMutation.mutate({ id: u.id, role: e.target.value })}
                      className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-xs text-[#12304A]"
                    >
                      <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                      <option value="EMERGENCY_COORDINATOR">EMERGENCY_COORDINATOR</option>
                      <option value="LOGISTICS_MANAGER">LOGISTICS_MANAGER</option>
                      <option value="WAREHOUSE_MANAGER">WAREHOUSE_MANAGER</option>
                      <option value="FIELD_OPERATOR">FIELD_OPERATOR</option>
                      <option value="VIEWER">VIEWER</option>
                    </select>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
