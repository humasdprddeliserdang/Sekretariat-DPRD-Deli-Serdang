export type AccessMode = 'PUBLIC' | 'INTERNAL';

export type DocumentStatus = 'Published' | 'Draft' | 'Archived' | 'Inactive';

export type DocumentFormat = 'md' | 'txt' | 'pdf' | 'docx' | 'xlsx';

export type UserRole = 'PUBLIC' | 'ASN' | 'ADMIN';

export interface ManifestDocument {
  id: string;
  title: string;
  category: string;
  accessMode: AccessMode;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  status: DocumentStatus;
  workUnit: string;
  filePath: string;
  format: DocumentFormat;
  requiresOcr?: boolean;
  ocrTextPath?: string;
  description?: string;
  tags?: string[];
  supersedes?: string;
}

export interface KnowledgeManifest {
  schemaVersion: string;
  updatedAt: string;
  organization: string;
  documents: ManifestDocument[];
}

export interface ChunkMetadata {
  documentId: string;
  title: string;
  category: string;
  accessMode: AccessMode;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  status: DocumentStatus;
  workUnit: string;
  pageNumber: number | null;
  section: string | null;
  chunkIndex: number;
  totalChunksInDoc: number;
  tokenCount: number;
  sourceFile: string;
}

export interface KnowledgeChunk {
  id: string;
  content: string;
  embedding: number[];
  metadata: ChunkMetadata;
}

export type DocumentProcessingStatus =
  | 'indexed'
  | 'skipped_inactive'
  | 'excluded_by_scope'
  | 'failed'
  | 'pending_embedding';

export interface DocumentProcessingRecord {
  documentId: string;
  title: string;
  category: string;
  accessMode: AccessMode;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  status: DocumentStatus;
  workUnit: string;
  format: DocumentFormat;
  sourceFile: string;
  description?: string;
  processingStatus: DocumentProcessingStatus;
  chunkCount: number;
  tokenCount: number;
  ocrUsed: boolean;
  updatedAt: string;
  errorMessage?: string;
  warnings?: string[];
}

export interface KnowledgeIndexSummary {
  totalManifestDocuments: number;
  publishedDocuments: number;
  indexedDocuments: number;
  skippedDocuments: number;
  failedDocuments: number;
  totalChunks: number;
  publicChunks: number;
  internalChunks: number;
}

export interface KnowledgeIndex {
  schemaVersion: string;
  generatedAt: string;
  scope: 'full' | 'public';
  embeddingModel: string;
  embeddingDimensions: number;
  chunkTargetTokens: number;
  chunkOverlapTokens: number;
  embeddingReady: boolean;
  summary: KnowledgeIndexSummary;
  processingRecords: DocumentProcessingRecord[];
  chunks: KnowledgeChunk[];
}

export interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatRequestPayload {
  question: string;
  mode: AccessMode;
  history?: ChatHistoryTurn[];
}

export interface ChatSourceReference {
  chunkId: string;
  documentId: string;
  title: string;
  documentNumber: string;
  version: string;
  effectiveDate: string;
  category: string;
  accessMode: AccessMode;
  workUnit: string;
  pageNumber: number | null;
  section: string | null;
  similarity: number;
  excerpt: string;
}

export interface ChatResponsePayload {
  answer: string;
  mode: AccessMode;
  found: boolean;
  sources: ChatSourceReference[];
  modelUsed: string;
  retrievalStats: {
    candidateChunks: number;
    selectedChunks: number;
    topSimilarity: number;
  };
  disclaimer: string;
}

export interface AuthSession {
  authenticated: boolean;
  username: string;
  role: UserRole;
  displayName: string;
  expiresAt?: number;
}
