import { KnowledgeCategory, RoleName } from '@prisma/client';

export type RagModule =
  | 'ai_assistant'
  | 'incidents'
  | 'assessments'
  | 'relief_plans'
  | 'approvals'
  | 'warehouses'
  | 'deliveries'
  | 'analytics'
  | 'agents'
  | 'public_assistant';

export interface RetrieveChunksInput {
  query: string;
  module: RagModule;
  incidentId?: string;
  categories?: KnowledgeCategory[];
  disasterType?: string;
  geographicRegion?: string;
  topK?: number;
  minScore?: number;
}

export interface RetrievedChunkCandidate {
  chunkId: string;
  documentId: string;
  documentName: string;
  documentType: string;
  source: string;
  category: string;
  disasterType: string;
  geographicRegion: string;
  pageNumber: number;
  sectionTitle: string | null;
  chunkIndex: number;
  content: string;
  version: number;
  embeddingModel: string;
  vectorScore: number;
  ftsScore: number;
  combinedScore: number;
}

export interface RagQueryInput extends RetrieveChunksInput {
  preferredProvider?: 'gemini' | 'groq' | 'cloudflare' | 'openrouter' | 'cerebras';
  conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export interface RagActor {
  userId?: string;
  role: RoleName;
  correlationId?: string;
}
