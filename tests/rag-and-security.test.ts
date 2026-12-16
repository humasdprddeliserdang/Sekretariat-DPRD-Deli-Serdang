import assert from "node:assert/strict";
import test from "node:test";
import {
  authenticateUser,
  canAccessMode,
  filterChunksForAccess,
  filterProcessingRecordsForRole,
  signSessionToken,
  verifySessionToken,
} from "../lib/access-control";
import {
  ChatAccessError,
  ChatValidationError,
  processChatRequest,
} from "../lib/chat-engine";
import { generateEmbedding } from "../lib/embedding";
import { GeminiServiceError, type GeminiClientLike } from "../lib/gemini";
import { checkRateLimit } from "../lib/rate-limit";
import { retrieveRelevantChunks } from "../lib/retrieval";
import { validateChatRequest, validateLoginRequest } from "../lib/validation";
import { cosineSimilarity } from "../lib/vector-math";
import type { KnowledgeIndex } from "../types";

function makeVector(seed: number, dim = 768): number[] {
  const vec = new Array<number>(dim).fill(0);
  vec[seed % dim] = 1;
  vec[(seed + 1) % dim] = 0.2;
  return vec;
}

function buildTestIndex(): KnowledgeIndex {
  return {
    schemaVersion: "1.0.0",
    generatedAt: "2026-12-16T00:00:00Z",
    scope: "full",
    embeddingModel: "gemini-embedding-001",
    embeddingDimensions: 768,
    chunkTargetTokens: 700,
    chunkOverlapTokens: 100,
    embeddingReady: true,
    summary: {
      totalManifestDocuments: 4,
      publishedDocuments: 3,
      indexedDocuments: 3,
      skippedDocuments: 1,
      failedDocuments: 0,
      totalChunks: 4,
      publicChunks: 2,
      internalChunks: 2,
    },
    processingRecords: [
      {
        documentId: "PUB-001",
        title: "Standar Pelayanan Publik",
        category: "pelayanan",
        accessMode: "PUBLIC",
        documentNumber: "SK-PPID/04/2026",
        version: "2.0",
        effectiveDate: "2026-02-01",
        status: "Published",
        workUnit: "PPID Utama",
        format: "md",
        sourceFile: "public/pelayanan/standar.md",
        processingStatus: "indexed",
        chunkCount: 1,
        tokenCount: 150,
        ocrUsed: false,
        updatedAt: "2026-12-16T00:00:00Z",
      },
      {
        documentId: "INT-001",
        title: "SOP Harmonisasi Internal",
        category: "sop",
        accessMode: "INTERNAL",
        documentNumber: "SOP-HKM/07/2026",
        version: "2.1",
        effectiveDate: "2026-01-15",
        status: "Published",
        workUnit: "Bagian Hukum",
        format: "md",
        sourceFile: "internal/sop/harmonisasi.md",
        processingStatus: "indexed",
        chunkCount: 1,
        tokenCount: 180,
        ocrUsed: false,
        updatedAt: "2026-12-16T00:00:00Z",
      },
      {
        documentId: "PUB-DRAFT",
        title: "Rancangan Tarif Baru",
        category: "pelayanan",
        accessMode: "PUBLIC",
        documentNumber: "DRAFT/01/2026",
        version: "0.5",
        effectiveDate: "2026-12-01",
        status: "Draft",
        workUnit: "PPID Utama",
        format: "md",
        sourceFile: "public/pelayanan/draft.md",
        processingStatus: "skipped_inactive",
        chunkCount: 0,
        tokenCount: 0,
        ocrUsed: false,
        updatedAt: "2026-12-16T00:00:00Z",
      },
    ],
    chunks: [
      {
        id: "PUB-001#chunk-0",
        content: "Pelayanan informasi publik digital gratis (Rp0), waktu maksimal 10 hari kerja.",
        embedding: makeVector(0),
        metadata: {
          documentId: "PUB-001",
          title: "Standar Pelayanan Publik",
          category: "pelayanan",
          accessMode: "PUBLIC",
          documentNumber: "SK-PPID/04/2026",
          version: "2.0",
          effectiveDate: "2026-02-01",
          status: "Published",
          workUnit: "PPID Utama",
          pageNumber: 2,
          section: "Pasal 2: Biaya Layanan",
          chunkIndex: 0,
          totalChunksInDoc: 1,
          tokenCount: 25,
          sourceFile: "public/pelayanan/standar.md",
        },
      },
      {
        id: "INT-001#chunk-0",
        content: "Paraf koordinasi berjenjang dimulai dari Kasubbag Perundang-undangan hingga Sekda.",
        embedding: makeVector(0), // sengaja dibuat vektor mirip untuk uji filter akses
        metadata: {
          documentId: "INT-001",
          title: "SOP Harmonisasi Internal",
          category: "sop",
          accessMode: "INTERNAL",
          documentNumber: "SOP-HKM/07/2026",
          version: "2.1",
          effectiveDate: "2026-01-15",
          status: "Published",
          workUnit: "Bagian Hukum",
          pageNumber: 2,
          section: "Pasal 3: Paraf Koordinasi",
          chunkIndex: 0,
          totalChunksInDoc: 1,
          tokenCount: 25,
          sourceFile: "internal/sop/harmonisasi.md",
        },
      },
      {
        id: "PUB-OLD#chunk-0",
        content: "Aturan lama 14 hari kerja yang sudah diarsipkan.",
        embedding: makeVector(0),
        metadata: {
          documentId: "PUB-OLD",
          title: "Standar Pelayanan Lama",
          category: "pelayanan",
          accessMode: "PUBLIC",
          documentNumber: "SK-PPID/01/2023",
          version: "1.0",
          effectiveDate: "2023-01-10",
          status: "Archived",
          workUnit: "PPID Utama",
          pageNumber: 1,
          section: "Bagian Lama",
          chunkIndex: 0,
          totalChunksInDoc: 1,
          tokenCount: 15,
          sourceFile: "public/pelayanan/lama.md",
        },
      },
      {
        id: "PUB-OTHER#chunk-0",
        content: "Kanal pengaduan SP4N-LAPOR! melalui lapor.go.id.",
        embedding: makeVector(200),
        metadata: {
          documentId: "PUB-OTHER",
          title: "FAQ Pengaduan",
          category: "faq",
          accessMode: "PUBLIC",
          documentNumber: "FAQ-JDIH/01/2026",
          version: "1.2",
          effectiveDate: "2026-03-01",
          status: "Published",
          workUnit: "Tim JDIH",
          pageNumber: 1,
          section: "Bagian II: Pengaduan",
          chunkIndex: 0,
          totalChunksInDoc: 1,
          tokenCount: 15,
          sourceFile: "public/faq/faq.md",
        },
      },
    ],
  };
}

