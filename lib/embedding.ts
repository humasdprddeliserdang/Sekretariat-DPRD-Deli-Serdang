import { getGeminiConfig } from "@/lib/config";
import {
  createGeminiClient,
  GeminiServiceError,
  mapGeminiError,
  type GeminiClientLike,
} from "@/lib/gemini";

export type EmbeddingTaskType = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

export async function generateEmbedding(
  text: string,
  options: {
    taskType?: EmbeddingTaskType;
    title?: string;
    dimensions?: number;
    client?: GeminiClientLike;
    apiKey?: string;
  } = {}
): Promise<number[]> {
  const config = getGeminiConfig();
  const dimensions = options.dimensions ?? config.embeddingDimensions;
  const taskType = options.taskType ?? "RETRIEVAL_QUERY";
  const client = options.client ?? createGeminiClient(options.apiKey);

  const cleaned = text.trim();
  if (!cleaned) {
    throw new GeminiServiceError(
      "Teks untuk embedding tidak boleh kosong.",
      400,
      "EMPTY_EMBEDDING_INPUT"
    );
  }

  try {
    const response = await client.models.embedContent({
      model: config.embeddingModel,
      contents: cleaned,
      config: {
        outputDimensionality: dimensions,
        taskType,
        ...(taskType === "RETRIEVAL_DOCUMENT" && options.title
          ? { title: options.title }
          : {}),
      },
    });

    const values = response.embeddings?.[0]?.values;
    if (!values || !Array.isArray(values) || values.length === 0) {
      throw new GeminiServiceError(
        "Gemini Embedding API tidak mengembalikan vektor embedding.",
        502,
        "EMPTY_EMBEDDING_RESPONSE"
      );
    }

    return values;
  } catch (error) {
    throw mapGeminiError(error);
  }
}
