import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { IngestionStatus, KnowledgeCategory, RoleName } from '@prisma/client';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { prisma } from '../src/config/prisma';
import { aiServiceClient } from '../src/integrations/ai-client';
import { auditLogsService } from '../src/modules/audit-logs/audit-logs.service';
import { knowledgeRepository } from '../src/modules/knowledge/knowledge.repository';
import { knowledgeService } from '../src/modules/knowledge/knowledge.service';
import { ragRepository } from '../src/modules/rag/rag.repository';
import { classifyIntent, ragService } from '../src/modules/rag/rag.service';

const app = createApp();

function makeToken(role: RoleName) {
  return jwt.sign(
    {
      sub: '00000000-0000-0000-0000-000000000099',
      email: 'rag-test@resqnet.demo',
      role,
      fullName: 'RAG Tester',
      type: 'access',
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: '10m' }
  );
}

describe('Centralized Knowledge Base & RAG Engine', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(auditLogsService, 'record').mockResolvedValue({} as any);
  });

  it('requires authentication on /knowledge and /rag routes', async () => {
    const kRes = await request(app).get('/api/v1/knowledge/documents');
    expect(kRes.status).toBe(401);

    const rRes = await request(app).post('/api/v1/rag/query').send({ query: 'flood sop' });
    expect(rRes.status).toBe(401);
  });

  it('enforces RBAC on knowledge upload, delete, and RAG audit logs', async () => {
    const viewerToken = makeToken(RoleName.VIEWER);
    const fieldToken = makeToken(RoleName.FIELD_OPERATOR);
    const warehouseToken = makeToken(RoleName.WAREHOUSE_MANAGER);

    const viewerUpload = await request(app)
      .post('/api/v1/knowledge/documents')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        title: 'Test SOP',
        fileName: 'sop.txt',
        contentBase64: Buffer.from('Flood procedure').toString('base64'),
        source: 'NDMA',
        category: KnowledgeCategory.FLOOD_RESPONSE,
      });
    expect(viewerUpload.status).toBe(403);

    const fieldUpload = await request(app)
      .post('/api/v1/knowledge/documents')
      .set('Authorization', `Bearer ${fieldToken}`)
      .send({
        title: 'Test SOP',
        fileName: 'sop.txt',
        contentBase64: Buffer.from('Flood procedure').toString('base64'),
        source: 'NDMA',
        category: KnowledgeCategory.FLOOD_RESPONSE,
      });
    expect(fieldUpload.status).toBe(403);

    const whDelete = await request(app)
      .delete('/api/v1/knowledge/documents/00000000-0000-0000-0000-000000000001')
      .set('Authorization', `Bearer ${warehouseToken}`);
    expect(whDelete.status).toBe(403);

    const whLogs = await request(app)
      .get('/api/v1/rag/logs')
      .set('Authorization', `Bearer ${warehouseToken}`);
    expect(whLogs.status).toBe(403);
  });

  it('rejects disallowed extensions via schema validation', async () => {
    const coordToken = makeToken(RoleName.EMERGENCY_COORDINATOR);
    const res = await request(app)
      .post('/api/v1/knowledge/documents')
      .set('Authorization', `Bearer ${coordToken}`)
      .send({
        title: 'Executable Payload',
        fileName: 'payload.exe',
        contentBase64: Buffer.from('MZ90').toString('base64'),
        source: 'Untrusted',
        category: KnowledgeCategory.EMERGENCY_SOP,
      });
    expect(res.status).toBe(400);
  });

  it('marks document FAILED and never silently INDEXED when embeddings fail', async () => {
    vi.spyOn(knowledgeRepository, 'findDuplicateByChecksum').mockResolvedValue(null);
    vi.spyOn(knowledgeRepository, 'createDocument').mockResolvedValue({
      id: 'doc-fail-1',
      code: 'KB-TEST1',
      title: 'Cyclone Manual',
      fileName: 'cyclone.txt',
      source: 'NDMA',
      category: KnowledgeCategory.CYCLONE_RESPONSE,
      disasterType: 'CYCLONE',
      geographicRegion: 'ALL',
      version: 1,
      accessScope: [RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR],
    } as any);
    vi.spyOn(aiServiceClient, 'processRagDocument').mockResolvedValue({
      ok: true,
      data: {
        success: false,
        chunks: [],
        errorCode: 'EMBEDDING_UNAVAILABLE',
        errorMessage: 'All embedding providers offline',
      },
    });
    const markFailedSpy = vi.spyOn(knowledgeRepository, 'markFailed').mockResolvedValue({
      id: 'doc-fail-1',
      ingestionStatus: IngestionStatus.FAILED,
      errorMessage: 'All embedding providers offline',
    } as any);
    const saveChunksSpy = vi.spyOn(knowledgeRepository, 'saveIndexedChunks');

    const result = await knowledgeService.uploadAndIngest(
      {
        title: 'Cyclone Manual',
        fileName: 'cyclone.txt',
        contentBase64: Buffer.from('Cyclone shelter evacuation guidelines').toString('base64'),
        source: 'NDMA',
        category: KnowledgeCategory.CYCLONE_RESPONSE,
      },
      { userId: 'u-1', role: RoleName.EMERGENCY_COORDINATOR }
    );

    expect(markFailedSpy).toHaveBeenCalledOnce();
    expect(saveChunksSpy).not.toHaveBeenCalled();
    expect(result.ingestionStatus).toBe(IngestionStatus.FAILED);
  });

  it('prevents duplicate ingestion by checksum and blocks unauthorized role inspection', async () => {
    vi.spyOn(knowledgeRepository, 'findDuplicateByChecksum').mockResolvedValue({
      id: 'existing-1',
      code: 'KB-EXISTING',
      title: 'Existing Flood SOP',
    } as any);

    await expect(
      knowledgeService.uploadAndIngest(
        {
          title: 'Dup',
          fileName: 'dup.txt',
          contentBase64: Buffer.from('Same content').toString('base64'),
          source: 'NDMA',
          category: KnowledgeCategory.FLOOD_RESPONSE,
        },
        { userId: 'u-1', role: RoleName.EMERGENCY_COORDINATOR }
      )
    ).rejects.toThrow(/Duplicate document detected/);

    vi.spyOn(knowledgeRepository, 'findById').mockResolvedValue({
      id: 'restricted-doc',
      accessScope: [RoleName.SUPER_ADMIN, RoleName.EMERGENCY_COORDINATOR],
    } as any);

    await expect(knowledgeService.getById('restricted-doc', RoleName.VIEWER)).rejects.toThrow(/does not have access/);
  });

  it('classifies intents, handles empty evidence cleanly, and scopes 8-agent RAG context', async () => {
    expect(classifyIntent('flooded bridge detour', 'deliveries')).toBe('FLOOD_SOP');
    expect(classifyIntent('warehouse stock expiry FEFO', 'warehouses')).toBe('WAREHOUSE_INVENTORY');

    vi.spyOn(aiServiceClient, 'embedRagQuery').mockResolvedValue({
      ok: false,
      error: 'AI service offline in unit test',
    });
    vi.spyOn(ragRepository, 'hybridRetrieve').mockResolvedValue([]);
    vi.spyOn(ragRepository, 'createRetrievalLog').mockResolvedValue({} as any);

    const emptyRetrieval = await ragService.retrieveChunks(
      { query: 'nonexistent submarine manual', module: 'ai_assistant' },
      { userId: 'u-1', role: RoleName.VIEWER }
    );
    expect(emptyRetrieval.evidenceFound).toBe(false);
    expect(emptyRetrieval.citations).toEqual([]);
    expect(emptyRetrieval.message).toMatch(/No sufficiently relevant knowledge-base evidence/);

    vi.spyOn(ragRepository, 'hybridRetrieve').mockResolvedValue([
      {
        chunkId: 'chunk-sop-1',
        documentId: 'doc-1',
        documentName: 'Urban Flood SOP',
        documentType: 'TXT',
        source: 'NDMA',
        category: 'FLOOD_RESPONSE',
        disasterType: 'FLOOD',
        geographicRegion: 'Hyderabad',
        pageNumber: 1,
        sectionTitle: 'Flood Triage',
        chunkIndex: 0,
        content: 'Prioritize high-vulnerability zones and reserve FEFO water stock.',
        version: 1,
        embeddingModel: 'gemini-embedding-001',
        vectorScore: 0.85,
        ftsScore: 0.62,
        combinedScore: 0.785,
      },
    ]);

    const agentBundle = await ragService.retrieveForAllAgents({
      incidentId: '00000000-0000-0000-0000-000000000011',
      disasterType: 'FLOOD',
      title: 'Hyderabad Musi Basin Flood',
      description: 'Heavy overflow',
      actor: { userId: 'u-1', role: RoleName.EMERGENCY_COORDINATOR },
    });

    const expectedAgents = [
      'monitoring_agent',
      'assessment_agent',
      'resource_agent',
      'fleet_agent',
      'route_agent',
      'coordination_agent',
      'supervisor_agent',
      'communication_agent',
    ];
    for (const agentName of expectedAgents) {
      expect(agentBundle.ragContextByAgent[agentName]).toBeDefined();
      expect(agentBundle.ragContextByAgent[agentName].length).toBe(1);
    }
    expect(agentBundle.citations[0].chunkId).toBe('chunk-sop-1');

    // Verify queryWithCitations fuses live PostgreSQL DB + RAG without calling real Neon/Gemini
    vi.spyOn(prisma.incident, 'findMany').mockResolvedValue([] as any);
    vi.spyOn(prisma.warehouse, 'findMany').mockResolvedValue([] as any);
    vi.spyOn(prisma.roadSegment, 'findMany').mockResolvedValue([] as any);
    vi.spyOn(prisma.delivery, 'count').mockResolvedValue(0);
    vi.spyOn(aiServiceClient, 'generateRagAnswer').mockResolvedValue({
      ok: true,
      data: {
        sufficientEvidence: true,
        answer: 'Prioritize vulnerable zones and verify road blocks live.',
        citations: [{ chunkId: 'chunk-sop-1', documentTitle: 'Urban Flood SOP', pageNumber: 1 }],
        factsFromOperationalDb: ['0 active incidents recorded in DB snapshot'],
        recommendations: ['Verify FEFO stock'],
        missingInformation: [],
        uncertainty: 'Moderate',
        providerUsed: 'gemini',
        modelUsed: 'gemini-2.5-flash',
        fallbackUsed: false,
        aiUnavailable: false,
      },
    });

    const qaRes = await ragService.queryWithCitations(
      { query: 'How should flood relief be prioritized?', module: 'ai_assistant' },
      { userId: 'u-1', role: RoleName.EMERGENCY_COORDINATOR }
    );
    expect(qaRes.evidenceFound).toBe(true);
    expect(qaRes.provider).toBe('gemini');
    expect(qaRes.citations.length).toBe(1);
    expect(qaRes.operationalContext).toHaveProperty('source', 'LIVE_NEON_POSTGRESQL');
  });

  it('keeps public RAG within Viewer knowledge scope and excludes live operational data', async () => {
    vi.spyOn(aiServiceClient, 'embedRagQuery').mockResolvedValue({ ok: false, error: 'embeddings offline' });
    const retrieveSpy = vi.spyOn(ragRepository, 'hybridRetrieve').mockResolvedValue([]);
    vi.spyOn(ragRepository, 'createRetrievalLog').mockResolvedValue({} as any);
    const generateSpy = vi.spyOn(aiServiceClient, 'generateRagAnswer').mockResolvedValue({
      ok: true,
      data: {
        sufficientEvidence: false,
        answer: 'No sufficiently relevant public guidance was found.',
        citations: [],
        factsFromOperationalDb: [],
        recommendations: [],
        missingInformation: ['No relevant public guidance was retrieved.'],
        uncertainty: 'Insufficient evidence.',
        providerUsed: 'gemini',
        modelUsed: 'test-model',
        fallbackUsed: false,
        aiUnavailable: false,
      },
    });
    const findIncidentsSpy = vi.spyOn(prisma.incident, 'findMany');

    const result = await ragService.queryWithCitations(
      { query: 'How should a flood shelter distribute clean water?', module: 'public_assistant' },
      { role: RoleName.VIEWER }
    );

    expect(result.operationalContext).toEqual({});
    expect(retrieveSpy).toHaveBeenCalledWith(expect.objectContaining({ actorRole: RoleName.VIEWER }));
    expect(generateSpy).toHaveBeenCalledWith(expect.objectContaining({ operationalContext: {} }), undefined);
    expect(findIncidentsSpy).not.toHaveBeenCalled();
  });
});
