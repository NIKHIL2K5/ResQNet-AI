import { DeliveryStatus, IncidentStatus, KnowledgeCategory, Prisma, RoleName } from '@prisma/client';
import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import { logger } from '../../config/logger';
import { aiServiceClient } from '../../integrations/ai-client';
import { ragRepository } from './rag.repository';
import { RagActor, RagModule, RagQueryInput, RetrieveChunksInput, RetrievedChunkCandidate } from './rag.types';

const DEFAULT_MIN_SCORE = 0.22;
const DEFAULT_TOP_K = 6;

const AGENT_RAG_CONFIG: Record<string, { label: string; categories: KnowledgeCategory[]; queryHint: string }> = {
  monitoring_agent: {
    label: 'Incident Intelligence / Monitoring Agent',
    categories: [
      KnowledgeCategory.DISASTER_GUIDELINE,
      KnowledgeCategory.EMERGENCY_SOP,
      KnowledgeCategory.GOVERNMENT_MANUAL,
      KnowledgeCategory.FLOOD_RESPONSE,
      KnowledgeCategory.EARTHQUAKE_RESPONSE,
      KnowledgeCategory.CYCLONE_RESPONSE,
    ],
    queryHint: 'incident classification severity assessment triage response procedure',
  },
  assessment_agent: {
    label: 'Weather & Population Assessment Agent',
    categories: [
      KnowledgeCategory.FLOOD_RESPONSE,
      KnowledgeCategory.CYCLONE_RESPONSE,
      KnowledgeCategory.FOOD_WATER_DISTRIBUTION,
      KnowledgeCategory.DISASTER_GUIDELINE,
    ],
    queryHint: 'precipitation wind speed flood population water liters rations shelter per person',
  },
  resource_agent: {
    label: 'Resource & Warehouse Intelligence Agent',
    categories: [
      KnowledgeCategory.FOOD_WATER_DISTRIBUTION,
      KnowledgeCategory.MEDICAL_SUPPLY,
      KnowledgeCategory.WAREHOUSE_LOGISTICS,
    ],
    queryHint: 'relief resource allocation quantity FEFO expiry inventory dispatch staging',
  },
  fleet_agent: {
    label: 'Fleet Intelligence Agent',
    categories: [KnowledgeCategory.WAREHOUSE_LOGISTICS, KnowledgeCategory.ROAD_SAFETY],
    queryHint: 'vehicle dispatch load weight water-fording fleet availability convoy staging',
  },
  route_agent: {
    label: 'Route Intelligence Agent',
    categories: [KnowledgeCategory.ROAD_SAFETY, KnowledgeCategory.FLOOD_RESPONSE],
    queryHint: 'road hazard flood depth bridge weight water-fording vehicle convoy safety detour',
  },
  coordination_agent: {
    label: 'Logistics & Coordination Agent',
    categories: [KnowledgeCategory.EMERGENCY_SOP, KnowledgeCategory.WAREHOUSE_LOGISTICS, KnowledgeCategory.ROAD_SAFETY],
    queryHint: 'delivery prioritization relief order dispatch coordination execution SOP',
  },
  supervisor_agent: {
    label: 'Relief Plan Validation Agent',
    categories: [
      KnowledgeCategory.GOVERNMENT_MANUAL,
      KnowledgeCategory.EMERGENCY_SOP,
      KnowledgeCategory.DISASTER_GUIDELINE,
    ],
    queryHint: 'relief plan compliance verification audit human approval safety checks missing evidence',
  },
  communication_agent: {
    label: 'Crisis Communication Agent',
    categories: [KnowledgeCategory.EMERGENCY_SOP, KnowledgeCategory.GOVERNMENT_MANUAL],
    queryHint: 'public warning emergency bulletin stakeholder notification safety advisory',
  },
};

