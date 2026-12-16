import fs from "node:fs";
import path from "node:path";
import { chunkDocumentText } from "../lib/chunker";
import { RAG_CONFIG } from "../lib/config";
import { parseDocumentFile } from "../lib/document-parser";
import type { KnowledgeIndex } from "../types";
import {
  getKnowledgeBaseRoot,
  loadLocalEnvFiles,
  loadManifest,
  validateManifest,
} from "./kb-utils";

async function main() {
  const rootDir = process.cwd();
  loadLocalEnvFiles(rootDir);

  console.log("[kb:validate] Memvalidasi knowledge-base/manifest.json...");
  const manifest = loadManifest(rootDir);
  const kbRoot = getKnowledgeBaseRoot(rootDir);
  const issues = validateManifest(manifest, rootDir);

  const errors = issues.filter((i) => i.level === "error");
  const warnings = issues.filter((i) => i.level === "warning");

  for (const w of warnings) {
    console.warn(`  [WARN] ${w.documentId}: ${w.message}`);
  }
  for (const e of errors) {
    console.error(`  [ERROR] ${e.documentId}: ${e.message}`);
  }

  if (errors.length > 0) {
    console.error(
      `[kb:validate] Gagal: ditemukan ${errors.length} kesalahan manifest.`
    );
    process.exit(1);
  }

  // Validasi ekstraksi & chunking untuk setiap dokumen Published
  let publishedVerified = 0;
  for (const doc of manifest.documents) {
    if (doc.status !== "Published") continue;
    const absPath = path.join(kbRoot, doc.filePath);
    const parsed = await parseDocumentFile(absPath, doc.format);
    const chunks = chunkDocumentText(
      parsed.text,
      RAG_CONFIG.chunkTargetTokens,
      RAG_CONFIG.chunkOverlapTokens
    );
    if (chunks.length === 0) {
      console.error(
        `  [ERROR] ${doc.id}: tidak menghasilkan chunk dari ${doc.filePath}`
      );
      process.exit(1);
    }
    publishedVerified += 1;
    console.log(
      `  [OK] ${doc.id} (${doc.accessMode}, v${doc.version}) -> ${chunks.length} chunk siap index`
    );
  }

  // Jika src/generated/kb-index.json sudah ada, validasi integritasnya
  const indexPath = path.join(rootDir, "src", "generated", "kb-index.json");
  if (fs.existsSync(indexPath)) {
    const raw = fs.readFileSync(indexPath, "utf8");
    const index = JSON.parse(raw) as KnowledgeIndex;

    if (!Array.isArray(index.chunks) || !Array.isArray(index.processingRecords)) {
      console.error("  [ERROR] Struktur src/generated/kb-index.json tidak valid.");
      process.exit(1);
    }

    for (const chunk of index.chunks) {
      if (chunk.metadata.status !== "Published") {
        console.error(
          `  [ERROR] Chunk ${chunk.id} berasal dari dokumen non-Published (${chunk.metadata.status}).`
        );
        process.exit(1);
      }
      if (
        index.scope === "public" &&
        chunk.metadata.accessMode === "INTERNAL"
      ) {
        console.error(
          `  [ERROR] Chunk internal ${chunk.id} ditemukan dalam index berscope public.`
        );
        process.exit(1);
      }
      if (
        index.embeddingReady &&
        chunk.embedding.length !== index.embeddingDimensions
      ) {
        console.error(
          `  [ERROR] Dimensi embedding chunk ${chunk.id} (${chunk.embedding.length}) != ${index.embeddingDimensions}.`
        );
        process.exit(1);
      }
    }

    console.log(
      `[kb:validate] Index terverifikasi (${index.chunks.length} chunks, embeddingReady=${index.embeddingReady}, scope=${index.scope}).`
    );
  } else {
    console.log(
      "[kb:validate] Catatan: src/generated/kb-index.json belum dibuat. Jalankan `npm run kb:build`."
    );
  }

  console.log(
    `[kb:validate] Validasi sukses (${manifest.documents.length} total dokumen, ${publishedVerified} Published terverifikasi).`
  );
}

main().catch((err) => {
  console.error("[kb:validate] Error fatal:", err);
  process.exit(1);
});
