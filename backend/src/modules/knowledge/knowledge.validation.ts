import { z } from 'zod';
import { IngestionStatus, KnowledgeCategory, RoleName } from '@prisma/client';

const ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.txt', '.md', '.csv'];

export const uploadKnowledgeDocumentSchema = z.object({
  title: z.string().trim().min(3).max(200),
  fileName: z
    .string()
    .trim()
    .min(3)
    .max(255)
    .refine(
      (name) => ALLOWED_EXTENSIONS.some((ext) => name.toLowerCase().endsWith(ext)),
      'Only PDF, DOCX, TXT, MD, and CSV documents are allowed'
    ),
  mimeType: z.string().max(120).optional().default(''),
  contentBase64: z.string().min(4).max(14_000_000, 'File exceeds 10 MB size limit'),
  source: z.string().trim().min(2).max(160),
  category: z.nativeEnum(KnowledgeCategory),
  disasterType: z.string().trim().min(2).max(80).optional().default('GENERAL'),
  geographicRegion: z.string().trim().min(2).max(120).optional().default('ALL'),
  accessScope: z.array(z.nativeEnum(RoleName)).min(1).optional(),
  parentDocumentId: z.string().uuid().optional(),
});

export const listKnowledgeQuerySchema = z.object({
  category: z.nativeEnum(KnowledgeCategory).optional(),
  disasterType: z.string().max(80).optional(),
  geographicRegion: z.string().max(120).optional(),
  ingestionStatus: z.nativeEnum(IngestionStatus).optional(),
  search: z.string().max(120).optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
});
