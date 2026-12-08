import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import {
  DeliveryEventRecord,
  DeliveryRecord,
  ReliefOrderItemRecord,
  ReliefOrderRecord,
  ReliefPlanRecord,
} from '../lib/types';
import { toast } from '../lib/toast';
import { ACTION_ROLES, PAGE_ROLES, hasRole } from '../lib/rbac';
import { useAuthStore } from '../store/authStore';
import { Button, Card, CardHeader, StatusBadge, SimulatedBadge, CloudinaryImageUploader, ConfirmDialog } from '../components/ui/primitives';
import { RAGCitationsPanel } from '../components/rag/RAGCitationsPanel';

export function ReliefPlansPage() {
  const role = useAuthStore((s) => s.user?.role);
  const canApprovals = hasRole(role, PAGE_ROLES['/approvals']);
  const { data: plans = [], isLoading } = useQuery({
    queryKey: ['relief-plans'],
    queryFn: () => apiFetch<ReliefPlanRecord[]>('/relief-plans'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#12304A]">Relief Distribution Plans</h1>
        <p className="text-xs text-[#64748B]">
          Deterministic demand allocations, unmet demand reports, excluded hazardous roads, and explainable rationale.
        </p>
      </div>

      {isLoading ? (
        <div role="status" aria-busy="true" className="space-y-4">
          <span className="sr-only">Loading relief plans</span>
          {[0, 1, 2].map((item) => (
            <Card key={item} aria-hidden="true" className="overflow-hidden p-5">
              <div className="animate-pulse space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div className="h-5 w-28 rounded-md bg-blue-100" />
                    <div className="h-5 w-20 rounded-full bg-slate-100" />
                    <div className="h-5 w-24 rounded-full bg-teal-50" />
                    <div className="h-5 w-24 rounded-full bg-slate-100" />
                  </div>
                  <div className="h-4 w-36 rounded bg-blue-50" />
                </div>
                <div className="h-3 w-2/3 max-w-md rounded bg-slate-100" />
                <div className="space-y-2 rounded-xl border border-slate-100 bg-slate-50/80 p-4">
                  <div className="h-3 w-full rounded bg-slate-100" />
                  <div className="h-3 w-4/5 rounded bg-slate-100" />
                </div>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {[0, 1, 2, 3].map((metric) => (
                    <div key={metric} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                      <div className="h-3 w-3/4 rounded bg-slate-100" />
                      <div className="mt-3 h-6 w-10 rounded bg-slate-200" />
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
                  <div className="h-4 w-52 rounded bg-slate-100" />
                  <div className="mt-3 grid gap-2 md:grid-cols-2">
                    <div className="h-12 rounded-lg bg-white" />
                    <div className="h-12 rounded-lg bg-white" />
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : plans.length === 0 ? (
        <Card className="p-6 text-xs text-[#64748B]">
          No relief plans generated yet. Go to an Incident and click "Run Multi-Agent Relief Plan".
        </Card>
      ) : (
        <div className="space-y-4">
          {plans.map((p) => (
            <Card key={p.id} className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-[#2563EB]">{p.code}</span>
                  <SimulatedBadge isSimulated={p.incident?.isSimulated} />
                  <StatusBadge status={p.status} />
                  <StatusBadge status={p.optimizationStatus} />
                </div>
                {canApprovals && (
                  <Link to="/approvals" className="text-xs font-semibold text-[#2563EB] hover:underline">
                    Review in Approval Center →
                  </Link>
                )}
              </div>
              <div className="mt-2 text-xs text-[#64748B]">
                Incident: <span className="font-semibold text-[#12304A]">{p.incident?.title}</span>
              </div>
              {p.aiExplanation && (
                <div className="mt-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#12304A]">
                  {p.aiExplanation}
                </div>
              )}
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs md:grid-cols-4">
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[#64748B]">Allocated Line Items</div>
                  <div className="mt-1 font-mono text-lg font-bold text-[#0D9488]">{(p.allocatedResources || []).length}</div>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[#64748B]">Unmet Demand Items</div>
                  <div className="mt-1 font-mono text-lg font-bold text-amber-600">{(p.unmetDemand || []).length}</div>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[#64748B]">Assigned Vehicles</div>
                  <div className="mt-1 font-mono text-lg font-bold text-[#2563EB]">{(p.vehicleAssignments || []).length}</div>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[#64748B]">Excluded Roads</div>
                  <div className="mt-1 font-mono text-lg font-bold text-[#DC2626]">{(p.excludedRoads || []).length}</div>
                </div>
              </div>
              <div className="mt-4">
                <RAGCitationsPanel
                  citations={p.ragCitations || []}
                  title="Supporting SOP Evidence Used Across Multi-Agent Workflow"
                  emptyText="No matching Knowledge Base SOP citations were recorded for this relief plan."
                />
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function ReliefOrdersPage() {
  const role = useAuthStore((s) => s.user?.role);
  const canCancelOrder = hasRole(role, ACTION_ROLES.cancelOrder);
  const queryClient = useQueryClient();
  const [cancelTarget, setCancelTarget] = useState<{ id: string; code: string } | null>(null);
  const { data: orders = [] } = useQuery({
    queryKey: ['relief-orders'],
    queryFn: () => apiFetch<ReliefOrderRecord[]>('/relief-orders'),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/relief-orders/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled by operations manager' }),
      }),
    onSuccess: () => {
      toast.success('Order cancelled and reserved stock released.');
      queryClient.invalidateQueries({ queryKey: ['relief-orders'] });
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      queryClient.invalidateQueries({ queryKey: ['deliveries'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onSettled: () => setCancelTarget(null),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#12304A]">Relief Orders</h1>
        <p className="text-xs text-[#64748B]">
          Orders generated transactionally after human plan approval, with idempotency protection.
        </p>
      </div>

      <Card>
        <CardHeader title="Authorized Relief Orders" />
        <div className="divide-y divide-[#E2E8F0]">
          {orders.length === 0 ? (
            <div className="p-6 text-xs text-[#64748B]">No relief orders created yet.</div>
          ) : (
            orders.map((o) => (
              <div key={o.id} className="p-5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-[#2563EB]">{o.orderCode}</span>
                    <span className="ml-2 text-[#12304A]">
                      {o.warehouse?.name} → {o.affectedZone?.name} ({o.totalWeightKg} kg)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={o.status} />
                    {canCancelOrder && o.status !== 'FULFILLED' && o.status !== 'CANCELLED' && (
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={cancelMutation.isPending && cancelMutation.variables === o.id}
                        onClick={() => setCancelTarget({ id: o.id, code: o.orderCode || o.orderNumber || o.id })}
                      >
                        Cancel & Release Stock
                      </Button>
                    )}
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(o.items || []).map((it: ReliefOrderItemRecord) => (
                    <span key={it.id} className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] text-[#12304A]">
                      {it.itemName}: <strong>{it.quantity}</strong> {it.unit}
                    </span>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </Card>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title={`Cancel order ${cancelTarget?.code ?? ''}?`}
        message="This cancels the relief order and releases its reserved warehouse stock. This cannot be undone."
        confirmLabel={cancelMutation.isPending ? 'Cancelling...' : 'Cancel Order'}
        variant="danger"
        onConfirm={() => {
          if (cancelTarget && !cancelMutation.isPending) cancelMutation.mutate(cancelTarget.id);
        }}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}

export function DeliveriesPage() {
  const role = useAuthStore((s) => s.user?.role);
  const canUpdateDelivery = hasRole(role, ACTION_ROLES.updateDelivery);
  const queryClient = useQueryClient();
  const [proofUrls, setProofUrls] = useState<Record<string, { url: string; publicId: string }>>({});

  const { data: deliveries = [] } = useQuery({
    queryKey: ['deliveries'],
    queryFn: () => apiFetch<DeliveryRecord[]>('/deliveries'),
    refetchInterval: 10000,
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status, proof }: { id: string; status: string; proof?: { url: string; publicId: string } }) =>
      apiFetch(`/deliveries/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          ...(proof ? { proofImageUrl: proof.url, proofImagePublicId: proof.publicId } : {}),
        }),
      }),
    onSuccess: (_res, { id, status }) => {
      toast.success(`Delivery updated: ${status.replace(/_/g, ' ').toLowerCase()}.`);
      if (status === 'DELIVERED') {
        setProofUrls((p) => {
          const next = { ...p };
          delete next[id];
          return next;
        });
      }
      queryClient.invalidateQueries({ queryKey: ['deliveries'] });
      queryClient.invalidateQueries({ queryKey: ['relief-orders'] });
      queryClient.invalidateQueries({ queryKey: ['fleet'] });
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
  const updatingDeliveryId = statusMutation.isPending ? statusMutation.variables?.id : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#12304A]">Real-Time Delivery Tracking</h1>
        <p className="text-xs text-[#64748B]">
          Track dispatched relief convoys, update field milestones, and attach Cloudinary proof-of-delivery photos.
        </p>
      </div>

      <div className="space-y-4">
        {deliveries.length === 0 ? (
          <Card className="p-6 text-xs text-[#64748B]">No active deliveries. Approve a plan in the Approval Center first.</Card>
        ) : (
          deliveries.map((d) => (
            <Card key={d.id} className="p-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[#2563EB]">{d.trackingCode}</span>
                    <StatusBadge status={d.status} />
                  </div>
                  <div className="mt-1 text-[#12304A]">
                    Vehicle: <strong>{d.vehicle?.registrationNo}</strong> ({d.vehicle?.name}) • Driver: {d.driver?.fullName || 'N/A'}
                  </div>
                  <div className="mt-0.5 text-[#64748B]">
                    Destination: {d.reliefOrder?.affectedZone?.name} • ETA: {d.etaMinutes ?? '-'} min
                  </div>
                </div>

                {canUpdateDelivery && (
                  <div className="flex flex-wrap gap-2">
                    {d.status === 'PENDING_DISPATCH' && (
                      <Button size="sm" disabled={updatingDeliveryId === d.id} onClick={() => statusMutation.mutate({ id: d.id, status: 'DISPATCHED' })}>
                        Dispatch Vehicle
                      </Button>
                    )}
                    {d.status === 'DISPATCHED' && (
                      <Button size="sm" disabled={updatingDeliveryId === d.id} onClick={() => statusMutation.mutate({ id: d.id, status: 'IN_TRANSIT' })}>
                        Mark In Transit
                      </Button>
                    )}
                    {(d.status === 'IN_TRANSIT' || d.status === 'ARRIVED') && (
                      <Button
                        size="sm"
                        variant="success"
                        disabled={updatingDeliveryId === d.id}
                        onClick={() => statusMutation.mutate({ id: d.id, status: 'DELIVERED', proof: proofUrls[d.id] })}
                      >
                        Confirm Delivered
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {canUpdateDelivery && d.status !== 'DELIVERED' && d.status !== 'CANCELLED' && (
                <div className="mt-3 max-w-sm">
                  <CloudinaryImageUploader
                    folder="deliveries"
                    onUploaded={(res) => setProofUrls((p) => ({ ...p, [d.id]: res }))}
                  />
                </div>
              )}

              {d.proofImageUrl && (
                <div className="mt-3">
                  <a href={d.proofImageUrl} target="_blank" rel="noreferrer" className="font-semibold text-[#0D9488] underline">
                    View Cloudinary Proof of Delivery
                  </a>
                </div>
              )}

              <div className="mt-3 border-t border-[#E2E8F0] pt-2">
                <div className="text-[11px] font-semibold text-[#64748B]">Delivery Events</div>
                <div className="mt-1 space-y-1">
                  {(d.events || []).slice(0, 4).map((ev: DeliveryEventRecord) => (
                    <div key={ev.id} className="text-[11px] text-[#64748B]">
                      [{new Date(ev.recordedAt).toLocaleTimeString()}] <strong className="text-[#12304A]">{ev.status}</strong> — {ev.notes}
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
