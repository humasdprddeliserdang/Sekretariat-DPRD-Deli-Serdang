import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import { cleanExtractedText } from "@/lib/chunker";
import type { DocumentFormat } from "@/types";

export interface ParsedDocumentOutput {
  text: string;
  pageCount: number;
  ocrUsed: boolean;
  warnings: string[];
}

export interface ParseOptions {
  enableOcr?: boolean;
  ocrLanguage?: string;
}

/**
 * Menjalankan OCR offline pada halaman PDF hasil scan menggunakan pdf-parse screenshot + tesseract.js.
 * Catatan: Hanya dijalankan secara lokal saat proses build/extract dokumen offline (tidak di Vercel runtime).
 */
async function runOfflinePdfOcr(
  buffer: Buffer,
  ocrLanguage: string = "ind+eng"
): Promise<{ text: string; pageCount: number; warnings: string[] }> {
  const warnings: string[] = [];
  const parser = new PDFParse({ data: buffer });

  try {
    const screenshots = await parser.getScreenshot({
      scale: 2,
      imageBuffer: true,
    });

    if (!screenshots.pages || screenshots.pages.length === 0) {
      return {
        text: "",
        pageCount: 0,
        warnings: ["PDF tidak memiliki halaman yang dapat dirender untuk OCR."],
      };
    }

    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker(ocrLanguage);

    try {
      const pageBlocks: string[] = [];
      for (const page of screenshots.pages) {
        if (!page.data || page.data.length === 0) continue;
        const result = await worker.recognize(Buffer.from(page.data));
        const pageText = cleanExtractedText(result.data.text || "");
        pageBlocks.push(`<!-- Page ${page.pageNumber} -->\n${pageText}`);
      }
      return {
        text: pageBlocks.join("\n\n").trim(),
        pageCount: screenshots.total || screenshots.pages.length,
        warnings,
      };
    } finally {
      await worker.terminate();
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Kesalahan tidak diketahui saat OCR.";
    warnings.push(
      `OCR offline gagal dijalankan (${message}). Pastikan bahasa Tesseract tersedia secara lokal atau sediakan file .md/.txt hasil OCR.`
    );
    return { text: "", pageCount: 0, warnings };
  } finally {
    await parser.destroy();
  }
}

async function parsePdfBuffer(
  buffer: Buffer,
  options: ParseOptions = {}
): Promise<ParsedDocumentOutput> {
  const warnings: string[] = [];
  const parser = new PDFParse({ data: buffer });

  try {
    const textResult = await parser.getText();
    const pageTexts = (textResult.pages || []).map(
      (p) => `<!-- Page ${p.num} -->\n${cleanExtractedText(p.text || "")}`
    );
    const combined = cleanExtractedText(pageTexts.join("\n\n"));

    // Jika teks sangat minim (< 40 karakter per halaman), kemungkinan PDF hasil scan
    const totalPages = Math.max(1, textResult.total || textResult.pages?.length || 1);
    const strippedLen = combined.replace(/<!--\s*Page\s+\d+\s*-->/g, "").trim().length;

    if (strippedLen < 40 && options.enableOcr) {
      warnings.push(
        "Teks PDF sangat minim (terindikasi PDF hasil scan); menjalankan proses OCR offline."
      );
      const ocrResult = await runOfflinePdfOcr(buffer, options.ocrLanguage);
      return {
        text: ocrResult.text,
        pageCount: ocrResult.pageCount || totalPages,
        ocrUsed: true,
        warnings: [...warnings, ...ocrResult.warnings],
      };
    }

    if (strippedLen < 40) {
      warnings.push(
        "Teks PDF sangat minim (kemungkinan PDF hasil scan). Jalankan `npm run kb:extract -- --ocr` secara offline atau lampirkan versi Markdown."
      );
    }

    return {
      text: combined,
      pageCount: totalPages,
      ocrUsed: false,
      warnings,
    };
  } finally {
    await parser.destroy();
  }
}

async function parseDocxBuffer(buffer: Buffer): Promise<ParsedDocumentOutput> {
  const result = await mammoth.extractRawText({ buffer });
  const warnings = (result.messages || []).map((m) => m.message);
  const text = cleanExtractedText(result.value || "");
  return {
    text: `<!-- Page 1 -->\n${text}`,
    pageCount: 1,
    ocrUsed: false,
    warnings,
  };
}

async function parseXlsxBuffer(buffer: Buffer): Promise<ParsedDocumentOutput> {
  const workbook = new ExcelJS.Workbook();
  const arrayBuffer = buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength
  ) as ArrayBuffer;
  await workbook.xlsx.load(arrayBuffer);

  const sections: string[] = [];
  let pageIndex = 1;

  workbook.eachSheet((worksheet) => {
    const rows: string[] = [];
    rows.push(`<!-- Page ${pageIndex} -->`);
    rows.push(`## Lembar Kerja: ${worksheet.name}`);

    worksheet.eachRow((row, rowNumber) => {
      const values = Array.isArray(row.values) ? row.values.slice(1) : [];
      const cells = values
        .map((cell) => {
          if (cell === null || cell === undefined) return "";
          if (typeof cell === "object" && "text" in cell) {
            return String((cell as { text: unknown }).text ?? "").trim();
          }
          if (typeof cell === "object" && "result" in cell) {
            return String((cell as { result: unknown }).result ?? "").trim();
          }
          return String(cell).trim();
        })
        .filter((v) => v.length > 0);

      if (cells.length > 0) {
        rows.push(
          rowNumber === 1
            ? `### Header Tabel\n| ${cells.join(" | ")} |`
            : `- Baris ${rowNumber}: ${cells.join(" | ")}`
        );
      }
    });

    sections.push(rows.join("\n"));
    pageIndex += 1;
  });

  return {
    text: cleanExtractedText(sections.join("\n\n")),
    pageCount: Math.max(1, pageIndex - 1),
    ocrUsed: false,
    warnings: [],
  };
}

