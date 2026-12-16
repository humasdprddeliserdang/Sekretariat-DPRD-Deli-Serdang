import { NextResponse } from "next/server";
import {
  APP_NAME,
  getDeploymentScope,
  getGeminiConfig,
  isInternalScopeEnabled,
} from "@/lib/config";
import { loadKnowledgeIndex } from "@/lib/knowledge-engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const gemini = getGeminiConfig();
  const index = loadKnowledgeIndex();

  return NextResponse.json({
    app: APP_NAME,
    status: "ok",
    deploymentScope: getDeploymentScope(),
    internalModeEnabled: isInternalScopeEnabled(),
    geminiConfigured: Boolean(gemini.apiKey),
    chatModel: gemini.chatModel,
    embeddingModel: gemini.embeddingModel,
    embeddingDimensions: gemini.embeddingDimensions,
    knowledgeIndex: {
      generatedAt: index.generatedAt,
      embeddingReady: index.embeddingReady,
      totalChunks: index.summary.totalChunks,
      publicChunks: index.summary.publicChunks,
      internalChunks: isInternalScopeEnabled()
        ? index.summary.internalChunks
        : 0,
    },
  });
}
