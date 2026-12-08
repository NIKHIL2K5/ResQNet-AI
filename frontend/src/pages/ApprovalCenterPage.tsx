import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, XCircle, Edit3, ShieldAlert } from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  AllocationEntry,
  ApprovalRecord,
  ExcludedResourceEntry,
  UnmetNeedEntry,
  VehicleAssignmentEntry,
} from '../lib/types';
import { Button, Card, CardHeader, StatusBadge, SimulatedBadge, ConfirmDialog } from '../components/ui/primitives';
import { RAGCitationsPanel } from '../components/rag/RAGCitationsPanel';

export function ApprovalCenterPage() {
  const queryClient = useQueryClient();
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [pendingConfirm, setPendingConfirm] = useState<{
    approvalId: string;
    decision: 'APPROVE' | 'REJECT' | 'REQUEST_MODIFICATION';
    planCode: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: approvals = [], isLoading } = useQuery({
    queryKey: ['approvals'],
    queryFn: () => apiFetch<ApprovalRecord[]>('/approvals'),
  });

  const decideMutation = useMutation({
    mutationFn: ({
      approvalId,
      decision,
      notes,
    }: {
      approvalId: string;
      decision: 'APPROVE' | 'REJECT' | 'REQUEST_MODIFICATION';
      notes?: string;
    }) =>
      apiFetch(`/approvals/${approvalId}/decide`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          notes,
          confirmedExecution: true,
          idempotencyKey: `apr-${approvalId}-${decision}`,
        }),
      }),
    onSuccess: () => {
      setPendingConfirm(null);
      setErrorMsg(null);
      queryClient.invalidateQueries();
    },
    onError: (err) => {
      setPendingConfirm(null);
      setErrorMsg(err instanceof Error ? err.message : 'Approval action failed');
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#12304A]">Human-in-the-Loop Approval Center</h1>
        <p className="text-xs text-[#64748B]">
          AI recommendations NEVER reserve inventory or dispatch vehicles automatically. Authorized human confirmation is required.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-[#DC2626]">
          {errorMsg}
        </div>
      )}

      {isLoading ? (
        <div className="text-xs text-[#64748B]">Loading approval requests...</div>
      ) : approvals.length === 0 ? (
        <Card className="p-6 text-xs text-[#64748B]">No approval requests queued.</Card>
      ) : (
        <div className="space-y-5">
          {approvals.map((apr) => {
            const plan = apr.reliefPlan;
            const allocations = plan?.allocatedResources || [];
            const vehicles = plan?.vehicleAssignments || [];
            const unmet = plan?.unmetDemand || [];
            const excluded = plan?.excludedRoads || [];
            const isPending = apr.status === 'PENDING';

            return (
              <Card key={apr.id} className="overflow-hidden">
                <CardHeader
                  title={`${plan?.code || 'PLAN'} — ${apr.incident?.title || ''}`}
                  subtitle={`AI Recommendation: ${apr.aiRecommendation || 'HUMAN_REVIEW'} • Expires: ${new Date(apr.expiresAt).toLocaleString()}`}
                  action={
                    <div className="flex items-center gap-2">
                      <SimulatedBadge isSimulated={apr.incident?.isSimulated} />
                      <StatusBadge status={apr.status} />
                    </div>
                  }
                />

                <div className="space-y-4 p-5 text-xs">
                  {plan?.aiExplanation && (
                    <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-[#12304A]">
                      <strong className="text-[#2563EB]">AI & Deterministic Explanation:</strong> {plan.aiExplanation}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div>
                      <div className="mb-2 font-semibold text-[#12304A]">Resource Allocations ({allocations.length})</div>
                      <div className="max-h-44 space-y-1.5 overflow-auto rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                        {allocations.map((a: AllocationEntry, i: number) => (
                          <div key={i} className="flex justify-between text-[11px] text-[#12304A]">
                            <span>{a.zoneName}: {a.itemName} ({a.warehouseName})</span>
                            <strong className="font-mono text-[#0D9488]">{a.quantity} {a.unit}</strong>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="mb-2 font-semibold text-[#12304A]">Vehicle Assignments ({vehicles.length})</div>
                      <div className="max-h-44 space-y-1.5 overflow-auto rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                        {vehicles.map((v: VehicleAssignmentEntry, i: number) => (
                          <div key={i} className="flex justify-between text-[11px] text-[#12304A]">
                            <span>{v.registrationNo} → {v.zoneName}</span>
                            <strong className="font-mono text-[#2563EB]">{v.assignedWeightKg}/{v.maxWeightKg} kg ({v.utilizationPct}%)</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {(unmet.length > 0 || excluded.length > 0) && (
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      {unmet.length > 0 && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                          <div className="flex items-center gap-1.5 font-semibold text-amber-800">
                            <ShieldAlert className="h-4 w-4 text-amber-600" /> Unmet Demand Warnings ({unmet.length})
                          </div>
                          {unmet.map((u: UnmetNeedEntry, i: number) => (
                            <div key={i} className="mt-1 text-[11px] text-amber-700">
                              {u.zoneName} — {u.category}: short by {u.unmetQuantity} {u.unit} ({u.reason})
                            </div>
                          ))}
                        </div>
                      )}
                      {excluded.length > 0 && (
                        <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                          <div className="font-semibold text-[#DC2626]">Excluded Hazardous Roads ({excluded.length})</div>
                          {excluded.map((r: ExcludedResourceEntry, i: number) => (
                            <div key={i} className="mt-1 text-[11px] text-red-700">
                              {r.name} ({r.status}): {r.reason}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <RAGCitationsPanel
                    citations={plan?.ragCitations || []}
                    missingInformation={
                      (plan?.ragCitations || []).length === 0
                        ? ['No relevant SOP citations attached. Verify operational procedures manually before approval.']
                        : []
                    }
                    uncertainty="Human coordinator review mandatory: RAG evidence never authorizes automatic approval or dispatch."
                    title="Knowledge Base Citations & Policy Evidence"
                  />

                  {isPending && (
                    <div className="border-t border-[#E2E8F0] pt-4">
                      <input
                        placeholder="Decision rationale / modification instructions..."
                        value={notesById[apr.id] || ''}
                        onChange={(e) => setNotesById((prev) => ({ ...prev, [apr.id]: e.target.value }))}
                        className="mb-3 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#12304A] focus:border-[#2563EB] focus:outline-none"
                      />
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="success"
                          onClick={() =>
                            setPendingConfirm({ approvalId: apr.id, decision: 'APPROVE', planCode: plan?.code || 'PLAN' })
                          }
                        >
                          <CheckCircle2 className="h-4 w-4" /> Approve & Reserve Inventory
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() =>
                            setPendingConfirm({
                              approvalId: apr.id,
                              decision: 'REQUEST_MODIFICATION',
                              planCode: plan?.code || 'PLAN',
                            })
                          }
                        >
                          <Edit3 className="h-4 w-4" /> Request Modification
                        </Button>
                        <Button
                          variant="danger"
                          onClick={() =>
                            setPendingConfirm({ approvalId: apr.id, decision: 'REJECT', planCode: plan?.code || 'PLAN' })
                          }
                        >
                          <XCircle className="h-4 w-4" /> Reject Plan
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={`Confirm ${pendingConfirm?.decision.replace(/_/g, ' ')} for ${pendingConfirm?.planCode}`}
        message={
          pendingConfirm?.decision === 'APPROVE'
            ? 'Confirming approval will transactionally reserve warehouse stock, assign fleet vehicles, and create relief orders and pending deliveries.'
            : 'Confirming this decision will transition the relief plan and notify operations without reserving stock.'
        }
        confirmLabel={decideMutation.isPending ? 'Executing...' : 'Confirm Decision'}
        variant={pendingConfirm?.decision === 'REJECT' ? 'danger' : pendingConfirm?.decision === 'APPROVE' ? 'success' : 'primary'}
        onConfirm={() => {
          if (!pendingConfirm) return;
          decideMutation.mutate({
            approvalId: pendingConfirm.approvalId,
            decision: pendingConfirm.decision,
            notes: notesById[pendingConfirm.approvalId],
          });
        }}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
}