export async function parseDocumentBuffer(
  buffer: Buffer,
  format: DocumentFormat,
  options: ParseOptions = {}
): Promise<ParsedDocumentOutput> {
  switch (format) {
    case "md":
    case "txt": {
      const raw = buffer.toString("utf8");
      const cleaned = cleanExtractedText(raw);
      const pageMatches = cleaned.match(/<!--\s*Page\s+\d+\s*-->/gi);
      return {
        text: cleaned,
        pageCount: pageMatches ? pageMatches.length : 1,
        ocrUsed: false,
        warnings: [],
      };
    }
    case "pdf":
      return parsePdfBuffer(buffer, options);
    case "docx":
      return parseDocxBuffer(buffer);
    case "xlsx":
      return parseXlsxBuffer(buffer);
    default:
      throw new Error(`Format dokumen tidak didukung: ${String(format)}`);
  }
}

export function inferFormatFromPath(filePath: string): DocumentFormat {
  const ext = path.extname(filePath).toLowerCase().replace(".", "");
  if (ext === "md" || ext === "markdown") return "md";
  if (ext === "txt") return "txt";
  if (ext === "pdf") return "pdf";
  if (ext === "docx") return "docx";
  if (ext === "xlsx") return "xlsx";
  throw new Error(`Ekstensi file tidak didukung: ${ext || "(kosong)"}`);
}

export async function parseDocumentFile(
  absolutePath: string,
  format?: DocumentFormat,
  options: ParseOptions = {}
): Promise<ParsedDocumentOutput> {
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`File dokumen tidak ditemukan: ${absolutePath}`);
  }
  const resolvedFormat = format ?? inferFormatFromPath(absolutePath);
  const buffer = fs.readFileSync(absolutePath);
  return parseDocumentBuffer(buffer, resolvedFormat, options);
}
