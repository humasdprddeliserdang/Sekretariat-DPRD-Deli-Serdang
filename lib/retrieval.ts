import { filterChunksForAccess } from "@/lib/access-control";
import { RAG_CONFIG } from "@/lib/config";
import { loadKnowledgeIndex } from "@/lib/knowledge-engine";
import { cosineSimilarity } from "@/lib/vector-math";
import type {
  AccessMode,
  KnowledgeChunk,
  KnowledgeIndex,
  UserRole,
} from "@/types";

export interface RetrievedChunkMatch {
  chunk: KnowledgeChunk;
  similarity: number;
}

export interface RetrievalOutput {
  matches: RetrievedChunkMatch[];
  candidateCount: number;
  topSimilarity: number;
  indexReady: boolean;
}

/**
 * Mengambil maksimal 5 chunk terbaik berdasarkan cosine similarity setelah
 * menerapkan filter hak akses dan status Published secara ketat di server.
 */
export function retrieveRelevantChunks(params: {
  queryEmbedding: number[];
  mode: AccessMode;
  role: UserRole;
  maxResults?: number;
  minSimilarity?: number;
  indexOverride?: KnowledgeIndex;
}): RetrievalOutput {
  const index = params.indexOverride ?? loadKnowledgeIndex();
  const maxResults = Math.min(
    RAG_CONFIG.maxRetrievedChunks,
    Math.max(1, params.maxResults ?? RAG_CONFIG.maxRetrievedChunks)
  );
  const minSimilarity =
    params.minSimilarity ?? RAG_CONFIG.minSimilarityThreshold;

  const accessibleChunks = filterChunksForAccess(
    index.chunks,
    params.mode,
    params.role
  );

  if (!index.embeddingReady || accessibleChunks.length === 0) {
    return {
      matches: [],
      candidateCount: accessibleChunks.length,
      topSimilarity: 0,
      indexReady: index.embeddingReady,
    };
  }

  const scored: RetrievedChunkMatch[] = [];
  for (const chunk of accessibleChunks) {
    if (!Array.isArray(chunk.embedding) || chunk.embedding.length === 0) {
      continue;
    }
    const similarity = cosineSimilarity(params.queryEmbedding, chunk.embedding);
    scored.push({ chunk, similarity });
  }

  scored.sort((a, b) => b.similarity - a.similarity);

  const topSimilarity = scored[0]?.similarity ?? 0;
  const filtered = scored
    .filter((item) => item.similarity >= minSimilarity)
    .slice(0, maxResults);

  return {
    matches: filtered,
    candidateCount: accessibleChunks.length,
    topSimilarity,
    indexReady: index.embeddingReady,
  };
}