export function classifyIntent(query: string, module: RagModule): string {
  const q = query.toLowerCase();
  if (q.includes('flood') || q.includes('water level') || q.includes('inundat')) return 'FLOOD_SOP';
  if (q.includes('weather') || q.includes('rain') || q.includes('wind') || q.includes('cyclone')) {
    return 'WEATHER_GUIDANCE';
  }
  if (q.includes('warehouse') || q.includes('stock') || q.includes('expir') || q.includes('inventory')) {
    return 'WAREHOUSE_INVENTORY';
  }
  if (q.includes('route') || q.includes('road') || q.includes('hazard') || q.includes('bridge')) {
    return 'ROUTE_SAFETY';
  }
  if (q.includes('deliver') || q.includes('vehicle') || q.includes('fleet') || q.includes('dispatch')) {
    return 'LOGISTICS_DISPATCH';
  }
  if (q.includes('food') || q.includes('water') || q.includes('medical') || q.includes('ration')) {
    return 'RESOURCE_ALLOCATION';
  }
  if (module === 'approvals') return 'PLAN_VALIDATION';
  if (module === 'incidents') return 'INCIDENT_SOP';
  return 'GENERAL_SOP';
}

function isStandaloneGreeting(query: string): boolean {
  const normalized = query.trim().toLowerCase().replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim();
  return /^(hi|hello|hey|hiya|good morning|good afternoon|good evening)( there)?( how are you)?$/.test(normalized);
}

function toCitation(c: RetrievedChunkCandidate) {
  return {
    chunkId: c.chunkId,
    documentId: c.documentId,
    documentName: c.documentName,
    documentType: c.documentType,
    source: c.source,
    category: c.category,
    disasterType: c.disasterType,
    geographicRegion: c.geographicRegion,
    pageNumber: c.pageNumber,
    sectionTitle: c.sectionTitle,
    chunkIndex: c.chunkIndex,
    version: c.version,
    embeddingModel: c.embeddingModel,
    score: Number(c.combinedScore.toFixed(4)),
    vectorScore: Number(c.vectorScore.toFixed(4)),
    ftsScore: Number(c.ftsScore.toFixed(4)),
    excerpt: c.content.slice(0, 260),
  };
}

