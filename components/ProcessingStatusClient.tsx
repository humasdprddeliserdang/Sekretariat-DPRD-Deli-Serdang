"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  FileWarning,
  RefreshCw,
  Terminal,
  XCircle,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import type {
  AuthSession,
  DocumentProcessingRecord,
  KnowledgeIndex,
  UserRole,
} from "@/types";

interface StatusPayload {
  role: UserRole;
  indexMeta: Omit<KnowledgeIndex, "chunks" | "processingRecords">;
  documents: DocumentProcessingRecord[];
}

export default function ProcessingStatusClient() {
  const [session, setSession] = useState<AuthSession>({
    authenticated: false,
    username: "public",
    role: "PUBLIC",
    displayName: "Pengguna Publik",
  });
  const [data, setData] = useState<StatusPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStatus = async () => {
    setLoading(true);
    try {
      const [sessRes, kbRes] = await Promise.all([
        fetch("/api/auth/session"),
        fetch("/api/knowledge"),
      ]);
      setSession(await sessRes.json());
      setData(await kbRes.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/auth/session").then((r) => r.json()),
      fetch("/api/knowledge").then((r) => r.json()),
    ])
      .then(([sessJson, kbJson]) => {
        if (!active) return;
        setSession(sessJson);
        setData(kbJson);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const statusPill = (status: DocumentProcessingRecord["processingStatus"]) => {
    switch (status) {
      case "indexed":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
            <CheckCircle2 className="h-3 w-3" /> Terindeks
          </span>
        );
      case "pending_embedding":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
            <AlertTriangle className="h-3 w-3" /> Dry-Run (Tanpa Embedding)
          </span>
        );
      case "skipped_inactive":
      case "excluded_by_scope":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
            <FileWarning className="h-3 w-3" /> Dilewati ({status})
          </span>
        );
      case "failed":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700 ring-1 ring-red-200">
            <XCircle className="h-3 w-3" /> Gagal
          </span>
        );
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar session={session} onSessionChange={() => fetchStatus()} />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0f2744]">
              Status Pemrosesan Knowledge Base SITARIDIG
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Ringkasan hasil ekstraksi dokumen lokal, chunking, embedding Gemini,
              dan validasi index <code className="font-mono">src/generated/kb-index.json</code>.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchStatus}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#d4af37]/60 bg-white px-3.5 py-2 text-xs font-semibold text-[#0f2744] hover:bg-amber-50"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#b58900]" />
            Muat Ulang Status
          </button>
        </div>

        {/* Pipeline Parameters */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0f2744]">
              <Cpu className="h-4 w-4 text-[#b58900]" /> Konfigurasi Embedding
            </div>
            <dl className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Model</dt>
                <dd className="font-mono font-semibold text-[#0f2744]">
                  {data?.indexMeta.embeddingModel ?? "gemini-embedding-001"}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Dimensi Output</dt>
                <dd className="font-semibold text-[#0f2744]">
                  {data?.indexMeta.embeddingDimensions ?? 768}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Embedding Aktif</dt>
                <dd className="font-semibold text-[#0f2744]">
                  {data?.indexMeta.embeddingReady ? "Ya" : "Belum (Perlu kb:build)"}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="text-xs font-bold uppercase tracking-wider text-[#0f2744]">
              Parameter Chunking
            </div>
            <dl className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Target Ukuran Chunk</dt>
                <dd className="font-semibold text-[#0f2744]">
                  ~{data?.indexMeta.chunkTargetTokens ?? 700} token
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Overlap</dt>
                <dd className="font-semibold text-[#0f2744]">
                  ~{data?.indexMeta.chunkOverlapTokens ?? 100} token
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Build Terakhir</dt>
                <dd className="font-semibold text-[#0f2744]">
                  {data?.indexMeta.generatedAt
                    ? new Date(data.indexMeta.generatedAt).toLocaleString("id-ID")
                    : "-"}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0f2744]">
              <Terminal className="h-4 w-4 text-[#b58900]" /> Perintah Pembaruan Lokal
            </div>
            <div className="mt-3 space-y-1.5 font-mono text-[11px] text-slate-700">
              <div className="rounded-lg bg-slate-100 px-2.5 py-1.5">
                npm run kb:validate
              </div>
              <div className="rounded-lg bg-slate-100 px-2.5 py-1.5">
                npm run kb:build
              </div>
              <div className="rounded-lg bg-slate-100 px-2.5 py-1.5">
                npm run kb:extract -- --ocr
              </div>
            </div>
          </div>
        </section>

        {/* Per-Document Processing Log */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 bg-[#0f2744] px-5 py-3.5">
            <h2 className="text-sm font-bold text-[#f6dc88]">
              Riwayat Pemrosesan Per Dokumen ({data?.documents.length ?? 0})
            </h2>
          </div>

          <div className="divide-y divide-slate-100">
            {loading ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Memuat status pemrosesan...
              </div>
            ) : !data || data.documents.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Belum ada catatan pemrosesan yang tersedia untuk peran Anda.
              </div>
            ) : (
              data.documents.map((rec) => (
                <div
                  key={rec.documentId}
                  className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/documents/${encodeURIComponent(rec.documentId)}`}
                        className="text-sm font-semibold text-[#0f2744] hover:text-[#b58900]"
                      >
                        {rec.title}
                      </Link>
                      {statusPill(rec.processingStatus)}
                    </div>
                    <p className="text-xs text-slate-500">
                      <span className="font-mono font-medium text-[#9a7200]">
                        {rec.documentId}
                      </span>{" "}
                      • {rec.documentNumber} • v{rec.version} • File:{" "}
                      <code className="font-mono">{rec.sourceFile}</code>
                    </p>
                    {rec.errorMessage && (
                      <p className="text-xs font-medium text-red-700">
                        Error: {rec.errorMessage}
                      </p>
                    )}
                    {rec.warnings &&
                      rec.warnings.map((w, idx) => (
                        <p key={idx} className="text-xs text-amber-800">
                          Peringatan: {w}
                        </p>
                      ))}
                  </div>

                  <div className="flex shrink-0 items-center gap-4 text-xs text-slate-600">
                    <div className="text-right">
                      <div className="font-semibold text-[#0f2744]">
                        {rec.chunkCount} chunks
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {rec.tokenCount} token {rec.ocrUsed ? "• OCR" : ""}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
