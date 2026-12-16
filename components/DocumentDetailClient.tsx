"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  FileText,
  Layers,
  Shield,
  Tag,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import type {
  AuthSession,
  DocumentProcessingRecord,
  KnowledgeChunk,
} from "@/types";

interface DetailResponse {
  record: DocumentProcessingRecord;
  chunks: Array<Omit<KnowledgeChunk, "embedding">>;
}

export default function DocumentDetailClient({
  documentId,
}: {
  documentId: string;
}) {
  const [session, setSession] = useState<AuthSession>({
    authenticated: false,
    username: "public",
    role: "PUBLIC",
    displayName: "Pengguna Publik",
  });
  const [detail, setDetail] = useState<DetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDetail = async () => {
    setLoading(true);
    setError(null);
    try {
      const [sessRes, detailRes] = await Promise.all([
        fetch("/api/auth/session"),
        fetch(`/api/knowledge/${encodeURIComponent(documentId)}`),
      ]);
      setSession(await sessRes.json());
      if (!detailRes.ok) {
        const errJson = await detailRes.json();
        setError(errJson.error || "Dokumen tidak ditemukan.");
        setDetail(null);
        return;
      }
      setDetail(await detailRes.json());
    } catch {
      setError("Gagal memuat detail dokumen.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/auth/session").then((r) => r.json()),
      fetch(`/api/knowledge/${encodeURIComponent(documentId)}`).then(
        async (r) => ({ ok: r.ok, body: await r.json() })
      ),
    ])
      .then(([sessJson, detailRes]) => {
        if (!active) return;
        setSession(sessJson);
        if (!detailRes.ok) {
          setError(detailRes.body.error || "Dokumen tidak ditemukan.");
          setDetail(null);
        } else {
          setError(null);
          setDetail(detailRes.body);
        }
      })
      .catch(() => {
        if (!active) return;
        setError("Gagal memuat detail dokumen.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [documentId]);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar session={session} onSessionChange={() => loadDetail()} />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f2744] hover:text-[#b58900]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Dashboard Knowledge Base
          </Link>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Memuat detail dokumen...
          </div>
        ) : error || !detail ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
            {error || "Dokumen tidak ditemukan atau akses ditolak."}
          </div>
        ) : (
          <>
            {/* Metadata Card */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#0f2744] px-2.5 py-0.5 font-mono text-xs font-bold text-[#f6dc88]">
                      {detail.record.documentId}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {detail.record.accessMode}
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                      {detail.record.status}
                    </span>
                  </div>
                  <h1 className="mt-3 text-xl font-bold text-[#0f2744] sm:text-2xl">
                    {detail.record.title}
                  </h1>
                  {detail.record.description && (
                    <p className="mt-1.5 text-sm text-slate-600">
                      {detail.record.description}
                    </p>
                  )}
                </div>
              </div>

              <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <dt className="flex items-center gap-1 text-slate-500">
                    <FileText className="h-3.5 w-3.5 text-[#b58900]" />
                    Nomor Dokumen
                  </dt>
                  <dd className="mt-1 font-semibold text-[#0f2744]">
                    {detail.record.documentNumber}
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1 text-slate-500">
                    <Tag className="h-3.5 w-3.5 text-[#b58900]" />
                    Versi & Format
                  </dt>
                  <dd className="mt-1 font-semibold text-[#0f2744]">
                    v{detail.record.version} ({detail.record.format.toUpperCase()})
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1 text-slate-500">
                    <Calendar className="h-3.5 w-3.5 text-[#b58900]" />
                    Tanggal Berlaku
                  </dt>
                  <dd className="mt-1 font-semibold text-[#0f2744]">
                    {detail.record.effectiveDate}
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1 text-slate-500">
                    <Shield className="h-3.5 w-3.5 text-[#b58900]" />
                    Unit Kerja Pengampu
                  </dt>
                  <dd className="mt-1 font-semibold text-[#0f2744]">
                    {detail.record.workUnit}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Chunks List */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#0f2744]">
                  <Layers className="h-4 w-4 text-[#b58900]" />
                  Potongan Konteks / Chunks ({detail.chunks.length})
                </h2>
                <span className="text-xs text-slate-500">
                  Total {detail.record.tokenCount} estimasi token
                </span>
              </div>

              {detail.chunks.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
                  Dokumen ini tidak memiliki chunk aktif (status:{" "}
                  {detail.record.status}, pipeline:{" "}
                  {detail.record.processingStatus}).
                </div>
              ) : (
                detail.chunks.map((chunk) => (
                  <article
                    key={chunk.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-[#0f2744]">
                          {chunk.id}
                        </span>
                        <span className="text-slate-400">•</span>
                        <span className="font-medium text-slate-700">
                          {chunk.metadata.pageNumber !== null
                            ? `Halaman ${chunk.metadata.pageNumber}`
                            : "Halaman -"}
                        </span>
                        {chunk.metadata.section && (
                          <>
                            <span className="text-slate-400">•</span>
                            <span className="rounded border border-[#d4af37]/40 bg-amber-50 px-2 py-0.5 font-medium text-[#0f2744]">
                              {chunk.metadata.section}
                            </span>
                          </>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500">
                        ~{chunk.metadata.tokenCount} token
                      </span>
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-800">
                      {chunk.content}
                    </pre>
                  </article>
                ))
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
