import fs from "node:fs";
import path from "node:path";
import type {
  AccessMode,
  DocumentFormat,
  DocumentStatus,
  KnowledgeManifest,
  ManifestDocument,
} from "../types";

const VALID_ACCESS_MODES: AccessMode[] = ["PUBLIC", "INTERNAL"];
const VALID_STATUSES: DocumentStatus[] = [
  "Published",
  "Draft",
  "Archived",
  "Inactive",
];
const VALID_FORMATS: DocumentFormat[] = ["md", "txt", "pdf", "docx", "xlsx"];

/**
 * Memuat variabel lingkungan dari .env.local dan .env jika belum ada di process.env.
 */
export function loadLocalEnvFiles(rootDir: string = process.cwd()): void {
  const candidates = [".env.local", ".env"];
  for (const fileName of candidates) {
    const filePath = path.join(rootDir, fileName);
    if (!fs.existsSync(filePath)) continue;

    const content = fs.readFileSync(filePath, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIndex = line.indexOf("=");
      if (eqIndex <= 0) continue;

      const key = line.slice(0, eqIndex).trim();
      let value = line.slice(eqIndex + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }

      if (process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  }
}

export function getKnowledgeBaseRoot(rootDir: string = process.cwd()): string {
  return path.join(rootDir, "knowledge-base");
}

export function loadManifest(rootDir: string = process.cwd()): KnowledgeManifest {
  const manifestPath = path.join(getKnowledgeBaseRoot(rootDir), "manifest.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`manifest.json tidak ditemukan di ${manifestPath}`);
  }
  const raw = fs.readFileSync(manifestPath, "utf8");
  return JSON.parse(raw) as KnowledgeManifest;
}

export interface ManifestValidationIssue {
  documentId: string;
  level: "error" | "warning";
  message: string;
}

export function validateManifest(
  manifest: KnowledgeManifest,
  rootDir: string = process.cwd()
): ManifestValidationIssue[] {
  const issues: ManifestValidationIssue[] = [];
  const kbRoot = getKnowledgeBaseRoot(rootDir);

  if (!manifest.schemaVersion) {
    issues.push({
      documentId: "(manifest)",
      level: "error",
      message: "schemaVersion wajib diisi pada manifest.json.",
    });
  }

  if (!Array.isArray(manifest.documents)) {
    issues.push({
      documentId: "(manifest)",
      level: "error",
      message: "Field documents harus berupa array.",
    });
    return issues;
  }

  const seenIds = new Set<string>();

  for (const doc of manifest.documents) {
    const id = doc.id || "(tanpa-id)";

    if (!doc.id || !doc.id.trim()) {
      issues.push({ documentId: id, level: "error", message: "Document ID wajib diisi." });
    } else if (seenIds.has(doc.id)) {
      issues.push({
        documentId: id,
        level: "error",
        message: `Document ID duplikat: ${doc.id}`,
      });
    } else {
      seenIds.add(doc.id);
    }

    const requiredStringFields: Array<keyof ManifestDocument> = [
      "title",
      "category",
      "documentNumber",
      "version",
      "effectiveDate",
      "workUnit",
      "filePath",
    ];
    for (const field of requiredStringFields) {
      const val = doc[field];
      if (typeof val !== "string" || !val.trim()) {
        issues.push({
          documentId: id,
          level: "error",
          message: `Metadata wajib '${field}' kosong atau tidak valid.`,
        });
      }
    }

    if (!VALID_ACCESS_MODES.includes(doc.accessMode)) {
      issues.push({
        documentId: id,
        level: "error",
        message: `accessMode tidak valid: ${String(doc.accessMode)} (harus PUBLIC atau INTERNAL).`,
      });
    }

    if (!VALID_STATUSES.includes(doc.status)) {
      issues.push({
        documentId: id,
        level: "error",
        message: `status tidak valid: ${String(doc.status)} (harus Published, Draft, Archived, atau Inactive).`,
      });
    }

    if (!VALID_FORMATS.includes(doc.format)) {
      issues.push({
        documentId: id,
        level: "error",
        message: `format tidak valid: ${String(doc.format)}.`,
      });
    }

    if (doc.effectiveDate && !/^\d{4}-\d{2}-\d{2}$/.test(doc.effectiveDate)) {
      issues.push({
        documentId: id,
        level: "warning",
        message: `Format tanggal berlaku '${doc.effectiveDate}' disarankan YYYY-MM-DD.`,
      });
    }

    // Pastikan direktori sesuai mode akses agar tidak terjadi salah klasifikasi folder
    const normalizedPath = (doc.filePath || "").replace(/\\/g, "/");
    if (doc.accessMode === "PUBLIC" && !normalizedPath.startsWith("public/")) {
      issues.push({
        documentId: id,
        level: "error",
        message: `Dokumen PUBLIC harus berada di folder public/, ditemukan: ${normalizedPath}`,
      });
    }
    if (doc.accessMode === "INTERNAL" && !normalizedPath.startsWith("internal/")) {
      issues.push({
        documentId: id,
        level: "error",
        message: `Dokumen INTERNAL harus berada di folder internal/, ditemukan: ${normalizedPath}`,
      });
    }

    // Cek keberadaan file sumber (atau file OCR pendamping jika ada)
    const targetPath = path.join(kbRoot, doc.filePath);
    if (!fs.existsSync(targetPath)) {
      issues.push({
        documentId: id,
        level: "error",
        message: `File sumber tidak ditemukan: knowledge-base/${normalizedPath}`,
      });
    }
  }

  return issues;
}