function createMockGeminiClient(
  vector: number[],
  answerText = "**Fakta Dokumen Resmi:** Biaya layanan gratis [SK-PPID/04/2026, Versi 2.0, Hal. 2]."
): GeminiClientLike {
  return {
    models: {
      embedContent: async () => ({
        embeddings: [{ values: vector }],
      }),
      generateContent: async () => ({
        text: answerText,
      }),
    },
  };
}

test("Cosine similarity menghitung kemiripan vektor dengan akurat", () => {
  assert.ok(cosineSimilarity([1, 0, 0], [1, 0, 0]) > 0.999);
  assert.equal(cosineSimilarity([1, 0, 0], [0, 1, 0]), 0);
  assert.equal(cosineSimilarity([], []), 0);
});

test("Filter akses: dokumen INTERNAL dan dokumen non-Published tidak pernah lolos di mode PUBLIC", () => {
  const index = buildTestIndex();
  const publicChunks = filterChunksForAccess(index.chunks, "PUBLIC", "PUBLIC");

  assert.equal(publicChunks.length, 2);
  assert.ok(publicChunks.every((c) => c.metadata.accessMode === "PUBLIC"));
  assert.ok(publicChunks.every((c) => c.metadata.status === "Published"));
  assert.ok(!publicChunks.some((c) => c.metadata.documentId === "INT-001"));
  assert.ok(!publicChunks.some((c) => c.metadata.documentId === "PUB-OLD"));
});

test("Filter akses: mode INTERNAL ditolak untuk role PUBLIC dan diizinkan untuk ASN/ADMIN", () => {
  assert.equal(canAccessMode("PUBLIC", "INTERNAL"), false);
  assert.equal(canAccessMode("ASN", "INTERNAL"), true);
  assert.equal(canAccessMode("ADMIN", "INTERNAL"), true);

  const index = buildTestIndex();
  const asnChunks = filterChunksForAccess(index.chunks, "INTERNAL", "ASN");
  assert.equal(asnChunks.length, 3); // 2 PUBLIC Published + 1 INTERNAL Published (Archived tetap dibuang)
  assert.ok(!asnChunks.some((c) => c.metadata.status !== "Published"));
});

test("Retrieval engine mengembalikan maksimal 5 chunk terbaik yang terurut skornya", () => {
  const index = buildTestIndex();
  // Tambahkan 6 chunk publik lagi agar total kandidat > 5
  for (let i = 0; i < 6; i++) {
    index.chunks.push({
      id: `EXTRA-${i}#chunk-0`,
      content: `Konten tambahan ${i}`,
      embedding: makeVector(0),
      metadata: {
        ...index.chunks[0].metadata,
        documentId: `EXTRA-${i}`,
      },
    });
  }

  const res = retrieveRelevantChunks({
    queryEmbedding: makeVector(0),
    mode: "PUBLIC",
    role: "PUBLIC",
    indexOverride: index,
  });

  assert.equal(res.matches.length, 5);
  assert.ok(res.matches[0].similarity >= res.matches[4].similarity);
});

test("Chat engine menolak mode INTERNAL dari user PUBLIC dengan ChatAccessError (403)", async () => {
  const index = buildTestIndex();
  await assert.rejects(
    () =>
      processChatRequest({
        rawBody: { question: "Bagaimana SOP harmonisasi?", mode: "INTERNAL" },
        role: "PUBLIC",
        geminiClient: createMockGeminiClient(makeVector(0)),
        indexOverride: index,
      }),
    ChatAccessError
  );
});

