import type { AccessMode } from "@/types";

export const APP_NAME = "SITARIDIG CHATBOT";
export const APP_FULL_NAME =
  "SITARIDIG (Sistem Tata Risalah Digital Sekretariat DPRD Kabupaten Deli Serdang) CHATBOT";

export function getDeploymentScope(): "full" | "public" {
  const scope = process.env.APP_DEPLOYMENT_SCOPE?.trim().toLowerCase();
  return scope === "public" ? "public" : "full";
}

export function isInternalScopeEnabled(): boolean {
  return getDeploymentScope() === "full";
}

export function getGeminiConfig() {
  const rawKey = process.env.GEMINI_API_KEY?.trim() || "";
  const apiKey =
    rawKey === "your_gemini_api_key_here" || rawKey.startsWith("your_")
      ? ""
      : rawKey;
  const chatModel = process.env.GEMINI_CHAT_MODEL?.trim() || "gemini-2.5-flash";
  const embeddingModel =
    process.env.GEMINI_EMBEDDING_MODEL?.trim() || "gemini-embedding-001";
  const rawDim = Number(process.env.GEMINI_EMBEDDING_DIMENSIONS || "768");
  const embeddingDimensions =
    Number.isFinite(rawDim) && rawDim > 0 ? Math.floor(rawDim) : 768;

  return {
    apiKey,
    chatModel,
    embeddingModel,
    embeddingDimensions,
  };
}

export function getRateLimitConfig() {
  const maxRequests = Number(process.env.RATE_LIMIT_MAX_REQUESTS || "20");
  const windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS || "60000");
  return {
    maxRequests: Number.isFinite(maxRequests) && maxRequests > 0 ? maxRequests : 20,
    windowMs: Number.isFinite(windowMs) && windowMs > 0 ? windowMs : 60000,
  };
}

export const RAG_CONFIG = {
  chunkTargetTokens: 700,
  chunkOverlapTokens: 100,
  maxRetrievedChunks: 5,
  minSimilarityThreshold: 0.25,
  maxConversationHistoryTurns: 6,
  maxQuestionLength: 2000,
  minQuestionLength: 2,
} as const;

export function normalizeAccessMode(value: unknown): AccessMode {
  return value === "INTERNAL" ? "INTERNAL" : "PUBLIC";
}
