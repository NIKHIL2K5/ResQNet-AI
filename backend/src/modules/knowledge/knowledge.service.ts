import crypto from 'crypto';
import { IngestionStatus, RoleName } from '@prisma/client';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../common/errors';
import { aiServiceClient } from '../../integrations/ai-client';
import { auditLogsService } from '../audit-logs/audit-logs.service';
import { knowledgeRepository } from './knowledge.repository';
import { ListKnowledgeDocumentsFilter, UploadKnowledgeDocumentInput } from './knowledge.types';

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

const ALL_ROLES_DEFAULT: RoleName[] = [
  RoleName.SUPER_ADMIN,
  RoleName.EMERGENCY_COORDINATOR,
  RoleName.LOGISTICS_MANAGER,
  RoleName.WAREHOUSE_MANAGER,
  RoleName.FIELD_OPERATOR,
  RoleName.VIEWER,
];

function inferDocType(fileName: string): string {
  const ext = fileName.split('.').pop()?.toUpperCase() || 'TXT';
  return ext === 'MD' ? 'TXT' : ext;
}

export const knowledgeService = {
  async list(filter: ListKnowledgeDocumentsFilter) {
    return knowledgeRepository.findMany(filter);
  },

  async getById(id: string, actorRole: RoleName) {
    const doc = await knowledgeRepository.findById(id);
    if (!doc) throw new NotFoundError('KnowledgeDocument');
    if (actorRole !== RoleName.SUPER_ADMIN && !doc.accessScope.includes(actorRole)) {
      throw new ForbiddenError('Your role does not have access to this knowledge document');
    }
    return doc;
  },

  async getIngestionStatus(actorRole: RoleName) {
    return knowledgeRepository.getIngestionSummary(actorRole);
  },

  async uploadAndIngest(
    input: UploadKnowledgeDocumentInput,
    actor: { userId: string; role: RoleName; correlationId?: string }
  ) {
    const rawBuffer = Buffer.from(input.contentBase64, 'base64');
    if (rawBuffer.length === 0) {
      throw new ValidationError('Uploaded document is empty');
    }
    if (rawBuffer.length > MAX_BYTES) {
      throw new ValidationError('Document exceeds 10 MB upload limit');
    }

    const checksumSha256 = crypto.createHash('sha256').update(rawBuffer).digest('hex');

    if (!input.parentDocumentId) {
      const existingDup = await knowledgeRepository.findDuplicateByChecksum(checksumSha256);
      if (existingDup) {
        throw new ConflictError(
          `Duplicate document detected (${existingDup.code}: ${existingDup.title}). Upload as a new version or delete existing.`
        );
      }
    }

    let version = 1;
    let parentId = input.parentDocumentId ?? null;
    if (parentId) {
      const parent = await knowledgeRepository.findById(parentId);
      if (!parent) throw new NotFoundError('Parent KnowledgeDocument');
      version = parent.version + 1;
      await knowledgeRepository.markPreviousVersionsSuperseded(parentId);
    }

    const accessScope = input.accessScope?.length ? input.accessScope : ALL_ROLES_DEFAULT;
    // Always ensure SUPER_ADMIN & EMERGENCY_COORDINATOR retain governance visibility unless explicitly restricted to SUPER_ADMIN only
    const normalizedScope = Array.from(new Set([RoleName.SUPER_ADMIN, ...accessScope]));

    const code = `KB-${Date.now().toString(36).toUpperCase()}`;
    const doc = await knowledgeRepository.createDocument({
      code,
      title: input.title,
      fileName: input.fileName,
      mimeType: input.mimeType || 'application/octet-stream',
      fileSizeBytes: rawBuffer.length,
      checksumSha256,
      source: input.source,
      category: input.category,
      disasterType: input.disasterType?.toUpperCase() || 'GENERAL',
      geographicRegion: input.geographicRegion || 'ALL',
      version,
      isLatestVersion: true,
      parentDocumentId: parentId,
      accessScope: normalizedScope,
      ingestionStatus: IngestionStatus.PROCESSING,
      metadata: {
        // Retain raw base64 only up to 512KB for direct re-indexing; larger docs re-embed from extracted chunks
        ...(rawBuffer.length <= 512 * 1024 ? { sourceBase64: input.contentBase64 } : {}),
      },
      uploadedBy: { connect: { id: actor.userId } },
    });

    // Extract, chunk, and embed via Python AI Service
    const procRes = await aiServiceClient.processRagDocument(
      {
        fileName: input.fileName,
        mimeType: input.mimeType || '',
        contentBase64: input.contentBase64,
      },
      actor.correlationId
    );

    if (!procRes.ok || !procRes.data.success || procRes.data.chunks.length === 0) {
      const errMsg = !procRes.ok
        ? procRes.error
        : procRes.data.errorMessage || 'Embedding generation failed; document NOT indexed';
      const failedDoc = await knowledgeRepository.markFailed(doc.id, errMsg);
      await auditLogsService.record({
        actorId: actor.userId,
        actorRole: actor.role,
        action: 'KNOWLEDGE_INGESTION_FAILED',
        resourceType: 'KnowledgeDocument',
        resourceId: doc.id,
        correlationId: actor.correlationId,
        afterState: { ingestionStatus: IngestionStatus.FAILED, errorMessage: errMsg },
      });
      return failedDoc;
    }

    const updated = await knowledgeRepository.saveIndexedChunks({
      documentId: doc.id,
      documentName: doc.title,
      documentType: inferDocType(doc.fileName),
      source: doc.source,
      category: doc.category,
      disasterType: doc.disasterType,
      geographicRegion: doc.geographicRegion,
      accessScope: doc.accessScope,
      version: doc.version,
      embeddingModel: procRes.data.model || 'gemini-embedding-001',
      embeddingDimensions: procRes.data.dimensions || 768,
      chunks: procRes.data.chunks,
    });

    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'KNOWLEDGE_DOCUMENT_INDEXED',
      resourceType: 'KnowledgeDocument',
      resourceId: doc.id,
      correlationId: actor.correlationId,
      afterState: {
        code: updated.code,
        chunkCount: updated.chunkCount,
        embeddingModel: updated.embeddingModel,
        version: updated.version,
      },
    });

    return updated;
  },

  async reindex(id: string, actor: { userId: string; role: RoleName; correlationId?: string }) {
    const doc = await knowledgeRepository.findById(id);
    if (!doc) throw new NotFoundError('KnowledgeDocument');
    if (actor.role !== RoleName.SUPER_ADMIN && !doc.accessScope.includes(actor.role)) {
      throw new ForbiddenError('Not authorized to re-index this document');
    }

    const meta = (doc.metadata || {}) as { sourceBase64?: string };
    let procChunks: Array<{
      chunkIndex: number;
      pageNumber: number;
      sectionTitle: string | null;
      content: string;
      tokenEstimate: number;
      embedding: number[];
    }> = [];
    let embeddingModel = 'gemini-embedding-001';
    let embeddingDimensions = 768;

    if (meta.sourceBase64) {
      const procRes = await aiServiceClient.processRagDocument(
        {
          fileName: doc.fileName,
          mimeType: doc.mimeType,
          contentBase64: meta.sourceBase64,
        },
        actor.correlationId
      );
      if (!procRes.ok || !procRes.data.success) {
        const errMsg = !procRes.ok ? procRes.error : procRes.data.errorMessage || 'Re-index failed';
        return knowledgeRepository.markFailed(doc.id, errMsg);
      }
      procChunks = procRes.data.chunks;
      embeddingModel = procRes.data.model || embeddingModel;
      embeddingDimensions = procRes.data.dimensions || embeddingDimensions;
    } else if (doc.chunks.length > 0) {
      // Re-embed existing chunks sequentially via embedRagQuery when raw source wasn't cached
      for (const ch of doc.chunks) {
        const emb = await aiServiceClient.embedRagQuery(ch.content, actor.correlationId);
        if (!emb.ok || !emb.data.success || !emb.data.embedding) {
          const errMsg = !emb.ok ? emb.error : emb.data.errorMessage || 'Re-embedding failed';
          return knowledgeRepository.markFailed(doc.id, errMsg);
        }
        embeddingModel = emb.data.model || embeddingModel;
        embeddingDimensions = emb.data.dimensions || embeddingDimensions;
        procChunks.push({
          chunkIndex: ch.chunkIndex,
          pageNumber: ch.pageNumber,
          sectionTitle: ch.sectionTitle,
          content: ch.content,
          tokenEstimate: ch.tokenEstimate,
          embedding: emb.data.embedding,
        });
      }
    } else {
      throw new ValidationError('Document has no cached source or chunks available to re-index.');
    }

    const updated = await knowledgeRepository.saveIndexedChunks({
      documentId: doc.id,
      documentName: doc.title,
      documentType: inferDocType(doc.fileName),
      source: doc.source,
      category: doc.category,
      disasterType: doc.disasterType,
      geographicRegion: doc.geographicRegion,
      accessScope: doc.accessScope,
      version: doc.version + 1,
      embeddingModel,
      embeddingDimensions,
      chunks: procChunks,
    });

    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'KNOWLEDGE_DOCUMENT_REINDEXED',
      resourceType: 'KnowledgeDocument',
      resourceId: doc.id,
      correlationId: actor.correlationId,
      afterState: { version: updated.version, chunkCount: updated.chunkCount },
    });

    return updated;
  },

  async remove(id: string, actor: { userId: string; role: RoleName; correlationId?: string }) {
    const doc = await knowledgeRepository.findById(id);
    if (!doc) throw new NotFoundError('KnowledgeDocument');
    const deleted = await knowledgeRepository.softDelete(id);

    await auditLogsService.record({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'KNOWLEDGE_DOCUMENT_DELETED',
      resourceType: 'KnowledgeDocument',
      resourceId: id,
      correlationId: actor.correlationId,
      beforeState: { code: doc.code, title: doc.title },
    });
    return deleted;
  },
};
