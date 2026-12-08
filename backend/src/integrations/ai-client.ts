import { WorkflowRunRequestDTO, WorkflowRunResponseDTO } from '@resqnet/shared-contracts';
import { env } from '../config/env';
import { logger } from '../config/logger';

export interface ProcessedDocumentChunk {
  chunkIndex: number;
  pageNumber: number;
  sectionTitle: string | null;
  content: string;
  tokenEstimate: number;
  embedding: number[];
}

export interface ProcessDocumentAIResult {
  success: boolean;
  provider?: string;
  model?: string;
  dimensions?: number;
  fallbackUsed?: boolean;
  latencyMs?: number;
  chunks: ProcessedDocumentChunk[];
  errorCode?: string;
  errorMessage?: string;
}

export interface EmbedQueryAIResult {
  success: boolean;
  provider?: string;
  model?: string;
  dimensions?: number;
  fallbackUsed?: boolean;
  embedding?: number[];
  errorCode?: string;
  errorMessage?: string;
}

export interface GenerateRAGAIResult {
  sufficientEvidence: boolean;
  answer: string;
  citations: Array<Record<string, unknown>>;
  factsFromOperationalDb: string[];
  recommendations: string[];
  missingInformation: string[];
  uncertainty: string;
  providerUsed: string | null;
  modelUsed: string | null;
  fallbackUsed: boolean;
  fallbackReason?: string | null;
  aiUnavailable: boolean;
  rerankedChunks?: Array<Record<string, unknown>>;
}

function buildAiServiceUrl(path: string): string {
  const base = env.AI_SERVICE_URL.endsWith('/') ? env.AI_SERVICE_URL : `${env.AI_SERVICE_URL}/`;
  return new URL(path.replace(/^\/+/, ''), base).toString();
}

async function postInternal<T>(path: string, body: unknown, correlationId?: string, timeoutMs = env.AI_SERVICE_TIMEOUT_MS): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(buildAiServiceUrl(path), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-service-secret': env.INTERNAL_SERVICE_SECRET,
        ...(correlationId ? { 'x-correlation-id': correlationId } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { ok: false, error: `AI service returned HTTP ${res.status}: ${text.slice(0, 200)}` };
    }
    const data = (await res.json()) as T;
    return { ok: true, data };
  } catch (err) {
    logger.warn({ err, path }, 'AI service internal call failed');
    return { ok: false, error: err instanceof Error ? err.message : 'AI service unreachable' };
  } finally {
    clearTimeout(timeout);
  }
}

export const aiServiceClient = {
  async executeWorkflow(payload: WorkflowRunRequestDTO, correlationId?: string) {
    return postInternal<WorkflowRunResponseDTO>('/internal/v1/workflows/execute', payload, correlationId);
  },

  async processRagDocument(
    payload: { fileName: string; mimeType: string; contentBase64: string },
    correlationId?: string
  ) {
    return postInternal<ProcessDocumentAIResult>('/internal/v1/rag/process-document', payload, correlationId, 45000);
  },

  async embedRagQuery(query: string, correlationId?: string) {
    return postInternal<EmbedQueryAIResult>('/internal/v1/rag/embed-query', { query }, correlationId, 12000);
  },

  async generateRagAnswer(
    payload: {
      query: string;
      module: string;
      disasterType?: string;
      geographicRegion?: string;
      topK?: number;
      candidates: Array<Record<string, unknown>>;
      operationalContext: Record<string, unknown>;
      conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
      preferredProvider?: string;
    },
    correlationId?: string
  ) {
    return postInternal<GenerateRAGAIResult>('/internal/v1/rag/generate', payload, correlationId, 30000);
  },

  async getProvidersHealth() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(buildAiServiceUrl('/internal/v1/providers/health'), {
        headers: { 'x-internal-service-secret': env.INTERNAL_SERVICE_SECRET },
        signal: controller.signal,
      });
      if (!res.ok) return { ok: false as const, error: `AI service HTTP ${res.status}` };
      return { ok: true as const, data: (await res.json()) as Record<string, unknown> };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : 'AI service unreachable' };
    } finally {
      clearTimeout(timeout);
    }
  },

  async getRagHealth() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(buildAiServiceUrl('/internal/v1/rag/health'), {
        headers: { 'x-internal-service-secret': env.INTERNAL_SERVICE_SECRET },
        signal: controller.signal,
      });
      if (!res.ok) return { ok: false as const, error: `AI service HTTP ${res.status}` };
      return { ok: true as const, data: (await res.json()) as Record<string, unknown> };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : 'AI service unreachable' };
    } finally {
      clearTimeout(timeout);
    }
  },
};
