import { KnowledgeCategory } from '@prisma/client';
import { z } from 'zod';

const ragModuleEnum = z.enum([
  'ai_assistant',
  'incidents',
  'assessments',
  'relief_plans',
  'approvals',
  'warehouses',
  'deliveries',
  'analytics',
  'agents',
  'public_assistant',
]);

export const ragQuerySchema = z.object({
  query: z.string().trim().min(2).max(2000),
  conversationHistory: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string().trim().min(1).max(4000),
  })).max(10).optional(),
  module: ragModuleEnum.default('ai_assistant'),
  incidentId: z.string().uuid().optional(),
  categories: z.array(z.nativeEnum(KnowledgeCategory)).optional(),
  disasterType: z.string().trim().max(60).optional(),
  geographicRegion: z.string().trim().max(80).optional(),
  topK: z.number().int().min(1).max(15).optional(),
  minScore: z.number().min(0).max(1).optional(),
  preferredProvider: z.enum(['gemini', 'groq', 'cloudflare', 'openrouter', 'cerebras']).optional(),
});

export const ragRetrieveSchema = ragQuerySchema.omit({ preferredProvider: true });