test("Chat engine mengembalikan jawaban ber-sitasi lengkap (dokumen, versi, halaman, pasal) untuk mode PUBLIC", async () => {
  const index = buildTestIndex();
  const result = await processChatRequest({
    rawBody: { question: "Berapa biaya pelayanan informasi?", mode: "PUBLIC" },
    role: "PUBLIC",
    geminiClient: createMockGeminiClient(makeVector(0)),
    indexOverride: index,
  });

  assert.equal(result.found, true);
  assert.equal(result.mode, "PUBLIC");
  assert.ok(result.sources.length >= 1);
  assert.equal(result.sources[0].documentId, "PUB-001");
  assert.equal(result.sources[0].version, "2.0");
  assert.equal(result.sources[0].pageNumber, 2);
  assert.equal(result.sources[0].section, "Pasal 2: Biaya Layanan");
  assert.ok(result.sources.every((s) => s.accessMode === "PUBLIC"));
});

test("Chat engine mengembalikan found=false apabila dokumen tidak ditemukan / skor di bawah ambang batas", async () => {
  const index = buildTestIndex();
  const result = await processChatRequest({
    rawBody: { question: "Apa syarat izin luar angkasa?", mode: "PUBLIC" },
    role: "PUBLIC",
    geminiClient: createMockGeminiClient(makeVector(500)),
    indexOverride: index,
  });

  assert.equal(result.found, false);
  assert.equal(result.sources.length, 0);
  assert.match(result.answer, /belum ditemukan/i);
});

test("Validasi input menolak pertanyaan terlalu pendek, terlalu panjang, dan membatasi riwayat percakapan", () => {
  assert.equal(validateChatRequest({ question: "a", mode: "PUBLIC" }).ok, false);
  assert.equal(
    validateChatRequest({ question: "x".repeat(2005), mode: "PUBLIC" }).ok,
    false
  );
  assert.equal(
    validateChatRequest({ question: "Halo?", mode: "RAHASIA" }).ok,
    false
  );

  const longHistory = Array.from({ length: 12 }, (_, i) => ({
    role: i % 2 === 0 ? "user" : "assistant",
    content: `Pesan ke-${i}`,
  }));
  const valid = validateChatRequest({
    question: "Bagaimana alur layanan?",
    mode: "PUBLIC",
    history: longHistory,
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.history?.length, 6);
  }

  assert.equal(validateLoginRequest({ username: "ab", password: "123" }).ok, false);
});

test("Gemini error handling memetakan kuota 429 dan error auth tanpa membocorkan API key", async () => {
  const failingClient: GeminiClientLike = {
    models: {
      embedContent: async () => {
        throw new Error("429 RESOURCE_EXHAUSTED for AIzaSyDummySecretKey1234567890123");
      },
      generateContent: async () => ({ text: "" }),
    },
  };

  await assert.rejects(
    () =>
      generateEmbedding("uji error", {
        client: failingClient,
        dimensions: 768,
      }),
    (err: unknown) => {
      assert.ok(err instanceof GeminiServiceError);
      assert.equal(err.statusCode, 429);
      assert.ok(!err.message.includes("AIzaSy"));
      return true;
    }
  );
});

test("Autentikasi, HMAC session token tamper detection, dan dashboard role filtering", () => {
  const login = authenticateUser("admin.sitaridig", "AdminSitaridigLocal2026!");
  assert.equal(login.ok, true);
  if (login.ok) {
    const token = signSessionToken(login.session);
    const verified = verifySessionToken(token);
    assert.equal(verified.authenticated, true);
    assert.equal(verified.role, "ADMIN");

    // Token yang dimodifikasi harus ditolak
    const tampered = `${token.slice(0, -3)}xyz`;
    const rejected = verifySessionToken(tampered);
    assert.equal(rejected.authenticated, false);
    assert.equal(rejected.role, "PUBLIC");
  }

  const index = buildTestIndex();
  const publicVisible = filterProcessingRecordsForRole(
    index.processingRecords,
    "PUBLIC"
  );
  assert.equal(publicVisible.length, 1);
  assert.equal(publicVisible[0].documentId, "PUB-001");

  const adminVisible = filterProcessingRecordsForRole(
    index.processingRecords,
    "ADMIN"
  );
  assert.equal(adminVisible.length, 3);
});

test("Rate limiter memblokir permintaan melebihi kuota jendela waktu", () => {
  const key = `test-ip-${Date.now()}`;
  const r1 = checkRateLimit(key, 2, 60_000);
  const r2 = checkRateLimit(key, 2, 60_000);
  const r3 = checkRateLimit(key, 2, 60_000);

  assert.equal(r1.allowed, true);
  assert.equal(r2.allowed, true);
  assert.equal(r3.allowed, false);
  assert.ok(r3.retryAfterSeconds >= 1);
});

test("Chat engine melempar ChatValidationError untuk payload rusak", async () => {
  await assert.rejects(
    () =>
      processChatRequest({
        rawBody: { question: "" },
        role: "PUBLIC",
      }),
    ChatValidationError
  );
});
