import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { Plus, CheckCircle2, CloudRain, Cpu, BookOpen, ShieldCheck, ShieldAlert } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import {
  AffectedZoneRecord,
  AgentExecutionRecord,
  AutonomyCheck,
  IncidentSummary,
  RagQueryResponse,
  ReliefPlanRecord,
  WeatherObservationRecord,
  WorkflowRunRecord,
} from '../lib/types';
import { ACTION_ROLES, PAGE_ROLES, hasRole } from '../lib/rbac';
import { useAuthStore } from '../store/authStore';
import {
  Button, Card, CardHeader, StatusBadge, SimulatedBadge, CloudinaryImageUploader,
} from '../components/ui/primitives';
import { RAGCitationsPanel } from '../components/rag/RAGCitationsPanel';

function formatIncidentError(error: unknown): string {
  if (error instanceof ApiError && error.status === 400 && error.details && typeof error.details === 'object') {
    const details = error.details as Record<string, unknown>;
    const messages = Object.entries(details).flatMap(([field, value]) =>
      Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').map((message) => `${field}: ${message}`) : []
    );
    if (messages.length) return messages.join(' ');
  }
  return error instanceof Error ? error.message : 'The incident request failed.';
}

export function IncidentsListPage() {
  const role = useAuthStore((s) => s.user?.role);
  const canReport = hasRole(role, ACTION_ROLES.reportIncident);
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    disasterType: 'URBAN_FLOOD',
    severity: 'HIGH',
    latitude: 17.385,
    longitude: 78.528,
    totalAffectedPopulation: 500,
    isSimulated: true,
    evidenceImageUrl: '',
    evidenceImagePublicId: '',
  });

  const { data: incidents = [], isLoading, isError, error: incidentsError } = useQuery({
    queryKey: ['incidents'],
    queryFn: () => apiFetch<IncidentSummary[]>('/incidents'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/incidents', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          evidenceImageUrl: form.evidenceImageUrl || undefined,
          evidenceImagePublicId: form.evidenceImagePublicId || undefined,
          zones: [
            {
              name: `${form.title.slice(0, 20)} Primary Zone`,
              code: `Z-${Date.now().toString(36).toUpperCase()}`,
              latitude: form.latitude,
              longitude: form.longitude,
              affectedPopulation: form.totalAffectedPopulation,
              severity: form.severity,
            },
          ],
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['incidents'] });
      setShowCreate(false);
      setErrorMsg(null);
    },
    onError: (err) => setErrorMsg(formatIncidentError(err)),
  });

  const submitIncident = () => {
    if (form.title.trim().length < 4) {
      setErrorMsg('Enter an incident title with at least 4 characters.');
      return;
    }
    if (form.description.trim().length < 8) {
      setErrorMsg('Enter a description with at least 8 characters.');
      return;
    }
    if (!Number.isFinite(form.latitude) || form.latitude < -90 || form.latitude > 90) {
      setErrorMsg('Latitude must be between -90 and 90.');
      return;
    }
    if (!Number.isFinite(form.longitude) || form.longitude < -180 || form.longitude > 180) {
      setErrorMsg('Longitude must be between -180 and 180.');
      return;
    }
    if (!Number.isInteger(form.totalAffectedPopulation) || form.totalAffectedPopulation < 0) {
      setErrorMsg('Affected population must be a whole number of 0 or more.');
      return;
    }
    createMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#12304A]">Incident Management</h1>
          <p className="text-xs text-[#64748B]">
            Report, confirm, and orchestrate multi-agent emergency response plans.
          </p>
        </div>
        {canReport && (
          <Button onClick={() => setShowCreate((v) => !v)}>
            <Plus className="h-4 w-4" /> Report Incident
          </Button>
        )}
      </div>

      {showCreate && (
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-[#12304A]">Report New Incident</h3>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <input
              placeholder="Incident title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#12304A]"
            />
            <select
              value={form.severity}
              onChange={(e) => setForm({ ...form, severity: e.target.value })}
              className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#12304A]"
            >
              <option value="LOW">LOW</option>
              <option value="MODERATE">MODERATE</option>
              <option value="HIGH">HIGH</option>
              <option value="CRITICAL">CRITICAL</option>
            </select>
            <input
              type="number"
              step="0.0001"
              placeholder="Latitude"
              value={form.latitude}
              onChange={(e) => setForm({ ...form, latitude: Number(e.target.value) })}
              className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#12304A]"
            />
            <input
              type="number"
              step="0.0001"
              placeholder="Longitude"
              value={form.longitude}
              onChange={(e) => setForm({ ...form, longitude: Number(e.target.value) })}
              className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#12304A]"
            />
            <input
              type="number"
              placeholder="Affected population"
              value={form.totalAffectedPopulation}
              onChange={(e) => setForm({ ...form, totalAffectedPopulation: Number(e.target.value) })}
              className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#12304A]"
            />
            <label className="flex items-center gap-2 text-xs text-[#64748B]">
              <input
                type="checkbox"
                checked={form.isSimulated}
                onChange={(e) => setForm({ ...form, isSimulated: e.target.checked })}
              />
              Mark as Simulated Scenario Data
            </label>
            <textarea
              placeholder="Incident description..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="md:col-span-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#12304A]"
              rows={3}
            />
            <div className="md:col-span-2">
              <CloudinaryImageUploader
                folder="incidents"
                onUploaded={({ url, publicId }) =>
                  setForm({ ...form, evidenceImageUrl: url, evidenceImagePublicId: publicId })
                }
              />
            </div>
          </div>
          {errorMsg && <p className="mt-3 text-xs text-[#DC2626]">{errorMsg}</p>}
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button onClick={submitIncident} disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Creating...' : 'Submit Incident'}
            </Button>
          </div>
        </Card>
      )}

      <Card>
        <CardHeader title="Active & Historical Incidents" />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Population</th>
                <th className="px-4 py-3">Zones</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {isLoading ? (
                <tr><td colSpan={7} className="px-4 py-6 text-[#64748B]">Loading incidents...</td></tr>
              ) : isError ? (
                <tr><td colSpan={7} className="px-4 py-6 text-[#DC2626]">{formatIncidentError(incidentsError)}</td></tr>
              ) : (
                incidents.map((inc) => (
                  <tr key={inc.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3 font-mono font-semibold text-[#2563EB]">
                      <Link to={`/incidents/${inc.id}`} className="hover:underline">
                        {inc.code}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-[#12304A]">
                      <div className="flex items-center gap-2 font-medium">
                        <span>{inc.title}</span>
                        <SimulatedBadge isSimulated={inc.isSimulated} />
                      </div>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={inc.severity} /></td>
                    <td className="px-4 py-3"><StatusBadge status={inc.status} /></td>
                    <td className="px-4 py-3 font-mono tabular-nums">{inc.totalAffectedPopulation.toLocaleString()}</td>
                    <td className="px-4 py-3 font-mono">{inc.affectedZones?.length || 0}</td>
                    <td className="px-4 py-3">
                      <Link to={`/incidents/${inc.id}`} className="font-semibold text-[#2563EB] hover:underline">
                        Inspect & Run AI →
                      </Link>
                    </td>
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

export function IncidentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const role = useAuthStore((s) => s.user?.role);
  const canConfirm = hasRole(role, ACTION_ROLES.confirmIncident);
  const canAssess = hasRole(role, ACTION_ROLES.runAssessment);
  const canGeneratePlan = hasRole(role, ACTION_ROLES.generatePlan);
  const canApprovals = hasRole(role, PAGE_ROLES['/approvals']);
  const canAiCommand = hasRole(role, PAGE_ROLES['/ai-command']);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [sopGuidance, setSopGuidance] = useState<RagQueryResponse | null>(null);
  const [autonomyMode, setAutonomyMode] = useState<'HUMAN_IN_THE_LOOP' | 'BOUNDED_AUTONOMY'>('HUMAN_IN_THE_LOOP');

  const sopMutation = useMutation({
    mutationFn: () => apiFetch<RagQueryResponse>(`/incidents/${id}/rag-guidance`),
    onSuccess: (data) => setSopGuidance(data),
  });

  const { data: incident, isLoading, isError, error: incidentError } = useQuery({
    queryKey: ['incidents', id],
    queryFn: () => apiFetch<IncidentSummary>(`/incidents/${id}`),
    enabled: Boolean(id),
  });

  const confirmMutation = useMutation({
    mutationFn: () => apiFetch(`/incidents/${id}/confirm`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['incidents', id] });
      setActionMsg('Incident confirmed.');
    },
  });

  const assessMutation = useMutation({
    mutationFn: () =>
      apiFetch('/assessments/run', {
        method: 'POST',
        body: JSON.stringify({ incidentId: id, fetchLiveWeather: true, planningPeriodDays: 3 }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['incidents', id] });
      setActionMsg('Weather-aware deterministic assessment completed.');
    },
  });

  const planMutation = useMutation({
    mutationFn: () =>
      apiFetch<ReliefPlanRecord>('/relief-plans/generate', {
        method: 'POST',
        body: JSON.stringify({ incidentId: id, planningPeriodDays: 3, fallbackEnabled: true, autonomyMode }),
      }),
    onSuccess: (result: ReliefPlanRecord) => {
      queryClient.invalidateQueries({ queryKey: ['incidents', id] });
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
      queryClient.invalidateQueries({ queryKey: ['relief-plans'] });
      queryClient.invalidateQueries({ queryKey: ['relief-orders'] });
      queryClient.invalidateQueries({ queryKey: ['deliveries'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      const decision = result?.supervisorSummary?.autonomyDecision;
      setActionMsg(decision?.summary || 'Multi-Agent Relief Plan generated and queued for human approval.');
    },
  });

  if (isError && !incident) {
    return (
      <div className="mx-auto mt-8 max-w-lg rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-[#DC2626]">
        <div className="font-semibold">Unable to load this incident.</div>
        <div className="mt-1 text-xs">{incidentError instanceof Error ? incidentError.message : 'Backend unavailable'}</div>
        <Link to="/incidents" className="mt-4 inline-block text-xs font-semibold text-[#2563EB] underline">
          Back to Incidents
        </Link>
      </div>
    );
  }

  if (isLoading || !incident) {
    return <div className="p-6 text-sm text-[#64748B]">Loading incident command details...</div>;
  }

  const latestAutonomyDecision = (incident.reliefPlans || [])
    .find((plan: ReliefPlanRecord) => plan.supervisorSummary?.autonomyDecision)?.supervisorSummary?.autonomyDecision;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-[#2563EB]">{incident.code}</span>
            <SimulatedBadge isSimulated={incident.isSimulated} />
            <StatusBadge status={incident.severity} />
            <StatusBadge status={incident.status} />
          </div>
          <h1 className="mt-1 text-xl font-bold text-[#12304A]">{incident.title}</h1>
          <p className="mt-1 max-w-3xl text-xs text-[#64748B]">{incident.description}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canConfirm && incident.status === 'REPORTED' && (
            <Button variant="secondary" onClick={() => confirmMutation.mutate()} disabled={confirmMutation.isPending}>
              <CheckCircle2 className="h-4 w-4" /> Confirm Incident
            </Button>
          )}
          {canAssess && (
            <Button variant="secondary" onClick={() => assessMutation.mutate()} disabled={assessMutation.isPending || planMutation.isPending}>
              <CloudRain className="h-4 w-4 text-[#0D9488]" />
              {assessMutation.isPending ? 'Assessing...' : 'Run Assessment + Open-Meteo'}
            </Button>
          )}
          {canGeneratePlan && (
            <Button onClick={() => planMutation.mutate()} disabled={planMutation.isPending || assessMutation.isPending}>
              <Cpu className="h-4 w-4" />
              {planMutation.isPending ? 'Coordinating Response...' : autonomyMode === 'BOUNDED_AUTONOMY' ? 'Run Bounded Autonomous Coordination' : 'Run Multi-Agent Relief Plan'}
            </Button>
          )}
          <Button variant="secondary" onClick={() => sopMutation.mutate()} disabled={sopMutation.isPending}>
            <BookOpen className="h-4 w-4 text-[#0D9488]" />
            {sopMutation.isPending ? 'Retrieving SOPs...' : 'Retrieve SOP Guidance'}
          </Button>
        </div>
      </div>

      {canGeneratePlan && <Card className="border border-blue-100 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-[#12304A]">Coordination Mode</div>
            <p className="mt-1 max-w-3xl text-[11px] leading-relaxed text-[#64748B]">
              Bounded autonomy may reserve demo inventory and create dispatch-ready deliveries only for simulated incidents after every policy check passes. All other plans stay in the Approval Center.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${autonomyMode === 'HUMAN_IN_THE_LOOP' ? 'border-blue-300 bg-blue-50 text-[#12304A]' : 'border-[#E2E8F0] bg-white text-[#64748B]'}`}>
              <input type="radio" name="coordination-mode" value="HUMAN_IN_THE_LOOP" checked={autonomyMode === 'HUMAN_IN_THE_LOOP'} onChange={() => setAutonomyMode('HUMAN_IN_THE_LOOP')} />
              Human approval
            </label>
            <label className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${autonomyMode === 'BOUNDED_AUTONOMY' ? 'border-teal-300 bg-teal-50 text-[#0F766E]' : 'border-[#E2E8F0] bg-white text-[#64748B]'}`}>
              <input type="radio" name="coordination-mode" value="BOUNDED_AUTONOMY" checked={autonomyMode === 'BOUNDED_AUTONOMY'} onChange={() => setAutonomyMode('BOUNDED_AUTONOMY')} />
              <ShieldCheck className="h-3.5 w-3.5" /> Bounded autonomy
            </label>
          </div>
        </div>
      </Card>}

      {sopGuidance && (
        <Card className="p-5 text-xs">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-semibold text-[#12304A]">
              Incident SOP Guidance ({sopGuidance.provider} / {sopGuidance.model})
            </span>
            <StatusBadge status={sopGuidance.evidenceFound ? 'EVIDENCE_VERIFIED' : 'LIMITED_EVIDENCE'} />
          </div>
          <p className="mb-3 whitespace-pre-wrap text-[#12304A]">{sopGuidance.answer}</p>
          <RAGCitationsPanel
            citations={sopGuidance.citations || []}
            missingInformation={sopGuidance.missingInformation || []}
            uncertainty={sopGuidance.uncertainty ?? undefined}
            title="Incident Response SOP Citations"
          />
        </Card>
      )}

      {actionMsg && (
        <div className="flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs text-[#0D9488]">
          <span className="font-medium">{actionMsg}</span>
          {canApprovals && (
            <button onClick={() => navigate('/approvals')} className="font-semibold underline">
              Open Approval Center →
            </button>
          )}
        </div>
      )}

      {latestAutonomyDecision && <Card className="overflow-hidden border border-teal-100">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-teal-100 bg-gradient-to-r from-teal-50 to-white px-5 py-4">
          <div className="flex items-center gap-2">
            {latestAutonomyDecision.autoExecute ? <ShieldCheck className="h-5 w-5 text-teal-700" /> : <ShieldAlert className="h-5 w-5 text-amber-600" />}
            <div>
              <h2 className="text-sm font-semibold text-[#12304A]">Autonomy Guardrail Review</h2>
              <p className="mt-0.5 text-[11px] text-[#64748B]">{latestAutonomyDecision.mode?.replace(/_/g, ' ')}</p>
            </div>
          </div>
          <StatusBadge status={latestAutonomyDecision.autoExecute ? 'AUTO EXECUTED' : 'HUMAN REVIEW'} />
        </div>
        <div className="p-5">
          <p className="text-xs leading-relaxed text-[#12304A]">{latestAutonomyDecision.summary}</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {(latestAutonomyDecision.checks || []).map((check: AutonomyCheck) => (
              <div key={check.id} className={`rounded-xl border p-3 ${check.passed ? 'border-teal-100 bg-teal-50/50' : 'border-amber-100 bg-amber-50/60'}`}>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#12304A]">
                  {check.passed ? <CheckCircle2 className="h-3.5 w-3.5 text-teal-700" /> : <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />}
                  {check.label}
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-[#64748B]">{check.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </Card>}

      {incident.evidenceImageUrl && (
        <Card className="p-4">
          <div className="mb-2 text-xs font-semibold text-[#12304A]">Cloudinary Incident Evidence Photo</div>
          <img src={incident.evidenceImageUrl} alt="Incident Evidence" className="max-h-56 rounded-xl object-cover" />
        </Card>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Affected Zones & Priority Scores" subtitle="Weighted urgency, population, risk & access vulnerability" />
          <div className="divide-y divide-[#E2E8F0]">
            {(incident.affectedZones || []).map((z: AffectedZoneRecord) => (
              <div key={z.id} className="flex items-center justify-between px-5 py-3 text-xs">
                <div>
                  <div className="font-semibold text-[#12304A]">{z.name}</div>
                  <div className="text-[#64748B]">
                    Pop: {z.affectedPopulation} • Vulnerable: {z.vulnerableCount}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono font-bold text-[#2563EB]">Priority {Number(z.priorityScore ?? 0).toFixed(2)}</div>
                  <StatusBadge status={z.severity} />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Weather Observations (Live Open-Meteo vs Simulated)" />
          <div className="divide-y divide-[#E2E8F0]">
            {(incident.weatherObservations || []).map((w: WeatherObservationRecord) => (
              <div key={w.id} className="px-5 py-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#12304A]">{w.source}</span>
                  <StatusBadge status={w.dataSource} />
                </div>
                <div className="mt-1 text-[#64748B]">
                  Temp: {w.temperatureC ?? '-'}°C • Precip: {w.precipitationMm ?? 0} mm • Wind: {w.windSpeedKmh ?? 0} km/h
                </div>
                <div className="mt-0.5 text-[11px] text-[#64748B]">
                  Observed: {new Date(w.observedAt).toLocaleString()} {w.isStale ? '(STALE)' : ''}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {canAiCommand && (
        <Card>
          <CardHeader title="Latest Multi-Agent Workflows" />
          <div className="divide-y divide-[#E2E8F0]">
            {(incident.workflows || []).map((wf: WorkflowRunRecord) => (
              <div key={wf.id} className="px-5 py-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-[#2563EB]">Workflow {String(wf.id ?? '').slice(0, 8)}</span>
                  <div className="flex items-center gap-2">
                    {wf.aiUnavailable && <StatusBadge status="AI_UNAVAILABLE" />}
                    <StatusBadge status={wf.currentState} />
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {(wf.executions || []).map((ex: AgentExecutionRecord) => (
                    <Link
                      key={ex.id}
                      to={`/ai-command/executions/${ex.id}`}
                      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 transition-colors hover:border-[#2563EB]/50"
                    >
                      <div className="font-semibold text-[#12304A]">{ex.agentName}</div>
                      <div className="mt-1 flex items-center justify-between">
                        <StatusBadge status={ex.status} />
                        <span className="font-mono text-[10px] text-[#64748B]">{ex.latencyMs}ms</span>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
