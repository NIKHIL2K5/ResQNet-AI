import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Upload,
  RefreshCw,
  Trash2,
  Eye,
  Database,
  FileCheck2,
  AlertTriangle,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  KnowledgeChunkRecord,
  KnowledgeDocumentRecord,
  KnowledgeIngestionStatus,
  RagHealthStatus,
} from '../lib/types';
import { ALL_ROLES, ACTION_ROLES, RoleName, hasRole } from '../lib/rbac';
import { useAuthStore } from '../store/authStore';
import { Button, Card, CardHeader, StatusBadge } from '../components/ui/primitives';

const CATEGORIES = [
  'FLOOD_RESPONSE',
  'EMERGENCY_SOP',
  'DISASTER_GUIDELINE',
  'GOVERNMENT_MANUAL',
  'EARTHQUAKE_RESPONSE',
  'CYCLONE_RESPONSE',
  'MEDICAL_SUPPLY',
  'FOOD_WATER_DISTRIBUTION',
  'WAREHOUSE_LOGISTICS',
  'ROAD_SAFETY',
  'HISTORICAL_REPORT',
  'CASE_STUDY',
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read selected file'));
    reader.readAsDataURL(file);
  });
}

export function KnowledgeBasePage() {
  const role = useAuthStore((s) => s.user?.role);
  const canUpload = hasRole(role, ACTION_ROLES.uploadKnowledge);
  const canDelete = hasRole(role, ACTION_ROLES.deleteKnowledge);
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [source, setSource] = useState('');
  const [category, setCategory] = useState('FLOOD_RESPONSE');
  const [disasterType, setDisasterType] = useState('FLOOD');
  const [geographicRegion, setGeographicRegion] = useState('Hyderabad');
  const [accessScope, setAccessScope] = useState<RoleName[]>([...ALL_ROLES]);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Chunk inspector state
  const [inspectDocId, setInspectDocId] = useState<string | null>(null);

  const { data: statusSummary } = useQuery({
    queryKey: ['knowledge-status'],
    queryFn: () => apiFetch<KnowledgeIngestionStatus>('/knowledge/ingestion-status'),
  });

  const { data: ragHealth } = useQuery({
    queryKey: ['rag-health'],
    queryFn: () => apiFetch<RagHealthStatus>('/rag/health'),
  });

  const queryStr = new URLSearchParams({
    ...(search ? { search } : {}),
    ...(categoryFilter ? { category: categoryFilter } : {}),
    ...(statusFilter ? { ingestionStatus: statusFilter } : {}),
    limit: '50',
  }).toString();

  const { data: documents = [], isLoading } = useQuery({
    queryKey: ['knowledge-documents', queryStr],
    queryFn: () => apiFetch<KnowledgeDocumentRecord[]>(`/knowledge/documents?${queryStr}`),
  });

  const { data: inspectedDoc, isLoading: inspecting } = useQuery({
    queryKey: ['knowledge-document-detail', inspectDocId],
    queryFn: () => apiFetch<KnowledgeDocumentRecord>(`/knowledge/documents/${inspectDocId}`),
    enabled: Boolean(inspectDocId),
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!selectedFile) throw new Error('Select a PDF, DOCX, TXT, or CSV file.');
      if (selectedFile.size > 10 * 1024 * 1024) throw new Error('Maximum file size is 10 MB.');
      const ext = selectedFile.name.split('.').pop()?.toLowerCase() || '';
      if (!['pdf', 'docx', 'txt', 'csv'].includes(ext)) {
        throw new Error('Only PDF, DOCX, TXT, and CSV files are accepted.');
      }
      const contentBase64 = await fileToBase64(selectedFile);
      return apiFetch<KnowledgeDocumentRecord>('/knowledge/documents', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim() || selectedFile.name,
          fileName: selectedFile.name,
          mimeType: selectedFile.type || undefined,
          contentBase64,
          source: source.trim() || 'Authorized ResQNet Upload',
          category,
          disasterType: disasterType.trim() || 'GENERAL',
          geographicRegion: geographicRegion.trim() || 'ALL',
          accessScope,
        }),
      });
    },
    onSuccess: (doc) => {
      setSelectedFile(null);
      setTitle('');
      setSource('');
      setFeedback({
        type: doc.ingestionStatus === 'INDEXED' ? 'ok' : 'err',
        text:
          doc.ingestionStatus === 'INDEXED'
            ? `Ingested "${doc.title}" (${doc.chunkCount} chunks indexed using ${doc.embeddingModel}).`
            : `Document saved with status ${doc.ingestionStatus}: ${doc.errorMessage || 'Check embedding provider.'}`,
      });
      queryClient.invalidateQueries({ queryKey: ['knowledge-documents'] });
      queryClient.invalidateQueries({ queryKey: ['knowledge-status'] });
      queryClient.invalidateQueries({ queryKey: ['rag-health'] });
    },
    onError: (err) => {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Upload failed' });
    },
  });

  const reindexMutation = useMutation({
    mutationFn: (id: string) => apiFetch<KnowledgeDocumentRecord>(`/knowledge/documents/${id}/reindex`, { method: 'POST' }),
    onSuccess: (doc) => {
      setFeedback({
        type: doc.ingestionStatus === 'INDEXED' ? 'ok' : 'err',
        text:
          doc.ingestionStatus === 'INDEXED'
            ? `Re-indexed "${doc.title}" (${doc.chunkCount} chunks).`
            : `Re-index status: ${doc.ingestionStatus} (${doc.errorMessage || 'error'}).`,
      });
      queryClient.invalidateQueries({ queryKey: ['knowledge-documents'] });
      queryClient.invalidateQueries({ queryKey: ['knowledge-status'] });
      queryClient.invalidateQueries({ queryKey: ['rag-health'] });
    },
    onError: (err) => {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Re-index failed' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/knowledge/documents/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setFeedback({ type: 'ok', text: 'Document and its vector chunks removed from active Knowledge Base.' });
      setInspectDocId(null);
      queryClient.invalidateQueries({ queryKey: ['knowledge-documents'] });
      queryClient.invalidateQueries({ queryKey: ['knowledge-status'] });
      queryClient.invalidateQueries({ queryKey: ['rag-health'] });
    },
  });

  const toggleRoleScope = (r: RoleName) => {
    setAccessScope((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#12304A]">Centralized RAG Knowledge Base</h1>
          <p className="text-xs text-[#64748B]">
            Disaster SOPs, Sphere standards, logistics manuals, and verified operational guidelines indexed in Neon pgvector (768-dim).
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs">
          <Database className="h-4 w-4 text-[#0D9488]" />
          <span className="font-semibold text-[#12304A]">pgvector HNSW:</span>
          <span className="font-mono text-[#0D9488]">
            {ragHealth?.indexedDocuments ?? statusSummary?.byStatus?.INDEXED ?? 0} docs /{' '}
            {ragHealth?.indexedChunks ?? statusSummary?.totalChunks ?? 0} chunks
          </span>
        </div>
      </div>

      {/* Metrics row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <div className="text-[11px] font-medium text-[#64748B]">Indexed SOPs</div>
          <div className="mt-1 font-mono text-xl font-bold text-[#0D9488]">
            {statusSummary?.byStatus?.INDEXED ?? 0}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-medium text-[#64748B]">Total Vector Chunks</div>
          <div className="mt-1 font-mono text-xl font-bold text-[#2563EB]">
            {statusSummary?.totalChunks ?? 0}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-medium text-[#64748B]">Pending / Processing</div>
          <div className="mt-1 font-mono text-xl font-bold text-amber-600">
            {(statusSummary?.byStatus?.PENDING ?? 0) + (statusSummary?.byStatus?.PROCESSING ?? 0)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] font-medium text-[#64748B]">Failed Ingestion</div>
          <div className="mt-1 font-mono text-xl font-bold text-[#DC2626]">
            {statusSummary?.byStatus?.FAILED ?? 0}
          </div>
        </Card>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3 text-xs ${
            feedback.type === 'ok'
              ? 'border-teal-200 bg-teal-50 text-[#0D9488]'
              : 'border-red-200 bg-red-50 text-[#DC2626]'
          }`}
        >
          {feedback.type === 'ok' ? <FileCheck2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Upload SOP Form */}
      {canUpload && (
        <Card>
          <CardHeader
            title="Ingest New Disaster Knowledge Document"
            subtitle="Supports PDF, DOCX, TXT, and CSV (max 10 MB). Enforces SHA-256 duplicate prevention, semantic chunking, and strict role-based access scope."
          />
          <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-3">
            <div>
              <label htmlFor="document-file" className="block text-[11px] font-semibold text-[#12304A]">Document File (.pdf, .docx, .txt, .csv)</label>
              <input
                id="document-file"
                type="file"
                accept=".pdf,.docx,.txt,.csv"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="mt-1.5 block w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#12304A]"
              />
            </div>
            <div>
              <label htmlFor="document-title" className="block text-[11px] font-semibold text-[#12304A]">Document Title</label>
              <input
                id="document-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Coastal Cyclone Relief Manual 2026"
                className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#12304A] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="document-source" className="block text-[11px] font-semibold text-[#12304A]">Authoritative Source</label>
              <input
                id="document-source"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="e.g. NDMA / Sphere / District Operations"
                className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#12304A] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="document-category" className="block text-[11px] font-semibold text-[#12304A]">Category</label>
              <select
                id="document-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#12304A] focus:border-[#2563EB] focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="disaster-type" className="block text-[11px] font-semibold text-[#12304A]">Disaster Type</label>
              <input
                id="disaster-type"
                value={disasterType}
                onChange={(e) => setDisasterType(e.target.value)}
                placeholder="FLOOD / CYCLONE / EARTHQUAKE / GENERAL"
                className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#12304A] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="geographic-region" className="block text-[11px] font-semibold text-[#12304A]">Geographic Region</label>
              <input
                id="geographic-region"
                value={geographicRegion}
                onChange={(e) => setGeographicRegion(e.target.value)}
                placeholder="Hyderabad / Coastal / ALL"
                className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#12304A] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>
          <div className="border-t border-[#E2E8F0] px-5 py-3">
            <div className="mb-2 text-[11px] font-semibold text-[#12304A]">Authorized Role Access Scope</div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {ALL_ROLES.map((r) => {
                  const active = accessScope.includes(r);
                  return (
                    <button
                      type="button"
                      key={r}
                      onClick={() => toggleRoleScope(r)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        active
                          ? 'border-[#2563EB] bg-blue-50 text-[#2563EB]'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                      }`}
                    >
                      {r.replace(/_/g, ' ')}
                    </button>
                  );
                })}
              </div>
              <Button
                variant="primary"
                disabled={!selectedFile || uploadMutation.isPending || accessScope.length === 0}
                onClick={() => uploadMutation.mutate()}
              >
                <Upload className="h-3.5 w-3.5" />
                {uploadMutation.isPending ? 'Chunking & Embedding...' : 'Ingest & Index Document'}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Search & Filter Bar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, code, or source..."
            className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#12304A] focus:border-[#2563EB] focus:outline-none"
          />
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#12304A] focus:border-[#2563EB] focus:outline-none"
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#12304A] focus:border-[#2563EB] focus:outline-none"
          >
            <option value="">All Ingestion Statuses</option>
            <option value="INDEXED">INDEXED</option>
            <option value="PENDING">PENDING</option>
            <option value="FAILED">FAILED</option>
            <option value="REINDEXING">REINDEXING</option>
          </select>
        </div>
      </Card>

      {/* Document Registry */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#64748B]">
              <tr>
                <th className="px-4 py-3">Document & Code</th>
                <th className="px-4 py-3">Category / Disaster</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Chunks / Model</th>
                <th className="px-4 py-3">Version</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-[#64748B]">
                    Loading Knowledge Base registry...
                  </td>
                </tr>
              ) : documents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-[#64748B]">
                    No documents found matching current filters and role permissions.
                  </td>
                </tr>
              ) : (
                documents.map((doc) => (
                  <tr key={doc.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-semibold text-[#12304A]">
                        <BookOpen className="h-3.5 w-3.5 text-[#2563EB]" />
                        <span>{doc.title}</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-[#64748B]">
                        {doc.code} • {doc.source} • {(doc.fileSizeBytes / 1024).toFixed(1)} KB
                      </div>
                      {doc.errorMessage && (
                        <div className="mt-1 text-[10px] text-[#DC2626]">{doc.errorMessage}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#12304A]">{doc.category.replace(/_/g, ' ')}</div>
                      <div className="text-[10px] text-[#64748B]">
                        {doc.disasterType} • {doc.geographicRegion}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={doc.ingestionStatus} />
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#12304A]">
                      <div>{doc.chunkCount} chunks</div>
                      <div className="text-[10px] text-[#64748B]">{doc.embeddingModel || 'pending'}</div>
                    </td>
                    <td className="px-4 py-3 font-mono">v{doc.version}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => setInspectDocId(doc.id)}>
                          <Eye className="h-3.5 w-3.5" /> Chunks
                        </Button>
                        {canUpload && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={reindexMutation.isPending}
                            onClick={() => reindexMutation.mutate(doc.id)}
                          >
                            <RefreshCw className="h-3.5 w-3.5" /> Re-index
                          </Button>
                        )}
                        {canDelete && (
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={deleteMutation.isPending}
                            onClick={() => deleteMutation.mutate(doc.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Chunk Inspector Drawer/Modal */}
      {inspectDocId && (
        <Card className="border-2 border-[#2563EB]/30 p-5">
          <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#12304A]">
                {inspectedDoc?.title || 'Loading Document Chunks...'}
              </h3>
              {inspectedDoc && (
                <p className="text-[11px] text-[#64748B]">
                  {inspectedDoc.code} • v{inspectedDoc.version} • Access Scope:{' '}
                  {(inspectedDoc.accessScope || []).join(', ')}
                </p>
              )}
            </div>
            <button
              onClick={() => setInspectDocId(null)}
              className="rounded-lg border border-[#E2E8F0] p-1 text-[#64748B] hover:bg-[#F8FAFC]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {inspecting ? (
            <div className="py-4 text-xs text-[#64748B]">Loading chunks...</div>
          ) : (
            <div className="mt-4 max-h-96 space-y-2.5 overflow-auto pr-1">
              {(inspectedDoc?.chunks || []).map((ch: KnowledgeChunkRecord) => (
                <div key={ch.id} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#2563EB]">
                    <span>
                      Chunk #{ch.chunkIndex} • Page {ch.pageNumber}
                      {ch.sectionTitle ? ` • ${ch.sectionTitle}` : ''}
                    </span>
                    <span className="font-mono text-[10px] text-[#64748B]">~{ch.tokenEstimate} tokens</span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-[11px] leading-relaxed text-[#12304A]">
                    {ch.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
