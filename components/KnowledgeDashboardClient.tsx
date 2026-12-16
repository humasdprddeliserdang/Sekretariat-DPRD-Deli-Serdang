"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Clock,
  Eye,
  FileCode2,
  Filter,
  Layers,
  Lock,
  Search,
  ShieldCheck,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import type {
  AuthSession,
  DocumentProcessingRecord,
  KnowledgeIndex,
  UserRole,
} from "@/types";

interface KnowledgeDashboardResponse {
  role: UserRole;
  indexMeta: Omit<KnowledgeIndex, "chunks" | "processingRecords">;
  documents: DocumentProcessingRecord[];
  roleFilteredSummary: {
    visibleDocuments: number;
    publishedVisible: number;
    totalVisibleChunks: number;
    publicVisible: number;
    internalVisible: number;
  };
}

export default function KnowledgeDashboardClient() {
  const [session, setSession] = useState<AuthSession>({
    authenticated: false,
    username: "public",
    role: "PUBLIC",
    displayName: "Pengguna Publik",
  });
  const [data, setData] = useState<KnowledgeDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [accessFilter, setAccessFilter] = useState<"ALL" | "PUBLIC" | "INTERNAL">("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sessRes, kbRes] = await Promise.all([
        fetch("/api/auth/session"),
        fetch("/api/knowledge"),
      ]);
      const sessJson = await sessRes.json();
      const kbJson = await kbRes.json();
      setSession(sessJson);
      setData(kbJson);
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

  const filteredDocs = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.documents.filter((doc) => {
      if (accessFilter !== "ALL" && doc.accessMode !== accessFilter) {
        return false;
      }
      if (statusFilter !== "ALL" && doc.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.documentId.toLowerCase().includes(q) ||
        doc.documentNumber.toLowerCase().includes(q) ||
        doc.category.toLowerCase().includes(q) ||
        doc.workUnit.toLowerCase().includes(q)
      );
    });
  }, [data, search, accessFilter, statusFilter]);

  const statusBadge = (status: DocumentProcessingRecord["status"]) => {
    switch (status) {
      case "Published":
        return "bg-emerald-50 text-emerald-700 ring-emerald-200";
      case "Draft":
        return "bg-amber-50 text-amber-800 ring-amber-200";
      case "Archived":
        return "bg-slate-100 text-slate-600 ring-slate-200";
      default:
        return "bg-red-50 text-red-700 ring-red-200";
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar
        session={session}
        onSessionChange={() => {
          loadAll();
        }}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0f2744]">
              Dashboard Knowledge Base SITARIDIG
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Inventaris dokumen risalah, regulasi, SOP Sekretariat DPRD Kab. Deli
              Serdang, metadata versi, status publikasi, dan jumlah chunks.
            </p>
          </div>
          <Link
            href="/status"
            className="inline-flex items-center gap-2 rounded-xl border border-[#d4af37]/60 bg-white px-4 py-2 text-xs font-semibold text-[#0f2744] shadow-2xs transition hover:bg-amber-50"
          >
            <FileCode2 className="h-4 w-4 text-[#b58900]" />
            Lihat Status Pemrosesan Pipeline
          </Link>
        </div>

        {!session.authenticated && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-[#d4af37]/50 bg-amber-50/70 p-4 text-xs text-[#0f2744]">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#b58900]" />
            <span>
              Anda sedang melihat tampilan <strong>Publik</strong>. Hanya dokumen
              publik berstatus <strong>Published</strong> yang ditampilkan. Masuk
              sebagai <strong>ASN</strong> atau <strong>ADMIN</strong> untuk
              melihat dokumen internal dan status draft/arsip.
            </span>
          </div>
        )}

        {/* Summary Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Dokumen Tersedia ({session.role})</span>
              <BookOpen className="h-4 w-4 text-[#b58900]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#0f2744]">
              {data?.roleFilteredSummary.visibleDocuments ?? 0}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Publik: {data?.roleFilteredSummary.publicVisible ?? 0} • Internal:{" "}
              {data?.roleFilteredSummary.internalVisible ?? 0}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Total Chunks Aktif</span>
              <Layers className="h-4 w-4 text-[#b58900]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#0f2744]">
              {data?.roleFilteredSummary.totalVisibleChunks ?? 0}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Target ~{data?.indexMeta.chunkTargetTokens ?? 700} token/chunk
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Status Embedding</span>
              <ShieldCheck className="h-4 w-4 text-[#b58900]" />
            </div>
            <p className="mt-2 text-lg font-bold text-[#0f2744]">
              {data?.indexMeta.embeddingReady ? "Siap (Aktif)" : "Menunggu Build"}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {data?.indexMeta.embeddingModel ?? "gemini-embedding-001"} (
              {data?.indexMeta.embeddingDimensions ?? 768}d)
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Pembaruan Index Terakhir</span>
              <Clock className="h-4 w-4 text-[#b58900]" />
            </div>
            <p className="mt-2 text-sm font-bold text-[#0f2744]">
              {data?.indexMeta.generatedAt
                ? new Date(data.indexMeta.generatedAt).toLocaleString("id-ID")
                : "Belum pernah dibuat"}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Scope: {data?.indexMeta.scope?.toUpperCase() ?? "FULL"}
            </p>
          </div>
        </section>

        {/* Filters */}
        <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari ID dokumen, nama, nomor surat/peraturan, kategori, atau unit kerja..."
              className="w-full rounded-xl border border-slate-300 py-2 pr-3 pl-9 text-sm text-slate-900 outline-none focus:border-[#0f2744] focus:ring-2 focus:ring-[#d4af37]/30"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Filter className="h-4 w-4 text-slate-400" />
            <select
              aria-label="Filter mode akses"
              value={accessFilter}
              onChange={(e) =>
                setAccessFilter(e.target.value as "ALL" | "PUBLIC" | "INTERNAL")
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-[#0f2744]"
            >
              <option value="ALL">Semua Akses</option>
              <option value="PUBLIC">PUBLIC</option>
              {session.authenticated && <option value="INTERNAL">INTERNAL</option>}
            </select>

            <select
              aria-label="Filter status dokumen"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-[#0f2744]"
            >
              <option value="ALL">Semua Status</option>
              <option value="Published">Published</option>
              {session.role === "ADMIN" && (
                <>
                  <option value="Draft">Draft</option>
                  <option value="Archived">Archived</option>
                  <option value="Inactive">Inactive</option>
                </>
              )}
            </select>
          </div>
        </section>

        {/* Table */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-[#0f2744] text-[11px] font-bold uppercase tracking-wider text-[#f6dc88]">
                <tr>
                  <th className="px-4 py-3.5">Dokumen</th>
                  <th className="px-4 py-3.5">Nomor & Versi</th>
                  <th className="px-4 py-3.5">Akses & Kategori</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Chunks / Token</th>
                  <th className="px-4 py-3.5">Pembaruan</th>
                  <th className="px-4 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Memuat inventaris Knowledge Base...
                    </td>
                  </tr>
                ) : filteredDocs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Tidak ada dokumen yang sesuai dengan filter.
                    </td>
                  </tr>
                ) : (
                  filteredDocs.map((doc) => (
                    <tr key={doc.documentId} className="hover:bg-slate-50">
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-[#0f2744]">
                          {doc.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          <span className="font-mono font-semibold text-[#9a7200]">
                            {doc.documentId}
                          </span>{" "}
                          • {doc.workUnit}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-800">
                          {doc.documentNumber}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          v{doc.version} • Berlaku {doc.effectiveDate}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${
                            doc.accessMode === "INTERNAL"
                              ? "bg-[#0f2744] text-[#f6dc88] ring-[#d4af37]/50"
                              : "bg-sky-50 text-sky-800 ring-sky-200"
                          }`}
                        >
                          {doc.accessMode}
                        </span>
                        <div className="mt-1 capitalize text-slate-600">
                          {doc.category} ({doc.format.toUpperCase()})
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ring-1 ${statusBadge(
                            doc.status
                          )}`}
                        >
                          {doc.status}
                        </span>
                        <div className="mt-1 text-[10px] text-slate-500">
                          Pipeline: {doc.processingStatus}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-800">
                        {doc.chunkCount} chunks
                        <div className="text-[11px] font-normal text-slate-500">
                          {doc.tokenCount} token
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {new Date(doc.updatedAt).toLocaleDateString("id-ID", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Link
                          href={`/documents/${encodeURIComponent(doc.documentId)}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#d4af37]/60 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-[#0f2744] transition hover:bg-amber-100"
                        >
                          <Eye className="h-3.5 w-3.5 text-[#b58900]" />
                          Detail
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
