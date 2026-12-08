import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import {
  AffectedZoneRecord,
  DriverRecord,
  RoadHazardRecord,
  RoutePlanResult,
  RouteRecord,
  VehicleRecord,
  WarehouseRecord,
} from '../lib/types';
import { toast } from '../lib/toast';
import { ACTION_ROLES, hasRole } from '../lib/rbac';
import { useAuthStore } from '../store/authStore';
import { Button, Card, CardHeader, StatusBadge, SimulatedBadge } from '../components/ui/primitives';

export function FleetPage() {
  const role = useAuthStore((s) => s.user?.role);
  const canUpdateFleet = hasRole(role, ACTION_ROLES.updateFleetStatus);
  const queryClient = useQueryClient();
  const { data: vehicles = [] } = useQuery({
    queryKey: ['fleet'],
    queryFn: () => apiFetch<VehicleRecord[]>('/fleet'),
  });
  const { data: drivers = [] } = useQuery({
    queryKey: ['drivers'],
    queryFn: () => apiFetch<DriverRecord[]>('/drivers'),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/fleet/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: (_res, { status }) => {
      toast.success(status === 'MAINTENANCE' ? 'Vehicle marked for maintenance.' : 'Vehicle restored to service.');
      queryClient.invalidateQueries({ queryKey: ['fleet'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
  const updatingVehicleId = statusMutation.isPending ? statusMutation.variables?.id : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#12304A]">Fleet & Drivers Management</h1>
        <p className="text-xs text-[#64748B]">
          Vehicle carrying capacities, water-fording capabilities, GPS freshness, and double-booking prevention.
        </p>
      </div>

      <Card>
        <CardHeader title="Vehicles" />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
              <tr>
                <th className="px-4 py-3">Reg No</th>
                <th className="px-4 py-3">Vehicle</th>
                <th className="px-4 py-3">Max Weight</th>
                <th className="px-4 py-3">Water Fording</th>
                <th className="px-4 py-3">Driver</th>
                <th className="px-4 py-3">GPS</th>
                <th className="px-4 py-3">Status</th>
                {canUpdateFleet && <th className="px-4 py-3">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {vehicles.map((v) => (
                <tr key={v.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-4 py-3 font-mono font-semibold text-[#2563EB]">{v.registrationNo}</td>
                  <td className="px-4 py-3 font-medium text-[#12304A]">{v.name}</td>
                  <td className="px-4 py-3 font-mono">{Number(v.maxWeightKg ?? 0).toLocaleString()} kg</td>
                  <td className="px-4 py-3">{v.waterFordingCapable ? 'Yes (4x4)' : 'No'}</td>
                  <td className="px-4 py-3 text-[#64748B]">{v.assignedDriver?.fullName || 'Unassigned'}</td>
                  <td className="px-4 py-3"><StatusBadge status={v.gpsStatus} /></td>
                  <td className="px-4 py-3"><StatusBadge status={v.status} /></td>
                  {canUpdateFleet && (
                    <td className="px-4 py-3">
                      {v.status === 'AVAILABLE' ? (
                        <Button size="sm" variant="secondary" disabled={updatingVehicleId === v.id} onClick={() => statusMutation.mutate({ id: v.id, status: 'MAINTENANCE' })}>
                          Mark Breakdown
                        </Button>
                      ) : v.status === 'MAINTENANCE' ? (
                        <Button size="sm" variant="success" disabled={updatingVehicleId === v.id} onClick={() => statusMutation.mutate({ id: v.id, status: 'AVAILABLE' })}>
                          Restore
                        </Button>
                      ) : null}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <CardHeader title="Drivers Roster" />
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {drivers.map((d) => (
            <div key={d.id} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#12304A]">{d.fullName}</span>
                <StatusBadge status={d.status} />
              </div>
              <div className="mt-1 text-[#64748B]">{d.employeeCode} • {d.phone}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function RoutesPage() {
  const role = useAuthStore((s) => s.user?.role);
  const canPlanRoute = hasRole(role, ACTION_ROLES.planRoute);
  const canToggleHazard = hasRole(role, ACTION_ROLES.toggleRoadHazard);
  const queryClient = useQueryClient();
  const [warehouseId, setWarehouseId] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [planResult, setPlanResult] = useState<RoutePlanResult | null>(null);

  const { data: warehouses = [] } = useQuery({ queryKey: ['warehouses'], queryFn: () => apiFetch<WarehouseRecord[]>('/warehouses') });
  const { data: zones = [] } = useQuery({ queryKey: ['zones'], queryFn: () => apiFetch<AffectedZoneRecord[]>('/affected-zones') });
  const { data: hazards = [] } = useQuery({ queryKey: ['road-hazards'], queryFn: () => apiFetch<RoadHazardRecord[]>('/road-hazards') });
  const { data: routes = [] } = useQuery({ queryKey: ['routes'], queryFn: () => apiFetch<RouteRecord[]>('/routes') });

  const planRouteMutation = useMutation({
    mutationFn: () =>
      apiFetch<RoutePlanResult>('/routes/plan', {
        method: 'POST',
        body: JSON.stringify({ warehouseId, affectedZoneId: zoneId }),
      }),
    onMutate: () => setPlanResult(null),
    onSuccess: (res) => {
      setPlanResult(res);
      queryClient.invalidateQueries({ queryKey: ['routes'] });
    },
  });

  const hazardToggle = useMutation({
    mutationFn: ({ id, hazardStatus }: { id: string; hazardStatus: string }) =>
      apiFetch(`/road-hazards/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ hazardStatus }),
      }),
    onSuccess: (_res, { hazardStatus }) => {
      toast.success(`Road segment marked ${hazardStatus.replace(/_/g, ' ').toLowerCase()}.`);
      queryClient.invalidateQueries({ queryKey: ['road-hazards'] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#12304A]">Route Planning & Road Hazards</h1>
        <p className="text-xs text-[#64748B]">
          OSRM route computation overlaid with verified/simulated road hazards. OSRM routes are never assumed safe without hazard validation.
        </p>
      </div>

      {canPlanRoute && (
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-[#12304A]">Compute Hazard-Filtered Route</h3>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <select
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#12304A]"
            >
              <option value="">Select Warehouse...</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
            <select
              value={zoneId}
              onChange={(e) => setZoneId(e.target.value)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#12304A]"
            >
              <option value="">Select Affected Zone...</option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>{z.name}</option>
              ))}
            </select>
            <Button
              onClick={() => planRouteMutation.mutate()}
              disabled={!warehouseId || !zoneId || planRouteMutation.isPending}
            >
              {planRouteMutation.isPending ? 'Computing...' : 'Plan Safe Route'}
            </Button>
          </div>

          {planResult && (
            <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs">
              <div className="font-semibold text-[#2563EB]">
                Distance: {planResult.route?.distanceKm ?? '-'} km • ETA: {planResult.route?.estimatedMinutes ?? '-'} min • Source: {planResult.route?.providerSource ?? 'N/A'}
              </div>
              <div className="mt-1 text-[#12304A]">
                Excluded Hazardous Roads: {(planResult.excludedRoads || []).length} • Caution Warnings: {(planResult.warnings || []).length}
              </div>
            </div>
          )}
        </Card>
      )}

      <Card>
        <CardHeader title="Road Hazard Registry" subtitle="Blocked, Flooded, Restricted, Unknown, and Verified Open segments" />
        <div className="divide-y divide-[#E2E8F0]">
          {hazards.map((h) => (
            <div key={h.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[#12304A]">{h.name}</span>
                  <SimulatedBadge isSimulated={h.isSimulated} />
                </div>
                <div className="mt-0.5 text-[#64748B]">{h.notes} • Source: {h.source}</div>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={h.hazardStatus} />
                {canToggleHazard && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={hazardToggle.isPending && hazardToggle.variables?.id === h.id}
                    onClick={() =>
                      hazardToggle.mutate({
                        id: h.id,
                        hazardStatus: h.hazardStatus === 'BLOCKED' ? 'VERIFIED_OPEN' : 'BLOCKED',
                      })
                    }
                  >
                    Toggle Blocked/Open
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader title="Computed Routes History" />
        <div className="divide-y divide-[#E2E8F0]">
          {routes.slice(0, 10).map((r) => (
            <div key={r.id} className="flex items-center justify-between px-5 py-3 text-xs">
              <div>
                <span className="font-semibold text-[#12304A]">{r.warehouse?.name} → {r.affectedZone?.name}</span>
                <div className="text-[#64748B]">{r.distanceKm} km • {r.estimatedMinutes} min • {r.providerSource}</div>
              </div>
              <StatusBadge status={r.isFeasible ? 'AVAILABLE' : 'BLOCKED'} />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
