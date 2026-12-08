-- Enable pgvector extension on Neon PostgreSQL
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateEnums
CREATE TYPE "KnowledgeCategory" AS ENUM (
  'DISASTER_GUIDELINE',
  'EMERGENCY_SOP',
  'GOVERNMENT_MANUAL',
  'FLOOD_RESPONSE',
  'EARTHQUAKE_RESPONSE',
  'CYCLONE_RESPONSE',
  'MEDICAL_SUPPLY',
  'FOOD_WATER_DISTRIBUTION',
  'WAREHOUSE_LOGISTICS',
  'ROAD_SAFETY',
  'HISTORICAL_REPORT',
  'CASE_STUDY'
);

CREATE TYPE "IngestionStatus" AS ENUM (
  'PENDING',
  'PROCESSING',
  'INDEXED',
  'FAILED',
  'REINDEXING'
);

-- Alter existing tables for citation persistence
ALTER TABLE "Assessment" ADD COLUMN IF NOT EXISTS "ragCitations" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "ReliefPlan" ADD COLUMN IF NOT EXISTS "ragCitations" JSONB NOT NULL DEFAULT '[]';

-- CreateTable KnowledgeDocument
CREATE TABLE "KnowledgeDocument" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "fileSizeBytes" INTEGER NOT NULL,
  "checksumSha256" TEXT NOT NULL,
  "cloudinaryUrl" TEXT,
  "cloudinaryPublicId" TEXT,
  "source" TEXT NOT NULL,
  "category" "KnowledgeCategory" NOT NULL,
  "disasterType" TEXT NOT NULL DEFAULT 'GENERAL',
  "geographicRegion" TEXT NOT NULL DEFAULT 'ALL',
  "version" INTEGER NOT NULL DEFAULT 1,
  "isLatestVersion" BOOLEAN NOT NULL DEFAULT true,
  "parentDocumentId" TEXT,
  "accessScope" "RoleName"[] NOT NULL,
  "ingestionStatus" "IngestionStatus" NOT NULL DEFAULT 'PENDING',
  "embeddingModel" TEXT,
  "embeddingDimensions" INTEGER,
  "chunkCount" INTEGER NOT NULL DEFAULT 0,
  "errorMessage" TEXT,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "uploadedById" TEXT,
  "deletedAt" TIMESTAMPTZ(6),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "KnowledgeDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable KnowledgeChunk with vector(768) and generated tsvector
CREATE TABLE "KnowledgeChunk" (
  "id" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "documentName" TEXT NOT NULL,
  "documentType" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "category" "KnowledgeCategory" NOT NULL,
  "disasterType" TEXT NOT NULL DEFAULT 'GENERAL',
  "geographicRegion" TEXT NOT NULL DEFAULT 'ALL',
  "pageNumber" INTEGER NOT NULL DEFAULT 1,
  "sectionTitle" TEXT,
  "chunkIndex" INTEGER NOT NULL,
  "content" TEXT NOT NULL,
  "tokenEstimate" INTEGER NOT NULL DEFAULT 0,
  "accessScope" "RoleName"[] NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "embeddingModel" TEXT NOT NULL,
  "embedding" vector(768),
  "searchVector" tsvector GENERATED ALWAYS AS (
    to_tsvector('english', coalesce("documentName", '') || ' ' || coalesce("sectionTitle", '') || ' ' || coalesce("content", ''))
  ) STORED,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "KnowledgeChunk_pkey" PRIMARY KEY ("id")
);

-- CreateTable RetrievalLog
CREATE TABLE "RetrievalLog" (
  "id" TEXT NOT NULL,
  "actorId" TEXT,
  "actorRole" TEXT,
  "module" TEXT NOT NULL,
  "queryText" TEXT NOT NULL,
  "intent" TEXT,
  "filters" JSONB NOT NULL DEFAULT '{}',
  "retrievedChunkIds" JSONB NOT NULL DEFAULT '[]',
  "citationCount" INTEGER NOT NULL DEFAULT 0,
  "vectorMatchCount" INTEGER NOT NULL DEFAULT 0,
  "ftsMatchCount" INTEGER NOT NULL DEFAULT 0,
  "topScore" DOUBLE PRECISION,
  "embeddingProvider" TEXT,
  "embeddingModel" TEXT,
  "llmProvider" TEXT,
  "llmModel" TEXT,
  "fallbackUsed" BOOLEAN NOT NULL DEFAULT false,
  "latencyMs" INTEGER NOT NULL DEFAULT 0,
  "incidentId" TEXT,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "RetrievalLog_pkey" PRIMARY KEY ("id")
);

-- Indexes & Foreign Keys
CREATE UNIQUE INDEX "KnowledgeDocument_code_key" ON "KnowledgeDocument"("code");
CREATE INDEX "KnowledgeDocument_category_disasterType_geographicRegion_idx" ON "KnowledgeDocument"("category", "disasterType", "geographicRegion");
CREATE INDEX "KnowledgeDocument_ingestionStatus_isLatestVersion_idx" ON "KnowledgeDocument"("ingestionStatus", "isLatestVersion");
CREATE INDEX "KnowledgeDocument_checksumSha256_idx" ON "KnowledgeDocument"("checksumSha256");

CREATE UNIQUE INDEX "KnowledgeChunk_documentId_chunkIndex_key" ON "KnowledgeChunk"("documentId", "chunkIndex");
CREATE INDEX "KnowledgeChunk_category_disasterType_geographicRegion_idx" ON "KnowledgeChunk"("category", "disasterType", "geographicRegion");
CREATE INDEX "KnowledgeChunk_accessScope_gin_idx" ON "KnowledgeChunk" USING gin ("accessScope");
CREATE INDEX "KnowledgeChunk_searchVector_gin_idx" ON "KnowledgeChunk" USING gin ("searchVector");
CREATE INDEX "KnowledgeChunk_embedding_hnsw_idx" ON "KnowledgeChunk" USING hnsw ("embedding" vector_cosine_ops);

CREATE INDEX "RetrievalLog_module_createdAt_idx" ON "RetrievalLog"("module", "createdAt");
CREATE INDEX "RetrievalLog_actorId_createdAt_idx" ON "RetrievalLog"("actorId", "createdAt");
CREATE INDEX "RetrievalLog_incidentId_idx" ON "RetrievalLog"("incidentId");

ALTER TABLE "KnowledgeDocument" ADD CONSTRAINT "KnowledgeDocument_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "KnowledgeChunk" ADD CONSTRAINT "KnowledgeChunk_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "KnowledgeDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RetrievalLog" ADD CONSTRAINT "RetrievalLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
