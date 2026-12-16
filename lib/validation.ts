import { RAG_CONFIG } from "@/lib/config";
import type { AccessMode, ChatHistoryTurn, ChatRequestPayload } from "@/types";

export interface ValidationSuccess<T> {
  ok: true;
  data: T;
}

export interface ValidationFailure {
  ok: false;
  error: string;
}

export type ValidationResult<T> = ValidationSuccess<T> | ValidationFailure;

export function sanitizePlainText(input: string): string {
  // Remove ASCII control chars except newline and tab
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/\r\n/g, "\n")
    .trim();
}

export function validateChatRequest(
  rawBody: unknown
): ValidationResult<ChatRequestPayload> {
  if (!rawBody || typeof rawBody !== "object") {
    return { ok: false, error: "Payload permintaan harus berupa objek JSON." };
  }

  const body = rawBody as Record<string, unknown>;

  if (typeof body.question !== "string") {
    return { ok: false, error: "Pertanyaan wajib diisi dalam bentuk teks." };
  }

  const cleanQuestion = sanitizePlainText(body.question);
  if (cleanQuestion.length < RAG_CONFIG.minQuestionLength) {
    return {
      ok: false,
      error: `Pertanyaan terlalu singkat (minimal ${RAG_CONFIG.minQuestionLength} karakter).`,
    };
  }
  if (cleanQuestion.length > RAG_CONFIG.maxQuestionLength) {
    return {
      ok: false,
      error: `Pertanyaan melebihi batas maksimal ${RAG_CONFIG.maxQuestionLength} karakter.`,
    };
  }

  let mode: AccessMode = "PUBLIC";
  if (body.mode !== undefined) {
    if (body.mode !== "PUBLIC" && body.mode !== "INTERNAL") {
      return {
        ok: false,
        error: "Mode chatbot tidak valid. Pilih PUBLIC atau INTERNAL.",
      };
    }
    mode = body.mode;
  }

  const sanitizedHistory: ChatHistoryTurn[] = [];
  if (body.history !== undefined) {
    if (!Array.isArray(body.history)) {
      return { ok: false, error: "Riwayat percakapan harus berupa array." };
    }

    const recent = body.history.slice(-RAG_CONFIG.maxConversationHistoryTurns);
    for (const item of recent) {
      if (!item || typeof item !== "object") continue;
      const turn = item as Record<string, unknown>;
      if (
        (turn.role === "user" || turn.role === "assistant") &&
        typeof turn.content === "string"
      ) {
        const cleanContent = sanitizePlainText(turn.content).slice(0, 1200);
        if (cleanContent.length > 0) {
          sanitizedHistory.push({
            role: turn.role,
            content: cleanContent,
          });
        }
      }
    }
  }

  return {
    ok: true,
    data: {
      question: cleanQuestion,
      mode,
      history: sanitizedHistory,
    },
  };
}

export function validateLoginRequest(
  rawBody: unknown
): ValidationResult<{ username: string; password: string }> {
  if (!rawBody || typeof rawBody !== "object") {
    return { ok: false, error: "Payload login tidak valid." };
  }
  const body = rawBody as Record<string, unknown>;
  if (typeof body.username !== "string" || typeof body.password !== "string") {
    return { ok: false, error: "Username dan password wajib diisi." };
  }

  const username = sanitizePlainText(body.username);
  const password = body.password;

  if (username.length < 3 || username.length > 64) {
    return { ok: false, error: "Username harus antara 3 hingga 64 karakter." };
  }
  if (password.length < 6 || password.length > 128) {
    return { ok: false, error: "Password harus antara 6 hingga 128 karakter." };
  }

  return {
    ok: true,
    data: { username, password },
  };
}
