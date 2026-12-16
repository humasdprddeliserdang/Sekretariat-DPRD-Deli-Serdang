import { canAccessMode } from "@/lib/access-control";
import { getGeminiConfig } from "@/lib/config";
import { generateEmbedding } from "@/lib/embedding";
import {
  generateGroundedAnswer,
  GeminiServiceError,
  type GeminiClientLike,
} from "@/lib/gemini";
import { retrieveRelevantChunks } from "@/lib/retrieval";
import {
  buildSystemPrompt,
  formatContextForPrompt,
} from "@/lib/system-prompt";
import { validateChatRequest } from "@/lib/validation";
import type {
  ChatResponsePayload,
  ChatSourceReference,
  KnowledgeIndex,
  UserRole,
} from "@/types";

export class ChatAccessError extends Error {
  public readonly statusCode = 403;
  constructor(message: string) {
    super(message);
    this.name = "ChatAccessError";
  }
}

export class ChatValidationError extends Error {
  public readonly statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = "ChatValidationError";
  }
}

export async function processChatRequest(params: {
  rawBody: unknown;
  role: UserRole;
  geminiClient?: GeminiClientLike;
  indexOverride?: KnowledgeIndex;
}): Promise<ChatResponsePayload> {
  // 1-2. Validasi input pertanyaan & riwayat
  const validation = validateChatRequest(params.rawBody);
  if (!validation.ok) {
    throw new ChatValidationError(validation.error);
  }

  const { question, mode, history } = validation.data;

  // 3. Validasi hak akses mode di sisi server (tidak pernah percaya browser)
  if (!canAccessMode(params.role, mode)) {
    throw new ChatAccessError(
      mode === "INTERNAL"
        ? "Akses ke Mode INTERNAL ASN ditolak. Silakan masuk menggunakan akun ASN atau Admin yang berwenang."
        : "Akses mode chatbot tidak diizinkan."
    );
  }

  // 4. Hasilkan embedding pertanyaan
  const queryEmbedding = await generateEmbedding(question, {
    taskType: "RETRIEVAL_QUERY",
    client: params.geminiClient,
  });

  // 5-7. Cari chunk relevan, terapkan filter akses & Published, ambil maksimal 5 terbaik
  const retrieval = retrieveRelevantChunks({
    queryEmbedding,
    mode,
    role: params.role,
    indexOverride: params.indexOverride,
  });

  if (!retrieval.indexReady) {
    throw new GeminiServiceError(
      "Knowledge index belum memiliki embedding aktif. Jalankan `npm run kb:build` secara lokal dengan GEMINI_API_KEY yang valid sebelum deployment.",
      503,
      "KB_INDEX_NOT_READY"
    );
  }

  const { chatModel } = getGeminiConfig();

  // Jika tidak ada chunk relevan yang lolos ambang batas, jangan mengarang jawaban
  if (retrieval.matches.length === 0) {
    return {
      answer:
        "Informasi mengenai pertanyaan tersebut **belum ditemukan** dalam basis pengetahuan resmi pada mode " +
        mode +
        ".\n\nSilakan periksa kembali kata kunci pertanyaan, pastikan Anda menggunakan mode yang sesuai (Publik vs Internal ASN), atau hubungi unit layanan PPID/Bagian Hukum terkait.",
      mode,
      found: false,
      sources: [],
      modelUsed: chatModel,
      retrievalStats: {
        candidateChunks: retrieval.candidateCount,
        selectedChunks: 0,
        topSimilarity: retrieval.topSimilarity,
      },
      disclaimer:
        "Jawaban dihasilkan oleh sistem SITARIDIG CHATBOT tanpa ditemukan rujukan dokumen yang memenuhi ambang relevansi.",
    };
  }

  // 8-9. Susun system prompt & konteks dokumen tidak tepercaya, lalu panggil Gemini
  const systemInstruction = buildSystemPrompt(mode);
  const contextBlock = formatContextForPrompt(retrieval.matches);

  const generated = await generateGroundedAnswer({
    systemInstruction,
    contextBlock,
    question,
    history,
    client: params.geminiClient,
  });

  // 10. Kembalikan jawaban dan metadata sumber resmi
  const sources: ChatSourceReference[] = retrieval.matches.map(
    ({ chunk, similarity }) => ({
      chunkId: chunk.id,
      documentId: chunk.metadata.documentId,
      title: chunk.metadata.title,
      documentNumber: chunk.metadata.documentNumber,
      version: chunk.metadata.version,
      effectiveDate: chunk.metadata.effectiveDate,
      category: chunk.metadata.category,
      accessMode: chunk.metadata.accessMode,
      workUnit: chunk.metadata.workUnit,
      pageNumber: chunk.metadata.pageNumber,
      section: chunk.metadata.section,
      similarity: Number(similarity.toFixed(4)),
      excerpt:
        chunk.content.length > 260
          ? `${chunk.content.slice(0, 257)}...`
          : chunk.content,
    })
  );

  return {
    answer: generated.text,
    mode,
    found: true,
    sources,
    modelUsed: generated.modelUsed,
    retrievalStats: {
      candidateChunks: retrieval.candidateCount,
      selectedChunks: retrieval.matches.length,
      topSimilarity: Number(retrieval.topSimilarity.toFixed(4)),
    },
    disclaimer:
      "Informasi bersumber dari dokumen resmi pada basis pengetahuan SITARIDIG Sekretariat DPRD Kabupaten Deli Serdang. Verifikasi naskah hukum/risalah final tetap mengacu pada salinan resmi yang disahkan.",
  };
}
