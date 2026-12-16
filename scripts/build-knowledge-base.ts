import fs from "node:fs";
import path from "node:path";
import { chunkDocumentText } from "../lib/chunker";
import { getGeminiConfig, RAG_CONFIG } from "../lib/config";
import { parseDocumentFile } from "../lib/document-parser";
import { generateEmbedding } from "../lib/embedding";
import type {
  DocumentProcessingRecord,
  KnowledgeChunk,
  KnowledgeIndex,
} from "../types";
import {
  getKnowledgeBaseRoot,
  loadLocalEnvFiles,
  loadManifest,
  validateManifest,
} from "./kb-utils";

interface BuildCliOptions {
  scope: "full" | "public";
  dryRun: boolean;
  enableOcr: boolean;
}

function parseBuildArgs(argv: string[]): BuildCliOptions {
  const scopeArg = argv.find((a) => a.startsWith("--scope="));
  const rawScope = scopeArg?.slice("--scope=".length).toLowerCase();
  const scope: "full" | "public" =
    rawScope === "public" || process.env.KB_PUBLIC_ONLY === "true"
      ? "public"
      : "full";

  return {
    scope,
    dryRun: argv.includes("--dry-run"),
    enableOcr: argv.includes("--ocr"),
  };
}

async function main() {
  const rootDir = process.cwd();
  loadLocalEnvFiles(rootDir);

  const options = parseBuildArgs(process.argv.slice(2));
  const geminiConfig = getGeminiConfig();
  const nowIso = new Date().toISOString();

  console.log("==============================================================");
  console.log("  SITARIDIG CHATBOT - Knowledge Base Index Builder");
  console.log("==============================================================");
  console.log(`Scope build      : ${options.scope.toUpperCase()}`);
  console.log(`Model embedding  : ${geminiConfig.embeddingModel}`);
  console.log(`Dimensi vektor   : ${geminiConfig.embeddingDimensions}`);
  console.log(
    `Target chunk     : ~${RAG_CONFIG.chunkTargetTokens} token (overlap ~${RAG_CONFIG.chunkOverlapTokens} token)`
  );
  console.log(
    `Mode dry-run     : ${options.dryRun ? "YA (tanpa panggilan Gemini API)" : "TIDAK (live embedding)"}`
  );

  if (!options.dryRun && !geminiConfig.apiKey) {
    console.error(
      "\n[ERROR] GEMINI_API_KEY belum diset pada environment (.env / .env.local / shell)."
    );
    console.error(
      "Embedding model gemini-embedding-001 membutuhkan GEMINI_API_KEY yang valid."
    );
    console.error(
      "Untuk menguji ekstraksi & chunking tanpa API key, gunakan: npx tsx scripts/build-knowledge-base.ts --dry-run\n"
    );
    process.exit(1);
  }

  // 1. Membaca manifest
  const manifest = loadManifest(rootDir);
  const kbRoot = getKnowledgeBaseRoot(rootDir);

  // 2. Memvalidasi metadata manifest
  const issues = validateManifest(manifest, rootDir);
  const errors = issues.filter((i) => i.level === "error");
  const warnings = issues.filter((i) => i.level === "warning");

  for (const w of warnings) {
    console.warn(`[WARN] ${w.documentId}: ${w.message}`);
  }
  if (errors.length > 0) {
    for (const e of errors) {
      console.error(`[ERROR] ${e.documentId}: ${e.message}`);
    }
    console.error("\nBuild dibatalkan karena terdapat kesalahan validasi manifest.");
    process.exit(1);
  }

  const allChunks: KnowledgeChunk[] = [];
  const processingRecords: DocumentProcessingRecord[] = [];

  let publishedCount = 0;
  let indexedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (const doc of manifest.documents) {
    if (doc.status === "Published") {
      publishedCount += 1;
    }

    // Jika scope build = public, dokumen INTERNAL tidak dimasukkan ke index publik
    if (options.scope === "public" && doc.accessMode === "INTERNAL") {
      skippedCount += 1;
      processingRecords.push({
        documentId: doc.id,
        title: doc.title,
        category: doc.category,
        accessMode: doc.accessMode,
        documentNumber: doc.documentNumber,
        version: doc.version,
        effectiveDate: doc.effectiveDate,
        status: doc.status,
        workUnit: doc.workUnit,
        format: doc.format,
        sourceFile: doc.filePath,
        description: doc.description,
        processingStatus: "excluded_by_scope",
        chunkCount: 0,
        tokenCount: 0,
        ocrUsed: false,
        updatedAt: nowIso,
      });
      console.log(`  [SKIP-SCOPE] ${doc.id}: dikecualikan pada scope public.`);
      continue;
    }

    // 3. Memeriksa status Published
    if (doc.status !== "Published") {
      skippedCount += 1;
      processingRecords.push({
        documentId: doc.id,
        title: doc.title,
        category: doc.category,
        accessMode: doc.accessMode,
        documentNumber: doc.documentNumber,
        version: doc.version,
        effectiveDate: doc.effectiveDate,
        status: doc.status,
        workUnit: doc.workUnit,
        format: doc.format,
        sourceFile: doc.filePath,
        description: doc.description,
        processingStatus: "skipped_inactive",
        chunkCount: 0,
        tokenCount: 0,
        ocrUsed: false,
        updatedAt: nowIso,
      });
      console.log(
        `  [SKIP-STATUS] ${doc.id}: status '${doc.status}' (hanya 'Published' yang diindeks).`
      );
      continue;
    }

    // 4-7. Ekstrak, bersihkan, pertahankan struktur, dan chunking
    try {
      const sourcePath = doc.ocrTextPath
        ? path.join(kbRoot, doc.ocrTextPath)
        : path.join(kbRoot, doc.filePath);

      const parsed = await parseDocumentFile(
        sourcePath,
        doc.ocrTextPath ? "md" : doc.format,
        { enableOcr: options.enableOcr || doc.requiresOcr }
      );

      if (!parsed.text.trim()) {
        throw new Error("Hasil ekstraksi teks kosong.");
      }

      const segments = chunkDocumentText(
        parsed.text,
        RAG_CONFIG.chunkTargetTokens,
        RAG_CONFIG.chunkOverlapTokens
      );

      if (segments.length === 0) {
        throw new Error("Tidak ada chunk yang dihasilkan dari dokumen.");
      }

      let docTokens = 0;

      // 8. Membuat embedding menggunakan Gemini (atau kosong jika --dry-run)
      for (const seg of segments) {
        docTokens += seg.tokenCount;

        let vector: number[] = [];
        if (!options.dryRun) {
          vector = await generateEmbedding(seg.content, {
            taskType: "RETRIEVAL_DOCUMENT",
            title: `${doc.title} (${doc.documentNumber})`,
            dimensions: geminiConfig.embeddingDimensions,
            apiKey: geminiConfig.apiKey,
          });
        }

        allChunks.push({
          id: `${doc.id}#chunk-${seg.chunkIndex}`,
          content: seg.content,
          embedding: vector,
          metadata: {
            documentId: doc.id,
            title: doc.title,
            category: doc.category,
            accessMode: doc.accessMode,
            documentNumber: doc.documentNumber,
            version: doc.version,
            effectiveDate: doc.effectiveDate,
            status: doc.status,
            workUnit: doc.workUnit,
            pageNumber: seg.pageNumber,
            section: seg.section,
            chunkIndex: seg.chunkIndex,
            totalChunksInDoc: segments.length,
            tokenCount: seg.tokenCount,
            sourceFile: doc.filePath,
          },
        });
      }

      indexedCount += 1;
      processingRecords.push({
        documentId: doc.id,
        title: doc.title,
        category: doc.category,
        accessMode: doc.accessMode,
        documentNumber: doc.documentNumber,
        version: doc.version,
        effectiveDate: doc.effectiveDate,
        status: doc.status,
        workUnit: doc.workUnit,
        format: doc.format,
        sourceFile: doc.filePath,
        description: doc.description,
        processingStatus: options.dryRun ? "pending_embedding" : "indexed",
        chunkCount: segments.length,
        tokenCount: docTokens,
        ocrUsed: parsed.ocrUsed,
        updatedAt: nowIso,
        warnings: parsed.warnings.length > 0 ? parsed.warnings : undefined,
      });

      console.log(
        `  [OK] ${doc.id} (${doc.accessMode}) -> ${segments.length} chunks, ${docTokens} token`
      );
    } catch (error) {
      failedCount += 1;
      const errMsg = error instanceof Error ? error.message : String(error);
      processingRecords.push({
        documentId: doc.id,
        title: doc.title,
        category: doc.category,
        accessMode: doc.accessMode,
        documentNumber: doc.documentNumber,
        version: doc.version,
        effectiveDate: doc.effectiveDate,
        status: doc.status,
        workUnit: doc.workUnit,
        format: doc.format,
        sourceFile: doc.filePath,
        description: doc.description,
        processingStatus: "failed",
        chunkCount: 0,
        tokenCount: 0,
        ocrUsed: false,
        updatedAt: nowIso,
        errorMessage: errMsg,
      });
      console.error(`  [GAGAL] ${doc.id}: ${errMsg}`);
    }
  }

  const publicChunks = allChunks.filter(
    (c) => c.metadata.accessMode === "PUBLIC"
  ).length;
  const internalChunks = allChunks.filter(
    (c) => c.metadata.accessMode === "INTERNAL"
  ).length;

  const indexPayload: KnowledgeIndex = {
    schemaVersion: manifest.schemaVersion,
    generatedAt: nowIso,
    scope: options.scope,
    embeddingModel: geminiConfig.embeddingModel,
    embeddingDimensions: geminiConfig.embeddingDimensions,
    chunkTargetTokens: RAG_CONFIG.chunkTargetTokens,
    chunkOverlapTokens: RAG_CONFIG.chunkOverlapTokens,
    embeddingReady: !options.dryRun && failedCount === 0 && allChunks.length > 0,
    summary: {
      totalManifestDocuments: manifest.documents.length,
      publishedDocuments: publishedCount,
      indexedDocuments: indexedCount,
      skippedDocuments: skippedCount,
      failedDocuments: failedCount,
      totalChunks: allChunks.length,
      publicChunks,
      internalChunks,
    },
    processingRecords,
    chunks: allChunks,
  };

  // 9. Menghasilkan JSON index
  const outputPath = path.join(rootDir, "src", "generated", "kb-index.json");
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(indexPayload, null, 2), "utf8");

  const fileSizeKb = (fs.statSync(outputPath).size / 1024).toFixed(1);

  console.log("\n--------------------------------------------------------------");
  console.log(`Index tersimpan  : src/generated/kb-index.json (${fileSizeKb} KB)`);
  console.log(`Total dokumen    : ${indexPayload.summary.totalManifestDocuments}`);
  console.log(`Dokumen diindeks : ${indexPayload.summary.indexedDocuments}`);
  console.log(`Dokumen dilewati : ${indexPayload.summary.skippedDocuments}`);
  console.log(`Dokumen gagal    : ${indexPayload.summary.failedDocuments}`);
  console.log(
    `Total chunks     : ${indexPayload.summary.totalChunks} (Public: ${publicChunks}, Internal: ${internalChunks})`
  );
  console.log("--------------------------------------------------------------");

  if (failedCount > 0) {
    console.error("\n[PERINGATAN] Terdapat dokumen yang gagal diproses.");
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("[kb:build] Error fatal:", err);
  process.exit(1);
});
