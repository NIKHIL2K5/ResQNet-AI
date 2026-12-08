import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { Cpu, ArrowRight } from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  AgentExecutionRecord,
  AgentHealthResponse,
  WorkflowRunRecord,
} from '../lib/types';
import { StaggerReveal } from '../lib/motion';
import { Card, CardHeader, StatusBadge } from '../components/ui/primitives';

const WORKFLOW_STATES = [
  'INCIDENT_RECEIVED',
  'INCIDENT_VALIDATED',
  'ASSESSMENT_COMPLETED',
  'RESOURCE_AND_FLEET_DISCOVERY',
  'ROUTE_VALIDATION',
  'PLAN_GENERATION',
  'POLICY_VALIDATION',
  'HUMAN_APPROVAL_PENDING',
  'APPROVED',
  'DELIVERY_CREATED',
  'DELIVERED',
];

export function AICommandCenterPage() {
  const { data: workflows = [], isLoading } = useQuery({
    queryKey: ['workflows'],
    queryFn: () => apiFetch<WorkflowRunRecord[]>('/agents/workflows'),
    refetchInterval: 8000,
  });

  const latest = workflows[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#12304A]">AI Command Center</h1>
          <p className="text-xs text-[#64748B]">
            8-Agent orchestration graph, provider/model telemetry, failover explanations, and deterministic safety fallbacks.
          </p>
        </div>
        <Link
          to="/provider-health"
          className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#2563EB] shadow-sm hover:bg-[#F8FAFC]"
        >
          View Provider Health & Circuit Breakers →
        </Link>
      </div>

      {/* State Machine Graph */}
      <Card className="p-5">
        <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
          Explicit Workflow State Machine {latest ? `• Active State: ${latest.currentState}` : ''}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {WORKFLOW_STATES.map((st, idx) => {
            const active = latest?.currentState === st;
            return (
              <React.Fragment key={st}>
                <div
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                    active
                      ? 'border-[#2563EB] bg-blue-50 text-[#2563EB] ring-2 ring-[#2563EB]/20'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                  }`}
                >
                  {st.replace(/_/g, ' ')}
                </div>
                {idx < WORKFLOW_STATES.length - 1 && <ArrowRight className="h-3 w-3 text-[#94A3B8]" />}
              </React.Fragment>
            );
          })}
        </div>
      </Card>

      {isLoading ? (
        <div className="text-xs text-[#64748B]">Loading agent workflows...</div>
      ) : workflows.length === 0 ? (
        <Card className="p-6 text-xs text-[#64748B]">
          No workflows executed yet. Trigger a Multi-Agent Relief Plan from any Incident details page.
        </Card>
      ) : (
        <div className="space-y-5">
          {workflows.map((wf) => (
            <Card key={wf.id}>
              <CardHeader
                title={`Workflow ${wf.id.slice(0, 8)} — ${wf.incident?.title || ''}`}
                subtitle={`Started ${new Date(wf.startedAt).toLocaleString()} • Steps: ${wf.stepCount}/${wf.maxSteps}`}
                action={
                  <div className="flex items-center gap-2">
                    {wf.aiUnavailable && <StatusBadge status="AI_UNAVAILABLE" />}
                    <StatusBadge status={wf.currentState} />
                  </div>
                }
              />
              <StaggerReveal className="grid grid-cols-1 gap-3 p-5 md:grid-cols-2 xl:grid-cols-4">
                {(wf.executions || []).map((ex: AgentExecutionRecord) => (
                  <Link
                    key={ex.id}
                    to={`/ai-command/executions/${ex.id}`}
                    className="gsap-item resq-surface-interactive rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#12304A]">
                        <Cpu className="h-3.5 w-3.5 text-[#2563EB]" />
                        {ex.agentName}
                      </div>
                      <StatusBadge status={ex.status} />
                    </div>
                    <div className="mt-2 space-y-1 text-[11px] text-[#64748B]">
                      <div>Provider: <span className="font-medium text-[#12304A]">{ex.providerUsed || 'None (Deterministic)'}</span></div>
                      <div>Model: <span className="font-medium text-[#12304A]">{ex.modelUsed || 'Rule Engine'}</span></div>
                      <div>Duration: <span className="font-mono font-medium text-[#12304A]">{ex.latencyMs} ms</span> • Retries: {ex.retryCount}</div>
                      {ex.fallbackUsed && (
                        <div className="text-amber-700">Fallback: {ex.fallbackReason || 'Triggered'}</div>
                      )}
                    </div>
                  </Link>
                ))}
              </StaggerReveal>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function AgentExecutionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: ex, isLoading, isError, error } = useQuery({
    queryKey: ['agent-execution', id],
    queryFn: () => apiFetch<AgentExecutionRecord>(`/agents/executions/${id}`),
    enabled: Boolean(id),
  });

  if (isError && !ex) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-xs text-[#DC2626]">
        Unable to load this execution trace: {error instanceof Error ? error.message : 'Backend unavailable'}
      </div>
    );
  }

  if (isLoading || !ex) {
    return <div className="p-6 text-xs text-[#64748B]">Loading execution trace...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#12304A]">Agent Execution Details: {ex.agentName}</h1>
          <p className="text-xs text-[#64748B]">Execution ID: {ex.id} • Workflow: {ex.workflowId}</p>
        </div>
        <StatusBadge status={ex.status} />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <Card className="p-4 text-xs"><div className="text-[#64748B]">Provider</div><div className="mt-1 font-bold text-[#12304A]">{ex.providerUsed || 'Deterministic'}</div></Card>
        <Card className="p-4 text-xs"><div className="text-[#64748B]">Model</div><div className="mt-1 font-bold text-[#12304A]">{ex.modelUsed || 'N/A'}</div></Card>
        <Card className="p-4 text-xs"><div className="text-[#64748B]">Latency</div><div className="mt-1 font-mono font-bold text-[#2563EB]">{ex.latencyMs} ms</div></Card>
        <Card className="p-4 text-xs"><div className="text-[#64748B]">Fallback Used</div><div className="mt-1 font-bold text-amber-600">{ex.fallbackUsed ? 'Yes' : 'No'}</div></Card>
      </div>

      {ex.fallbackReason && (
        <Card className="border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
          <strong>Failover / Fallback Reason:</strong> {ex.fallbackReason}
        </Card>
      )}

      <Card>
        <CardHeader title="Validated Structured Output" />
        <pre className="overflow-auto bg-[#F8FAFC] p-5 font-mono text-xs text-[#12304A]">
          {JSON.stringify(ex.outputSummary, null, 2)}
        </pre>
      </Card>
    </div>
  );
}

export function ProviderHealthPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['provider-health'],
    queryFn: () => apiFetch<AgentHealthResponse>('/agents/health'),
    refetchInterval: 10000,
  });

  if (isLoading) return <div className="p-6 text-xs text-[#64748B]">Loading provider health...</div>;
  if (error || !data) {
    return (
      <Card className="p-6 text-xs text-amber-700">
        Provider health unavailable (Admin / Coordinator / Logistics access required, or AI service offline).
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#12304A]">Multi-Provider AI Gateway Health</h1>
        <p className="text-xs text-[#64748B]">
          Sanitized provider status, circuit breaker states, and daily usage budgets (API keys are never exposed).
        </p>
      </div>

      {data.aiServiceOnline === false ? (
        <Card className="border-red-200 bg-red-50 p-5 text-xs text-[#DC2626]">
          Python AI Service is currently unreachable ({data.error}). Backend deterministic optimization remains fully operational.
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card className="p-4 text-xs">
              <div className="text-[#64748B]">Configured Priority Order</div>
              <div className="mt-1 font-semibold text-[#2563EB]">{(data.priorityOrder || []).join(' → ')}</div>
            </Card>
            <Card className="p-4 text-xs">
              <div className="text-[#64748B]">Daily Requests Today</div>
              <div className="mt-1 font-mono text-lg font-bold text-[#12304A]">{data.totalRequestsToday} / {data.dailyBudget}</div>
            </Card>
            <Card className="p-4 text-xs">
              <div className="text-[#64748B]">Startup Warnings</div>
              <div className="mt-1 font-mono text-lg font-bold text-amber-600">{(data.startupWarnings || []).length}</div>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {(data.providers || []).map((p) => (
              <Card key={p.provider} interactive className="p-5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold uppercase text-[#12304A]">{p.provider}</span>
                  <StatusBadge status={p.configured ? p.circuitBreaker?.state || 'CLOSED' : 'UNCONFIGURED'} />
                </div>
                <div className="mt-2 space-y-1 text-[#64748B]">
                  <div>Model: <span className="font-mono text-[#12304A]">{p.defaultModel}</span></div>
                  <div>Optional Provider: {p.optional ? 'Yes (Trial/Promotional)' : 'No'}</div>
                  <div>Requests Today: {p.usageToday?.requestsToday || 0} (Success: {p.usageToday?.successesToday || 0}, Fail: {p.usageToday?.failuresToday || 0})</div>
                  {p.lastError && (
                    <div className="mt-2 rounded-lg border border-red-200 bg-red-50 p-2 text-[11px] text-[#DC2626]">
                      Last Error ({p.lastError.category}): {p.lastError.message}
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