export const ragService = {
  /**
   * Always fetches live verified operational facts from Neon PostgreSQL — never replaced by RAG.
   */
  async buildOperationalContext(incidentId?: string, module?: RagModule): Promise<Record<string, unknown>> {
    if (module === 'public_assistant') return {};
    const now = new Date();
    const [activeIncidents, targetIncident, warehouses, roadHazards, activeDeliveries] = await Promise.all([
      prisma.incident.findMany({
        where: { deletedAt: null, status: { notIn: [IncidentStatus.RESOLVED, IncidentStatus.CANCELLED] } },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          code: true,
          title: true,
          disasterType: true,
          severity: true,
          status: true,
          totalAffectedPopulation: true,
        },
      }),
      incidentId
        ? prisma.incident.findFirst({
            where: { id: incidentId, deletedAt: null },
            include: {
              affectedZones: { take: 8, select: { name: true, affectedPopulation: true, severity: true } },
              weatherObservations: {
                orderBy: { observedAt: 'desc' },
                take: 2,
                select: {
                  locationName: true,
                  temperatureC: true,
                  precipitationMm: true,
                  windSpeedKmh: true,
                  observedAt: true,
                  isStale: true,
                  source: true,
                },
              },
            },
          })
        : Promise.resolve(null),
      prisma.warehouse.findMany({
        where: { deletedAt: null, isAvailable: true },
        take: 6,
        select: {
          code: true,
          name: true,
          city: true,
          inventoryItems: {
            where: {
              isExpired: false,
              OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
            },
            select: {
              sku: true,
              name: true,
              category: true,
              unit: true,
              quantityOnHand: true,
              quantityReserved: true,
            },
          },
        },
      }),
      prisma.roadSegment.findMany({
        where: { hazardStatus: { in: ['FLOODED', 'BLOCKED', 'RESTRICTED'] } },
        take: 6,
        select: { code: true, name: true, hazardStatus: true, severity: true, verificationStatus: true },
      }),
      module === 'deliveries' || module === 'ai_assistant'
        ? prisma.delivery.count({
            where: {
              status: {
                in: [
                  DeliveryStatus.PENDING_DISPATCH,
                  DeliveryStatus.DISPATCHED,
                  DeliveryStatus.IN_TRANSIT,
                  DeliveryStatus.ARRIVED,
                ],
              },
            },
          })
        : Promise.resolve(0),
    ]);

    const warehouseSummary = warehouses.map((w) => ({
      code: w.code,
      name: w.name,
      city: w.city,
      nonExpiredItems: w.inventoryItems.slice(0, 6).map((item) => ({
        sku: item.sku,
        name: item.name,
        category: item.category,
        availableQty: Math.max(0, item.quantityOnHand - item.quantityReserved),
        unit: item.unit,
      })),
    }));

    return {
      source: 'LIVE_NEON_POSTGRESQL',
      queriedAt: now.toISOString(),
      activeIncidentCount: activeIncidents.length,
      activeIncidents,
      targetIncident: targetIncident
        ? {
            id: targetIncident.id,
            code: targetIncident.code,
            title: targetIncident.title,
            disasterType: targetIncident.disasterType,
            severity: targetIncident.severity,
            status: targetIncident.status,
            affectedPopulation: targetIncident.totalAffectedPopulation,
            zones: targetIncident.affectedZones,
            latestWeather: targetIncident.weatherObservations,
          }
        : null,
      warehouses: warehouseSummary,
      activeRoadHazards: roadHazards,
      activeDeliveriesInProgress: activeDeliveries,
    };
  },

  async retrieveChunks(input: RetrieveChunksInput, actor: RagActor) {
    const started = Date.now();
    const topK = input.topK ?? DEFAULT_TOP_K;
    const minScore = input.minScore ?? DEFAULT_MIN_SCORE;
    const intent = classifyIntent(input.query, input.module);

    const embedRes = await aiServiceClient.embedRagQuery(input.query, actor.correlationId);
    const embeddingOk = embedRes.ok && embedRes.data.success && Array.isArray(embedRes.data.embedding);
    const queryEmbedding = embeddingOk ? embedRes.data.embedding! : null;

    if (!embeddingOk) {
      logger.warn({ reason: embedRes.ok ? embedRes.data.errorMessage : embedRes.error }, 'RAG query embedding unavailable; using FTS-only fallback');
    }

    const candidates = await ragRepository.hybridRetrieve({
      queryText: input.query,
      queryEmbedding,
      actorRole: actor.role,
      categories: input.categories,
      disasterType: input.disasterType,
      geographicRegion: input.geographicRegion,
      topK,
    });

    // Merge/deduplicate by chunkId & filter above threshold
    const seen = new Set<string>();
    const filtered: RetrievedChunkCandidate[] = [];
    for (const row of candidates) {
      if (seen.has(row.chunkId)) continue;
      seen.add(row.chunkId);
      if (row.combinedScore >= minScore || (row.ftsScore > 0 && (queryEmbedding === null || row.vectorScore === 0))) {
        filtered.push(row);
      }
      if (filtered.length >= topK) break;
    }

    const latencyMs = Date.now() - started;
    const vectorMatchCount = filtered.filter((c) => c.vectorScore > 0.1).length;
    const ftsMatchCount = filtered.filter((c) => c.ftsScore > 0).length;
    const citations = filtered.map(toCitation);

    await ragRepository
      .createRetrievalLog({
        actorId: actor.userId,
        actorRole: actor.role,
        module: input.module,
        queryText: input.query.slice(0, 500),
        intent,
        filters: {
          categories: input.categories ?? null,
          disasterType: input.disasterType ?? null,
          geographicRegion: input.geographicRegion ?? null,
          minScore,
          topK,
        } as Prisma.InputJsonValue,
        retrievedChunkIds: filtered.map((c) => c.chunkId) as Prisma.InputJsonValue,
        citationCount: citations.length,
        vectorMatchCount,
        ftsMatchCount,
        topScore: filtered[0]?.combinedScore,
        embeddingProvider: embeddingOk ? embedRes.data.provider ?? undefined : 'fts-only',
        embeddingModel: embeddingOk ? embedRes.data.model ?? undefined : 'postgresql-tsvector',
        latencyMs,
        incidentId: input.incidentId,
      })
      .catch((err) => logger.warn({ err }, 'Failed to write RetrievalLog entry'));

    return {
      intent,
      evidenceFound: filtered.length > 0,
      message:
        filtered.length > 0
          ? `Retrieved ${filtered.length} relevant knowledge-base chunk(s).`
          : 'No sufficiently relevant knowledge-base evidence was retrieved for the current query and role permissions.',
      embeddingProvider: embeddingOk ? embedRes.data.provider : 'fts-only',
      embeddingModel: embeddingOk ? embedRes.data.model : 'postgresql-tsvector',
      latencyMs,
      chunks: filtered,
      citations,
    };
  },

  /**
   * Shared retrieval across all 8 ResQNet agents so each agent receives role-focused SOP chunks.
   */
  async retrieveForAllAgents(params: {
    incidentId: string;
    disasterType: string;
    title: string;
    description: string;
    geographicRegion?: string;
    actor: RagActor;
  }) {
    const ragContextByAgent: Record<string, Array<Record<string, unknown>>> = {};
    const citationMap = new Map<string, ReturnType<typeof toCitation>>();

    const entries = Object.entries(AGENT_RAG_CONFIG);
    await Promise.all(
      entries.map(async ([agentKey, cfg]) => {
        const res = await this.retrieveChunks(
          {
            query: `${params.disasterType} ${params.title} ${cfg.queryHint}`.slice(0, 600),
            module: 'agents',
            incidentId: params.incidentId,
            categories: cfg.categories,
            disasterType: params.disasterType,
            geographicRegion: params.geographicRegion,
            topK: 3,
            minScore: 0.18,
          },
          params.actor
        );

        ragContextByAgent[agentKey] = res.chunks.map((c) => ({
          chunkId: c.chunkId,
          documentId: c.documentId,
          documentName: c.documentName,
          documentType: c.documentType,
          source: c.source,
          category: c.category,
          pageNumber: c.pageNumber,
          sectionTitle: c.sectionTitle,
          version: c.version,
          score: Number(c.combinedScore.toFixed(4)),
          content: c.content.slice(0, 650),
        }));

        for (const cit of res.citations) {
          if (!citationMap.has(cit.chunkId)) {
            citationMap.set(cit.chunkId, cit);
          }
        }
      })
    );

    return {
      ragContextByAgent,
      citations: Array.from(citationMap.values()),
    };
  },

  async queryWithCitations(input: RagQueryInput, actor: RagActor) {
    const started = Date.now();
    if (isStandaloneGreeting(input.query)) {
      return {
        intent: 'GENERAL_GREETING',
        evidenceFound: false,
        answer: 'Hello! I can help with general disaster-response procedures and publicly available guidance. What would you like to know?',
        factsFromOperationalDb: [],
        recommendations: [],
        missingInformation: [],
        uncertainty: '',
        citations: [],
        operationalContext: {},
        provider: 'none',
        model: 'conversational-greeting',
        fallbackUsed: false,
        latencyMs: Date.now() - started,
      };
    }
    const priorUserQuestions = (input.conversationHistory ?? [])
      .filter((turn) => turn.role === 'user')
      .slice(-3)
      .map((turn) => turn.content);
    const retrievalInput = priorUserQuestions.length
      ? { ...input, query: [...priorUserQuestions, input.query].join('\n').slice(-2000) }
      : input;
    const [retrieval, operationalContext] = await Promise.all([
      this.retrieveChunks(retrievalInput, actor),
      input.module === 'public_assistant'
        ? Promise.resolve({})
        : this.buildOperationalContext(input.incidentId, input.module),
    ]);

    const genRes = await aiServiceClient.generateRagAnswer(
      {
        query: input.query,
        module: input.module,
        disasterType: input.disasterType,
        geographicRegion: input.geographicRegion,
        topK: input.topK ?? DEFAULT_TOP_K,
        candidates: retrieval.chunks.map((c) => ({
          chunkId: c.chunkId,
          documentId: c.documentId,
          documentName: c.documentName,
          documentType: c.documentType,
          source: c.source,
          category: c.category,
          disasterType: c.disasterType,
          geographicRegion: c.geographicRegion,
          pageNumber: c.pageNumber,
          sectionTitle: c.sectionTitle,
          chunkIndex: c.chunkIndex,
          content: c.content,
          version: c.version,
          embeddingModel: c.embeddingModel,
          vectorScore: c.vectorScore,
          ftsScore: c.ftsScore,
          combinedScore: c.combinedScore,
        })),
        operationalContext,
        conversationHistory: input.conversationHistory?.slice(-10),
        preferredProvider: input.preferredProvider,
      },
      actor.correlationId
    );

    if (!genRes.ok) {
      return {
        intent: retrieval.intent,
        evidenceFound: retrieval.evidenceFound,
        answer: retrieval.evidenceFound
          ? `Retrieved ${retrieval.citations.length} relevant SOP excerpts, while live LLM synthesis is temporarily unavailable (${genRes.error}). Review the cited SOP sections and live operational telemetry below.`
          : 'No sufficiently relevant knowledge-base evidence was retrieved, and live LLM synthesis is temporarily unavailable.',
        factsFromOperationalDb: [] as string[],
        recommendations: retrieval.citations.map(
          (c) => `Consult ${c.documentName} (p.${c.pageNumber}, v${c.version}): ${c.excerpt}...`
        ),
        missingInformation: [
          ...(retrieval.evidenceFound ? [] : ['No matching SOP chunks exceeded relevance threshold in Knowledge Base.']),
          `LLM gateway unavailable: ${genRes.error}`,
        ],
        uncertainty: 'Human verification required.',
        citations: retrieval.citations,
        operationalContext,
        provider: 'none',
        model: 'deterministic-retrieval-only',
        fallbackUsed: true,
        latencyMs: Date.now() - started,
      };
    }

    await ragRepository
      .createRetrievalLog({
        actorId: actor.userId,
        actorRole: actor.role,
        module: `${input.module}:answer`,
        queryText: input.query.slice(0, 500),
        intent: retrieval.intent,
        filters: {
          preferredProvider: input.preferredProvider ?? null,
          disasterType: input.disasterType ?? null,
        } as Prisma.InputJsonValue,
        retrievedChunkIds: retrieval.chunks.map((c) => c.chunkId) as Prisma.InputJsonValue,
        citationCount: genRes.data.citations.length,
        vectorMatchCount: retrieval.chunks.filter((c) => c.vectorScore > 0.1).length,
        ftsMatchCount: retrieval.chunks.filter((c) => c.ftsScore > 0).length,
        topScore: retrieval.chunks[0]?.combinedScore,
        embeddingProvider: retrieval.embeddingProvider ?? undefined,
        embeddingModel: retrieval.embeddingModel ?? undefined,
        llmProvider: genRes.data.providerUsed ?? undefined,
        llmModel: genRes.data.modelUsed ?? undefined,
        fallbackUsed: genRes.data.fallbackUsed,
        latencyMs: Date.now() - started,
        incidentId: input.incidentId,
      })
      .catch(() => {});

    return {
      intent: retrieval.intent,
      evidenceFound: genRes.data.sufficientEvidence,
      answer: genRes.data.answer,
      factsFromOperationalDb: genRes.data.factsFromOperationalDb ?? [],
      recommendations: genRes.data.recommendations ?? [],
      missingInformation: genRes.data.missingInformation ?? [],
      uncertainty: genRes.data.uncertainty ?? '',
      citations: genRes.data.citations.length > 0 ? genRes.data.citations : retrieval.citations,
      operationalContext,
      provider: genRes.data.providerUsed ?? 'deterministic',
      model: genRes.data.modelUsed ?? 'deterministic',
      fallbackUsed: genRes.data.fallbackUsed,
      latencyMs: Date.now() - started,
    };
  },

  async getLogs(limit = 50, moduleFilter?: string) {
    return ragRepository.listRetrievalLogs(limit, moduleFilter);
  },

  async getHealth() {
    const [aiHealth, indexedDocs, indexedChunks] = await Promise.all([
      aiServiceClient.getRagHealth(),
      prisma.knowledgeDocument.count({ where: { deletedAt: null, isLatestVersion: true, ingestionStatus: 'INDEXED' } }),
      prisma.knowledgeChunk.count(),
    ]);

    return {
      pgvectorEnabled: true,
      embeddingDimensions: Number(env.AI_SERVICE_URL ? 768 : 768),
      indexedDocuments: indexedDocs,
      indexedChunks,
      aiServiceRagHealth: aiHealth.ok ? aiHealth.data : { reachable: false, error: aiHealth.error },
    };
  },
};
