import { IngestionStatus, KnowledgeCategory, Prisma, RoleName } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../../config/prisma';
import { ListKnowledgeDocumentsFilter } from './knowledge.types';

export const knowledgeRepository = {
  async findDuplicateByChecksum(checksumSha256: string) {
    return prisma.knowledgeDocument.findFirst({
      where: { checksumSha256, deletedAt: null, isLatestVersion: true },
    });
  },

  async findById(id: string) {
    return prisma.knowledgeDocument.findFirst({
      where: { id, deletedAt: null },
      include: {
        uploadedBy: { select: { id: true, fullName: true, email: true } },
        chunks: {
          orderBy: { chunkIndex: 'asc' },
          select: {
            id: true,
            chunkIndex: true,
            pageNumber: true,
            sectionTitle: true,
            content: true,
            tokenEstimate: true,
            embeddingModel: true,
          },
        },
      },
    });
  },

  async findMany(filter: ListKnowledgeDocumentsFilter) {
    const where: Prisma.KnowledgeDocumentWhereInput = {
      deletedAt: null,
      isLatestVersion: true,
      ...(filter.actorRole !== RoleName.SUPER_ADMIN
        ? { accessScope: { has: filter.actorRole } }
        : {}),
      ...(filter.category ? { category: filter.category } : {}),
      ...(filter.disasterType ? { disasterType: { equals: filter.disasterType, mode: 'insensitive' } } : {}),
      ...(filter.geographicRegion
        ? { geographicRegion: { equals: filter.geographicRegion, mode: 'insensitive' } }
        : {}),
      ...(filter.ingestionStatus ? { ingestionStatus: filter.ingestionStatus } : {}),
      ...(filter.search
        ? {
            OR: [
              { title: { contains: filter.search, mode: 'insensitive' } },
              { source: { contains: filter.search, mode: 'insensitive' } },
              { code: { contains: filter.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.knowledgeDocument.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: filter.skip,
        take: filter.take,
        include: {
          uploadedBy: { select: { id: true, fullName: true } },
        },
      }),
      prisma.knowledgeDocument.count({ where }),
    ]);

    return { items, total };
  },

  async createDocument(data: Prisma.KnowledgeDocumentCreateInput) {
    return prisma.knowledgeDocument.create({ data });
  },

  async markPreviousVersionsSuperseded(parentDocumentId: string) {
    return prisma.knowledgeDocument.updateMany({
      where: {
        OR: [{ id: parentDocumentId }, { parentDocumentId }],
      },
      data: { isLatestVersion: false },
    });
  },

  async saveIndexedChunks(params: {
    documentId: string;
    documentName: string;
    documentType: string;
    source: string;
    category: KnowledgeCategory;
    disasterType: string;
    geographicRegion: string;
    accessScope: RoleName[];
    version: number;
    embeddingModel: string;
    embeddingDimensions: number;
    chunks: Array<{
      chunkIndex: number;
      pageNumber: number;
      sectionTitle: string | null;
      content: string;
      tokenEstimate: number;
      embedding: number[];
    }>;
  }) {
    return prisma.$transaction(async (tx) => {
      await tx.knowledgeChunk.deleteMany({ where: { documentId: params.documentId } });

      for (const ch of params.chunks) {
        const vectorLiteral = `[${ch.embedding.join(',')}]`;
        const chunkId = uuidv4();
        await tx.$executeRaw`
          INSERT INTO "KnowledgeChunk" (
            "id", "documentId", "documentName", "documentType", "source",
            "category", "disasterType", "geographicRegion", "pageNumber",
            "sectionTitle", "chunkIndex", "content", "tokenEstimate",
            "accessScope", "version", "embeddingModel", "embedding"
          ) VALUES (
            ${chunkId}, ${params.documentId}, ${params.documentName}, ${params.documentType}, ${params.source},
            ${params.category}::"KnowledgeCategory", ${params.disasterType}, ${params.geographicRegion}, ${ch.pageNumber},
            ${ch.sectionTitle}, ${ch.chunkIndex}, ${ch.content}, ${ch.tokenEstimate},
            ${params.accessScope}::"RoleName"[], ${params.version}, ${params.embeddingModel}, ${vectorLiteral}::vector
          )
        `;
      }

      return tx.knowledgeDocument.update({
        where: { id: params.documentId },
        data: {
          ingestionStatus: IngestionStatus.INDEXED,
          embeddingModel: params.embeddingModel,
          embeddingDimensions: params.embeddingDimensions,
          chunkCount: params.chunks.length,
          errorMessage: null,
        },
      });
    });
  },

  async markFailed(documentId: string, errorMessage: string) {
    return prisma.knowledgeDocument.update({
      where: { id: documentId },
      data: {
        ingestionStatus: IngestionStatus.FAILED,
        errorMessage: errorMessage.slice(0, 500),
      },
    });
  },

  async softDelete(documentId: string) {
    return prisma.$transaction(async (tx) => {
      await tx.knowledgeChunk.deleteMany({ where: { documentId } });
      return tx.knowledgeDocument.update({
        where: { id: documentId },
        data: {
          deletedAt: new Date(),
          isLatestVersion: false,
        },
      });
    });
  },

  async getIngestionSummary(actorRole: RoleName) {
    const where: Prisma.KnowledgeDocumentWhereInput = {
      deletedAt: null,
      isLatestVersion: true,
      ...(actorRole !== RoleName.SUPER_ADMIN ? { accessScope: { has: actorRole } } : {}),
    };
    const [grouped, totalChunks] = await Promise.all([
      prisma.knowledgeDocument.groupBy({
        by: ['ingestionStatus'],
        where,
        _count: { id: true },
      }),
      prisma.knowledgeChunk.count({
        where: actorRole !== RoleName.SUPER_ADMIN ? { accessScope: { has: actorRole } } : undefined,
      }),
    ]);

    return {
      byStatus: Object.fromEntries(grouped.map((g) => [g.ingestionStatus, g._count.id])),
      totalChunks,
    };
  },
};
