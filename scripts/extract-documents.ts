import fs from "node:fs";
import path from "node:path";
import { parseDocumentFile } from "../lib/document-parser";
import { getKnowledgeBaseRoot, loadManifest } from "./kb-utils";

interface CliArgs {
  enableOcr: boolean;
  ocrLanguage: string;
  writeMarkdown: boolean;
  onlyDocId?: string;
}

function parseCliArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    enableOcr: argv.includes("--ocr"),
    ocrLanguage: "ind+eng",
    writeMarkdown: argv.includes("--write-md"),
  };

  for (const arg of argv) {
    if (arg.startsWith("--lang=")) {
      args.ocrLanguage = arg.slice("--lang=".length) || "ind+eng";
    }
    if (arg.startsWith("--id=")) {
      args.onlyDocId = arg.slice("--id=".length);
    }
  }

  return args;
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  const rootDir = process.cwd();
  const kbRoot = getKnowledgeBaseRoot(rootDir);
  const manifest = loadManifest(rootDir);

  const targets = args.onlyDocId
    ? manifest.documents.filter((d) => d.id === args.onlyDocId)
    : manifest.documents;

  if (targets.length === 0) {
    console.error("Tidak ada dokumen target yang cocok di manifest.json.");
    process.exit(1);
  }

  console.log(
    `[kb:extract] Memproses ${targets.length} dokumen (OCR offline: ${
      args.enableOcr ? "AKTIF" : "NONAKTIF"
    })...`
  );

  let successCount = 0;
  let failCount = 0;

  for (const doc of targets) {
    const absPath = path.join(kbRoot, doc.filePath);
    try {
      const parsed = await parseDocumentFile(absPath, doc.format, {
        enableOcr: args.enableOcr || doc.requiresOcr,
        ocrLanguage: args.ocrLanguage,
      });

      const charCount = parsed.text.length;
      console.log(
        `  [OK] ${doc.id} (${doc.format.toUpperCase()}) -> ${parsed.pageCount} halaman, ${charCount} karakter${
          parsed.ocrUsed ? " [OCR]" : ""
        }`
      );

      for (const warn of parsed.warnings) {
        console.warn(`       Peringatan: ${warn}`);
      }

      if (args.writeMarkdown && doc.format !== "md") {
        const outPath = absPath.replace(/\.[^.]+$/, ".extracted.md");
        fs.writeFileSync(outPath, parsed.text, "utf8");
        console.log(`       Disimpan ke ${path.relative(rootDir, outPath)}`);
      }

      successCount += 1;
    } catch (error) {
      failCount += 1;
      const msg = error instanceof Error ? error.message : String(error);
      console.error(`  [GAGAL] ${doc.id} (${doc.filePath}): ${msg}`);
    }
  }

  console.log(
    `[kb:extract] Selesai. Berhasil: ${successCount}, Gagal: ${failCount}.`
  );
  if (failCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("[kb:extract] Error fatal:", err);
  process.exit(1);
});
