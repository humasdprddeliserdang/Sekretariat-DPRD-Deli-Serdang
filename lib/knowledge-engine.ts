import fs from "node:fs";
import path from "node:path";
import {
  canViewDocumentDetail,
  filterProcessingRecordsForRole,
} from "@/lib/access-control";
import { isInternalScopeEnabled } from "@/lib/config";
import type {
  DocumentProcessingRecord,
  KnowledgeChunk,
  KnowledgeIndex,
  UserRole,
} from "@/types";

let cachedIndex: KnowledgeIndex | null = null;
let cachedMtimeMs = 0;

export function getKnowledgeIndexPath(): string {
  return path.join(process.cwd(), "src", "generated", "kb-index.json");
}

/**
 * Membaca knowledge index JSON secara read-only (kompatibel Vercel serverless, tanpa menulis filesystem runtime).
 */
export function loadKnowledgeIndex(): KnowledgeIndex {
  const indexPath = getKnowledgeIndexPath();

  if (!fs.existsSync(indexPath)) {
    return {
      schemaVersion: "1.0.0",
      generatedAt: "",
      scope: isInternalScopeEnabled() ? "full" : "public",
      embeddingModel: "gemini-embedding-001",
      embeddingDimensions: 768,
      chunkTargetTokens: 700,
      chunkOverlapTokens: 100,
      embeddingReady: false,
      summary: {
        totalManifestDocuments: 0,
        publishedDocuments: 0,
        indexedDocuments: 0,
        skippedDocuments: 0,
        failedDocuments: 0,
        totalChunks: 0,
        publicChunks: 0,
        internalChunks: 0,
      },
      processingRecords: [],
      chunks: [],
    };
  }

  const stat = fs.statSync(indexPath);
  if (cachedIndex && cachedMtimeMs === stat.mtimeMs) {
    return cachedIndex;
  }

  const raw = fs.readFileSync(indexPath, "utf8");
  const parsed = JSON.parse(raw) as KnowledgeIndex;

  // Jika deployment diset ke scope=public, buang dokumen internal di memori sebagai pertahanan berlapis
  if (!isInternalScopeEnabled()) {
    parsed.chunks = parsed.chunks.filter(
      (c) => c.metadata.accessMode === "PUBLIC"
    );
    parsed.processingRecords = parsed.processingRecords.filter(
      (r) => r.accessMode === "PUBLIC"
    );
  }

  cachedIndex = parsed;
  cachedMtimeMs = stat.mtimeMs;
  return parsed;
}

export function clearKnowledgeIndexCache(): void {
  cachedIndex = null;
  cachedMtimeMs = 0;
}

export function getDashboardDocuments(role: UserRole): {
  indexMeta: Omit<KnowledgeIndex, "chunks" | "processingRecords">;
  documents: DocumentProcessingRecord[];
  roleFilteredSummary: {
    visibleDocuments: number;
    publishedVisible: number;
    totalVisibleChunks: number;
    publicVisible: number;
    internalVisible: number;
  };
} {
  const index = loadKnowledgeIndex();
  const visibleDocs = filterProcessingRecordsForRole(
    index.processingRecords,
    role
  );

  const publicVisible = visibleDocs.filter(
    (d) => d.accessMode === "PUBLIC"
  ).length;
  const internalVisible = visibleDocs.filter(
    (d) => d.accessMode === "INTERNAL"
  ).length;
  const publishedVisible = visibleDocs.filter(
    (d) => d.status === "Published"
  ).length;
  const totalVisibleChunks = visibleDocs.reduce(
    (sum, d) => sum + d.chunkCount,
    0
  );

  return {
    indexMeta: {
      schemaVersion: index.schemaVersion,
      generatedAt: index.generatedAt,
      scope: index.scope,
      embeddingModel: index.embeddingModel,
      embeddingDimensions: index.embeddingDimensions,
      chunkTargetTokens: index.chunkTargetTokens,
      chunkOverlapTokens: index.chunkOverlapTokens,
      embeddingReady: index.embeddingReady,
      summary: index.summary,
    },
    documents: visibleDocs,
    roleFilteredSummary: {
      visibleDocuments: visibleDocs.length,
      publishedVisible,
      totalVisibleChunks,
      publicVisible,
      internalVisible,
    },
  };
}

export function getDocumentDetail(
  documentId: string,
  role: UserRole
): {
  record: DocumentProcessingRecord;
  chunks: Array<Omit<KnowledgeChunk, "embedding">>;
} | null {
  const index = loadKnowledgeIndex();
  const record = index.processingRecords.find(
    (r) => r.documentId === documentId
  );
  if (!record || !canViewDocumentDetail(record, role)) {
    return null;
  }

  const chunks = index.chunks
    .filter((c) => c.metadata.documentId === documentId)
    .map((c) => ({
      id: c.id,
      content: c.content,
      metadata: c.metadata,
    }));

  return { record, chunks };
}
