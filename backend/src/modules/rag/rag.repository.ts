import { KnowledgeCategory, Prisma, RoleName } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { RetrievedChunkCandidate } from './rag.types';

interface HybridRow {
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

export const ragRepository = {
  async hybridRetrieve(params: {
    queryText: string;
    queryEmbedding: number[] | null;
    actorRole: RoleName;
    categories?: KnowledgeCategory[];
    disasterType?: string;
    geographicRegion?: string;
    topK: number;
  }): Promise<RetrievedChunkCandidate[]> {
    const categories = params.categories && params.categories.length > 0 ? params.categories : null;
    const disasterType = params.disasterType ? params.disasterType.toUpperCase() : null;
    const geographicRegion = params.geographicRegion || null;
    const candidateLimit = Math.min(Math.max(params.topK * 3, 12), 45);

    if (params.queryEmbedding && params.queryEmbedding.length > 0) {
      const vecLiteral = `[${params.queryEmbedding.join(',')}]`;
      const rows = await prisma.$queryRaw<HybridRow[]>`
        SELECT
          c."id" AS "chunkId",
          c."documentId",
          c."documentName",
          c."documentType",
          c."source",
          c."category"::text AS "category",
          c."disasterType",
          c."geographicRegion",
          c."pageNumber",
          c."sectionTitle",
          c."chunkIndex",
          c."content",
          c."version",
          c."embeddingModel",
          COALESCE(1 - (c."embedding" <=> ${vecLiteral}::vector), 0)::float8 AS "vectorScore",
          LEAST(1.0, COALESCE(ts_rank_cd(c."searchVector", plainto_tsquery('english', ${params.queryText})), 0) * 2.5)::float8 AS "ftsScore",
          (
            0.72 * COALESCE(1 - (c."embedding" <=> ${vecLiteral}::vector), 0)
            + 0.28 * LEAST(1.0, COALESCE(ts_rank_cd(c."searchVector", plainto_tsquery('english', ${params.queryText})), 0) * 2.5)
          )::float8 AS "combinedScore"
        FROM "KnowledgeChunk" c
        INNER JOIN "KnowledgeDocument" d ON d."id" = c."documentId"
        WHERE d."deletedAt" IS NULL
          AND d."isLatestVersion" = true
          AND d."ingestionStatus" = 'INDEXED'
          AND (c."embedding" IS NOT NULL OR c."searchVector" @@ plainto_tsquery('english', ${params.queryText}))
          AND (${params.actorRole} = 'SUPER_ADMIN' OR c."accessScope" @> ARRAY[${params.actorRole}]::"RoleName"[])
          AND (${categories}::"KnowledgeCategory"[] IS NULL OR c."category" = ANY(${categories}::"KnowledgeCategory"[]))
          AND (${disasterType}::text IS NULL OR UPPER(c."disasterType") IN (${disasterType}, 'GENERAL'))
          AND (${geographicRegion}::text IS NULL OR LOWER(c."geographicRegion") IN (LOWER(${geographicRegion}), 'all', 'global'))
        ORDER BY "combinedScore" DESC
        LIMIT ${candidateLimit}
      `;
      return rows;
    }

    // FTS-only fallback if no embedding vector was produced (never invent fake vectors)
    const rows = await prisma.$queryRaw<HybridRow[]>`
      SELECT
        c."id" AS "chunkId",
        c."documentId",
        c."documentName",
        c."documentType",
        c."source",
        c."category"::text AS "category",
        c."disasterType",
        c."geographicRegion",
        c."pageNumber",
        c."sectionTitle",
        c."chunkIndex",
        c."content",
        c."version",
        c."embeddingModel",
        0::float8 AS "vectorScore",
        LEAST(1.0, COALESCE(ts_rank_cd(c."searchVector", plainto_tsquery('english', ${params.queryText})), 0) * 2.5)::float8 AS "ftsScore",
        LEAST(1.0, COALESCE(ts_rank_cd(c."searchVector", plainto_tsquery('english', ${params.queryText})), 0) * 2.5)::float8 AS "combinedScore"
      FROM "KnowledgeChunk" c
      INNER JOIN "KnowledgeDocument" d ON d."id" = c."documentId"
      WHERE d."deletedAt" IS NULL
        AND d."isLatestVersion" = true
        AND d."ingestionStatus" = 'INDEXED'
        AND c."searchVector" @@ plainto_tsquery('english', ${params.queryText})
        AND (${params.actorRole} = 'SUPER_ADMIN' OR c."accessScope" @> ARRAY[${params.actorRole}]::"RoleName"[])
        AND (${categories}::"KnowledgeCategory"[] IS NULL OR c."category" = ANY(${categories}::"KnowledgeCategory"[]))
        AND (${disasterType}::text IS NULL OR UPPER(c."disasterType") IN (${disasterType}, 'GENERAL'))
        AND (${geographicRegion}::text IS NULL OR LOWER(c."geographicRegion") IN (LOWER(${geographicRegion}), 'all', 'global'))
      ORDER BY "combinedScore" DESC
      LIMIT ${candidateLimit}
    `;
    return rows;
  },

  async createRetrievalLog(data: {
    actorId?: string;
    actorRole?: string;
    module: string;
    queryText: string;
    intent?: string;
    filters: Prisma.InputJsonValue;
    retrievedChunkIds: Prisma.InputJsonValue;
    citationCount: number;
    vectorMatchCount: number;
    ftsMatchCount: number;
    topScore?: number;
    embeddingProvider?: string;
    embeddingModel?: string;
    llmProvider?: string;
    llmModel?: string;
    fallbackUsed?: boolean;
    latencyMs: number;
    incidentId?: string;
  }) {
    return prisma.retrievalLog.create({ data });
  },

  async listRetrievalLogs(limit = 50, moduleFilter?: string) {
    return prisma.retrievalLog.findMany({
      where: moduleFilter ? { module: moduleFilter } : undefined,
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        actor: { select: { id: true, fullName: true, role: true } },
      },
    });
  },
};
