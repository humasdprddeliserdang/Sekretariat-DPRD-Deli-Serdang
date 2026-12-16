import { GoogleGenAI } from "@google/genai";
import { getGeminiConfig } from "@/lib/config";
import type { ChatHistoryTurn } from "@/types";

export class GeminiServiceError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 502, code = "GEMINI_ERROR") {
    super(message);
    this.name = "GeminiServiceError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface GeminiClientLike {
  models: {
    embedContent: (params: {
      model: string;
      contents: string;
      config?: {
        outputDimensionality?: number;
        taskType?: string;
        title?: string;
      };
    }) => Promise<{
      embeddings?: Array<{ values?: number[] }>;
    }>;
    generateContent: (params: {
      model: string;
      contents: Array<{
        role: "user" | "model";
        parts: Array<{ text: string }>;
      }>;
      config?: {
        systemInstruction?: string;
        temperature?: number;
        maxOutputTokens?: number;
      };
    }) => Promise<{
      text?: string;
    }>;
  };
}

export function createGeminiClient(apiKeyOverride?: string): GeminiClientLike {
  const { apiKey } = getGeminiConfig();
  const resolvedKey = (apiKeyOverride ?? apiKey).trim();
  if (!resolvedKey) {
    throw new GeminiServiceError(
      "GEMINI_API_KEY belum dikonfigurasi pada environment server.",
      503,
      "MISSING_API_KEY"
    );
  }
  return new GoogleGenAI({ apiKey: resolvedKey }) as unknown as GeminiClientLike;
}

export function mapGeminiError(error: unknown): GeminiServiceError {
  if (error instanceof GeminiServiceError) {
    return error;
  }

  const rawMessage =
    error instanceof Error ? error.message : "Kesalahan komunikasi dengan Gemini API.";

  // Jangan pernah mengekspos API key atau detail internal sensitif
  const sanitized = rawMessage.replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED_KEY]");

  if (/429|RESOURCE_EXHAUSTED|quota|rate/i.test(sanitized)) {
    return new GeminiServiceError(
      "Kuota atau batas permintaan Gemini API sementara terlampaui. Silakan coba lagi beberapa saat lagi.",
      429,
      "GEMINI_RATE_LIMIT"
    );
  }

  if (/401|403|API_KEY_INVALID|PERMISSION_DENIED|UNAUTHENTICATED/i.test(sanitized)) {
    return new GeminiServiceError(
      "Otentikasi Gemini API gagal. Periksa konfigurasi GEMINI_API_KEY di server.",
      502,
      "GEMINI_AUTH_ERROR"
    );
  }

  if (/404|NOT_FOUND/i.test(sanitized)) {
    return new GeminiServiceError(
      "Model Gemini yang dikonfigurasi tidak ditemukan atau tidak tersedia.",
      502,
      "GEMINI_MODEL_NOT_FOUND"
    );
  }

  return new GeminiServiceError(
    "Layanan Gemini AI sedang mengalami gangguan. Silakan coba kembali.",
    502,
    "GEMINI_UPSTREAM_ERROR"
  );
}

export async function generateGroundedAnswer(params: {
  systemInstruction: string;
  contextBlock: string;
  question: string;
  history?: ChatHistoryTurn[];
  client?: GeminiClientLike;
}): Promise<{ text: string; modelUsed: string }> {
  const { chatModel } = getGeminiConfig();
  const client = params.client ?? createGeminiClient();

  const contents: Array<{
    role: "user" | "model";
    parts: Array<{ text: string }>;
  }> = [];

  if (params.history && params.history.length > 0) {
    for (const turn of params.history) {
      contents.push({
        role: turn.role === "assistant" ? "model" : "user",
        parts: [{ text: turn.content }],
      });
    }
  }

  contents.push({
    role: "user",
    parts: [
      {
        text: `${params.contextBlock}\n\nPERTANYAAN PENGGUNA:\n${params.question}`,
      },
    ],
  });

  try {
    const response = await client.models.generateContent({
      model: chatModel,
      contents,
      config: {
        systemInstruction: params.systemInstruction,
        temperature: 0.15,
        maxOutputTokens: 1400,
      },
    });

    const text = response.text?.trim();
    if (!text) {
      throw new GeminiServiceError(
        "Gemini mengembalikan respons kosong.",
        502,
        "EMPTY_RESPONSE"
      );
    }

    return { text, modelUsed: chatModel };
  } catch (error) {
    throw mapGeminiError(error);
  }
}
