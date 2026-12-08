import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Sparkles, Send, Database, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { IncidentSummary, RagQueryResponse } from '../lib/types';
import { Button, Card, CardHeader, StatusBadge } from '../components/ui/primitives';
import { RAGCitationsPanel } from '../components/rag/RAGCitationsPanel';

const QUICK_PROMPTS = [
  {
    label: 'Flood Triage & Rain Thresholds',
    module: 'assessments',
    query: 'What rainfall and Musi basin thresholds trigger CRITICAL evacuation staging, and what is our current incident status?',
  },
  {
    label: 'FEFO Inventory & Potable Water Rules',
    module: 'warehouses',
    query: 'How should we allocate potable water and medical packs while excluding expired warehouse batches?',
  },
  {
    label: 'Flooded Causeway & Fleet Safety',
    module: 'deliveries',
    query: 'Which vehicles are permitted on flooded causeways, and what live road hazards currently restrict convoys?',
  },
  {
    label: 'Human Approval & Relief Governance',
    module: 'approvals',
    query: 'What checks must an Emergency Coordinator verify before approving an AI-generated relief plan?',
  },
];

export function AIAssistantPage() {
  const [query, setQuery] = useState(QUICK_PROMPTS[0].query);
  const [module, setModule] = useState<string>('ai_assistant');
  const [incidentId, setIncidentId] = useState<string>('');
  const [preferredProvider, setPreferredProvider] = useState<string>('');
  const [response, setResponse] = useState<RagQueryResponse | null>(null);

  const { data: incidents = [] } = useQuery({
    queryKey: ['incidents-mini'],
    queryFn: () => apiFetch<IncidentSummary[]>('/incidents?limit=25'),
  });

  const askMutation = useMutation({
    mutationFn: (payload: { query: string; module: string }) =>
      apiFetch<RagQueryResponse>('/rag/query', {
        method: 'POST',
        body: JSON.stringify({
          query: payload.query,
          module: payload.module,
          incidentId: incidentId || undefined,
          preferredProvider: preferredProvider || undefined,
          topK: 6,
        }),
      }),
    onSuccess: (data) => setResponse(data),
  });

  const runPrompt = (q = query, mod = module) => {
    if (!q.trim()) return;
    askMutation.mutate({ query: q, module: mod });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#12304A]">ResQNet Operational RAG Assistant</h1>
        <p className="text-xs text-[#64748B]">
          Centralized hybrid retrieval (Neon pgvector + full-text search) fused with live PostgreSQL operational telemetry. Strict citation enforcement — zero fabricated facts.
        </p>
      </div>

      {/* Starter prompts */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setQuery(p.query);
              setModule(p.module);
              runPrompt(p.query, p.module);
            }}
            className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#12304A] shadow-sm transition-colors hover:border-[#2563EB] hover:text-[#2563EB]"
          >
            {p.label}
          </button>
        ))}
      </div>

      <Card>
        <CardHeader
          title="Ask Evidence-Backed Operational Question"
          subtitle="Combines role-scoped SOP retrieval with live PostgreSQL incident, inventory, weather, and road-hazard data"
        />
        <div className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label htmlFor="module-focus" className="block text-[11px] font-semibold text-[#12304A]">Operational Module Focus</label>
              <select
                id="module-focus"
                value={module}
                onChange={(e) => setModule(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#12304A] focus:border-[#2563EB] focus:outline-none"
              >
                <option value="ai_assistant">General AI Assistant</option>
                <option value="incidents">Incident Management</option>
                <option value="assessments">Weather & Assessments</option>
                <option value="warehouses">Warehouse & Inventory</option>
                <option value="deliveries">Logistics & Deliveries</option>
                <option value="approvals">Approval Validation</option>
              </select>
            </div>
            <div>
              <label htmlFor="incident-context" className="block text-[11px] font-semibold text-[#12304A]">Target Incident Context (Optional)</label>
              <select
                id="incident-context"
                value={incidentId}
                onChange={(e) => setIncidentId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#12304A] focus:border-[#2563EB] focus:outline-none"
              >
                <option value="">All Active Incidents</option>
                {incidents.map((inc: IncidentSummary) => (
                  <option key={inc.id} value={inc.id}>
                    {inc.code} — {inc.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="provider-priority" className="block text-[11px] font-semibold text-[#12304A]">LLM Provider Priority Override</label>
              <select
                id="provider-priority"
                value={preferredProvider}
                onChange={(e) => setPreferredProvider(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#12304A] focus:border-[#2563EB] focus:outline-none"
              >
                <option value="">Auto Fallback (Gemini → Groq → Cloudflare → OpenRouter)</option>
                <option value="gemini">Gemini</option>
                <option value="groq">Groq</option>
                <option value="cloudflare">Cloudflare Workers AI</option>
                <option value="openrouter">OpenRouter</option>
              </select>
            </div>
          </div>

          <textarea
            rows={3}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask about SOP procedures, live warehouse availability, flooded road hazards, or triage protocols..."
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#12304A] focus:border-[#2563EB] focus:bg-white focus:outline-none"
          />

          <div className="flex items-center justify-between gap-3">
            <div className="text-[11px] text-[#64748B]">
              RBAC-enforced retrieval • Operational facts queried live from PostgreSQL
            </div>
            <Button
              variant="primary"
              disabled={askMutation.isPending || query.trim().length < 2}
              onClick={() => runPrompt()}
            >
              <Send className="h-3.5 w-3.5" />
              {askMutation.isPending ? 'Retrieving & Synthesizing...' : 'Run Evidence-Backed Query'}
            </Button>
          </div>
        </div>
      </Card>

      {askMutation.isError && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-[#DC2626]">
          <AlertTriangle className="h-4 w-4" />
          <span>{askMutation.error instanceof Error ? askMutation.error.message : 'Query failed'}</span>
        </div>
      )}

      {response && (
        <div className="space-y-5">
          <Card>
            <CardHeader
              title={response.intent === 'GENERAL_GREETING' ? 'ResQNet Assistant' : 'Synthesized Guidance & Operational Evidence'}
              subtitle={response.intent === 'GENERAL_GREETING' ? 'A conversational response; the knowledge base was not queried.' : `Intent: ${response.intent} • Provider: ${response.provider} (${response.model}) • Latency: ${response.latencyMs}ms`}
              action={response.intent === 'GENERAL_GREETING' ? null : (
                <div className="flex items-center gap-2">
                  {response.fallbackUsed && <StatusBadge status="FALLBACK" />}
                  <StatusBadge status={response.evidenceFound ? 'EVIDENCE_VERIFIED' : 'LIMITED_EVIDENCE'} />
                </div>
              )}
            />
            <div className="space-y-4 p-5 text-xs">
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 leading-relaxed text-[#12304A]">
                <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#2563EB]">
                  <Sparkles className="h-4 w-4" /> {response.intent === 'GENERAL_GREETING' ? 'ResQNet Assistant' : 'Evidence-Grounded Answer'}
                </div>
                <p className="whitespace-pre-wrap">{response.answer}</p>
              </div>

              {(response.factsFromOperationalDb?.length > 0 || response.recommendations?.length > 0) && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                    <div className="mb-2 flex items-center gap-1.5 font-semibold text-[#0D9488]">
                      <Database className="h-4 w-4" /> Live Neon PostgreSQL Operational Facts
                    </div>
                    {response.factsFromOperationalDb?.length > 0 ? (
                      <ul className="list-disc space-y-1 pl-4 text-[11px] text-[#12304A]">
                        {response.factsFromOperationalDb.map((f: string, i: number) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                    ) : (
                      <div className="text-[11px] text-[#64748B]">
                        Active Incidents: {response.operationalContext?.activeIncidentCount ?? 0} • Blocked/Flooded Roads:{' '}
                        {(response.operationalContext?.activeRoadHazards || []).length}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                    <div className="mb-2 flex items-center gap-1.5 font-semibold text-[#2563EB]">
                      <CheckCircle2 className="h-4 w-4" /> SOP-Backed Action Recommendations
                    </div>
                    <ul className="list-disc space-y-1 pl-4 text-[11px] text-[#12304A]">
                      {(response.recommendations || []).map((r: string, i: number) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {response.intent !== 'GENERAL_GREETING' && <RAGCitationsPanel
                citations={response.citations || []}
                missingInformation={response.missingInformation || []}
                uncertainty={response.uncertainty ?? undefined}
                title="Retrieved Knowledge Base Citations"
              />}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
