import { IngestionStatus, KnowledgeCategory, RoleName } from '@prisma/client';

export interface UploadKnowledgeDocumentInput {
  title: string;
  fileName: string;
  mimeType?: string;
  contentBase64: string;
  source: string;
  category: KnowledgeCategory;
  disasterType?: string;
  geographicRegion?: string;
  accessScope?: RoleName[];
  parentDocumentId?: string;
}

export interface ListKnowledgeDocumentsFilter {
  category?: KnowledgeCategory;
  disasterType?: string;
  geographicRegion?: string;
  ingestionStatus?: IngestionStatus;
  search?: string;
  actorRole: RoleName;
  skip: number;
  take: number;
}
