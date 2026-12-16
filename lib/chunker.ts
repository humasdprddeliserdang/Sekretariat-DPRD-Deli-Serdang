import { RAG_CONFIG } from "@/lib/config";

export interface RawDocumentSegment {
  text: string;
  pageNumber: number | null;
  section: string | null;
}

export interface ChunkedSegment {
  content: string;
  pageNumber: number | null;
  section: string | null;
  chunkIndex: number;
  tokenCount: number;
}

/**
 * Estimasi jumlah token yang konsisten untuk teks Bahasa Indonesia & Inggris.
 * Rata-rata ~4 karakter per token (atau ~1.35 * jumlah kata), mengambil batas atas yang aman.
 */
export function estimateTokenCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const words = trimmed.split(/\s+/).length;
  const byChars = Math.ceil(trimmed.length / 4);
  const byWords = Math.ceil(words * 1.35);
  return Math.max(byChars, byWords);
}

/**
 * Membersihkan noise teks hasil ekstraksi sambil mempertahankan struktur heading, list, dan pasal.
 */
export function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Memecah teks dokumen (khususnya Markdown/TXT dengan penanda <!-- Page N --> dan heading)
 * menjadi segmen terstruktur yang mempertahankan nomor halaman dan bagian/pasal.
 */
export function extractStructuredSegments(rawText: string): RawDocumentSegment[] {
  const cleaned = cleanExtractedText(rawText);
  if (!cleaned) return [];

  const lines = cleaned.split("\n");
  const segments: RawDocumentSegment[] = [];

  let currentPage: number | null = 1;
  let currentSection: string | null = null;
  let buffer: string[] = [];

  const pageMarkerRegex = /^<!--\s*Page\s+(\d+)\s*-->$/i;
  const headingRegex = /^(#{1,4})\s+(.+)$/;
  const pasalRegex = /^(BAB\s+[IVXLCDM]+(?:\s*[:.-]\s*.*)?|Pasal\s+\d+(?:\s*[:.-]\s*.*)?|Bagian\s+[IVXLCDM0-9]+(?:\s*[:.-]\s*.*)?)$/i;

  const flush = () => {
    const text = buffer.join("\n").trim();
    if (text.length > 0) {
      segments.push({
        text,
        pageNumber: currentPage,
        section: currentSection,
      });
    }
    buffer = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();

    const pageMatch = trimmed.match(pageMarkerRegex);
    if (pageMatch) {
      flush();
      currentPage = Number(pageMatch[1]);
      continue;
    }

    const headingMatch = trimmed.match(headingRegex);
    if (headingMatch) {
      flush();
      currentSection = headingMatch[2].trim();
      buffer.push(line);
      continue;
    }

    const pasalMatch = trimmed.match(pasalRegex);
    if (pasalMatch && trimmed.length <= 120) {
      flush();
      currentSection = pasalMatch[1].trim();
      buffer.push(line);
      continue;
    }

    buffer.push(line);
  }

  flush();
  return segments;
}

/**
 * Membagi segmen terstruktur menjadi chunks ~700 token dengan overlap ~100 token.
 */
export function chunkStructuredSegments(
  segments: RawDocumentSegment[],
  targetTokens: number = RAG_CONFIG.chunkTargetTokens,
  overlapTokens: number = RAG_CONFIG.chunkOverlapTokens
): ChunkedSegment[] {
  if (segments.length === 0) return [];

  const safeTarget = Math.max(150, targetTokens);
  const safeOverlap = Math.min(Math.max(0, overlapTokens), Math.floor(safeTarget / 2));

  // Pecah segmen yang terlalu panjang menjadi unit paragraf/kalimat terlebih dahulu
  const atomicUnits: RawDocumentSegment[] = [];
  for (const seg of segments) {
    if (estimateTokenCount(seg.text) <= safeTarget) {
      atomicUnits.push(seg);
      continue;
    }

    const paragraphs = seg.text
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean);

    for (const para of paragraphs) {
      if (estimateTokenCount(para) <= safeTarget) {
        atomicUnits.push({
          text: para,
          pageNumber: seg.pageNumber,
          section: seg.section,
        });
      } else {
        // Pecah per kalimat jika satu paragraf sangat panjang
        const sentences = para.split(/(?<=[.!?])\s+/);
        let acc = "";
        for (const sent of sentences) {
          const candidate = acc ? `${acc} ${sent}` : sent;
          if (estimateTokenCount(candidate) > safeTarget && acc) {
            atomicUnits.push({
              text: acc,
              pageNumber: seg.pageNumber,
              section: seg.section,
            });
            acc = sent;
          } else {
            acc = candidate;
          }
        }
        if (acc.trim()) {
          atomicUnits.push({
            text: acc.trim(),
            pageNumber: seg.pageNumber,
            section: seg.section,
          });
        }
      }
    }
  }

  const chunks: ChunkedSegment[] = [];
  let currentUnits: RawDocumentSegment[] = [];
  let currentTokens = 0;

  const pushChunk = () => {
    if (currentUnits.length === 0) return;
    const content = currentUnits.map((u) => u.text).join("\n\n").trim();
    if (!content) return;

    const firstUnit = currentUnits[0];
    const lastUnit = currentUnits[currentUnits.length - 1];
    const section =
      lastUnit.section && firstUnit.section && lastUnit.section !== firstUnit.section
        ? `${firstUnit.section} — ${lastUnit.section}`
        : lastUnit.section ?? firstUnit.section ?? null;

    chunks.push({
      content,
      pageNumber: firstUnit.pageNumber,
      section,
      chunkIndex: chunks.length,
      tokenCount: estimateTokenCount(content),
    });
  };

  for (const unit of atomicUnits) {
    const unitTokens = estimateTokenCount(unit.text);

    if (currentUnits.length > 0 && currentTokens + unitTokens > safeTarget) {
      pushChunk();

      // Ambil overlap dari unit-unit terakhir hingga mendekati safeOverlap token
      const overlapUnits: RawDocumentSegment[] = [];
      let overlapAcc = 0;
      for (let i = currentUnits.length - 1; i >= 0; i--) {
        const candidate = currentUnits[i];
        const t = estimateTokenCount(candidate.text);
        if (overlapAcc + t > safeOverlap && overlapUnits.length > 0) {
          break;
        }
        overlapUnits.unshift(candidate);
        overlapAcc += t;
        if (overlapAcc >= safeOverlap) break;
      }

      currentUnits = [...overlapUnits];
      currentTokens = overlapAcc;
    }

    currentUnits.push(unit);
    currentTokens += unitTokens;
  }

  pushChunk();

  return chunks;
}

export function chunkDocumentText(
  rawText: string,
  targetTokens: number = RAG_CONFIG.chunkTargetTokens,
  overlapTokens: number = RAG_CONFIG.chunkOverlapTokens
): ChunkedSegment[] {
  const segments = extractStructuredSegments(rawText);
  return chunkStructuredSegments(segments, targetTokens, overlapTokens);
}
