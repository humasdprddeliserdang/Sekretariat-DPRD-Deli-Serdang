"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bot,
  Building2,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Lock,
  PlusCircle,
  Send,
  ShieldAlert,
  Sparkles,
  User,
} from "lucide-react";
import AuthModal from "@/components/AuthModal";
import MarkdownRenderer from "@/components/MarkdownRenderer";
import Navbar from "@/components/Navbar";
import type {
  AccessMode,
  AuthSession,
  ChatResponsePayload,
  ChatSourceReference,
} from "@/types";

interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode: AccessMode;
  sources?: ChatSourceReference[];
  found?: boolean;
  modelUsed?: string;
  disclaimer?: string;
  error?: boolean;
  timestamp: string;
}

const PUBLIC_SUGGESTIONS = [
  "Apa saja persyaratan permohonan informasi publik dan risalah rapat di Sekretariat DPRD Deli Serdang?",
  "Berapa biaya dan jangka waktu pelayanan informasi publik melalui PPID DPRD?",
  "Bagaimana prosedur masyarakat menyampaikan aspirasi atau audiensi ke DPRD Kabupaten Deli Serdang?",
  "Di mana lokasi kantor, jam layanan, dan kontak pengaduan resmi Sekretariat DPRD Deli Serdang?",
];

const INTERNAL_SUGGESTIONS = [
  "Bagaimana SOP penyusunan, verifikasi, dan pengarsipan risalah rapat paripurna DPRD?",
  "Berapa batas waktu pengajuan cuti tahunan dan pengisian e-Kinerja ASN Sekretariat DPRD?",
  "Apa format baku tata naskah dinas elektronik dan struktur laporan kedinasan?",
  "Berikan template resmi Nota Dinas dan Telaahan Staf Sekretariat DPRD.",
];

let clientMessageSeq = 0;
function nextMessageId(prefix: string): string {
  clientMessageSeq += 1;
  return `${prefix}-${clientMessageSeq}`;
}

function currentClockTime(): string {
  return new Date().toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ChatInterface() {
  const [session, setSession] = useState<
    AuthSession & { internalModeAvailable?: boolean }
  >({
    authenticated: false,
    username: "public",
    role: "PUBLIC",
    displayName: "Pengguna Publik",
    internalModeAvailable: true,
  });

  const [mode, setMode] = useState<AccessMode>("PUBLIC");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [healthInfo, setHealthInfo] = useState<{
    geminiConfigured: boolean;
    embeddingReady: boolean;
    internalModeEnabled: boolean;
  } | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/auth/session").then((r) => r.json()),
      fetch("/api/health").then((r) => r.json()),
    ])
      .then(([sess, health]) => {
        setSession(sess);
        setHealthInfo({
          geminiConfigured: Boolean(health.geminiConfigured),
          embeddingReady: Boolean(health.knowledgeIndex?.embeddingReady),
          internalModeEnabled: Boolean(health.internalModeEnabled),
        });
      })
      .catch(() => {
        // Abaikan jika gagal memuat metadata awal
      });
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleModeSelect = (targetMode: AccessMode) => {
    setErrorBanner(null);
    if (targetMode === "INTERNAL") {
      if (healthInfo && !healthInfo.internalModeEnabled) {
        setErrorBanner(
          "Mode INTERNAL ASN dinonaktifkan pada deployment scope publik."
        );
        return;
      }
      if (!session.authenticated) {
        setAuthModalOpen(true);
        return;
      }
    }
    setMode(targetMode);
  };

  const handleNewConversation = () => {
    setMessages([]);
    setErrorBanner(null);
    setQuestion("");
  };

  const submitQuestion = async (textToSend?: string) => {
    const cleanText = (textToSend ?? question).trim();
    if (!cleanText || loading) return;

    setErrorBanner(null);
    const userMsg: UiMessage = {
      id: nextMessageId("user"),
      role: "user",
      content: cleanText,
      mode,
      timestamp: currentClockTime(),
    };

    const historyPayload = messages
      .filter((m) => !m.error)
      .slice(-6)
      .map((m) => ({
        role: m.role,
        content: m.content,
      }));

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setQuestion("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: cleanText,
          mode,
          history: historyPayload,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        const errMessage =
          data.error || "Gagal memproses pertanyaan di server.";
        setErrorBanner(errMessage);
        setMessages((prev) => [
          ...prev,
          {
            id: nextMessageId("err"),
            role: "assistant",
            content: errMessage,
            mode,
            error: true,
            timestamp: currentClockTime(),
          },
        ]);
        return;
      }

      const payload = data as ChatResponsePayload;
      setMessages((prev) => [
        ...prev,
        {
          id: nextMessageId("assistant"),
          role: "assistant",
          content: payload.answer,
          mode: payload.mode,
          sources: payload.sources,
          found: payload.found,
          modelUsed: payload.modelUsed,
          disclaimer: payload.disclaimer,
          timestamp: currentClockTime(),
        },
      ]);
    } catch {
      const msg =
        "Tidak dapat terhubung ke server SITARIDIG CHATBOT. Periksa koneksi jaringan Anda.";
      setErrorBanner(msg);
      setMessages((prev) => [
        ...prev,
        {
          id: nextMessageId("err"),
          role: "assistant",
          content: msg,
          mode,
          error: true,
          timestamp: currentClockTime(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const suggestions =
    mode === "INTERNAL" ? INTERNAL_SUGGESTIONS : PUBLIC_SUGGESTIONS;

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar
        session={session}
        onSessionChange={(next) => {
          setSession(next);
          if (!next.authenticated && mode === "INTERNAL") {
            setMode("PUBLIC");
          }
        }}
      />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 py-5 sm:px-6 lg:px-8">
        {/* Top Mode & Controls Bar */}
        <section className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Mode Layanan:
            </span>
            <button
              type="button"
              onClick={() => handleModeSelect("PUBLIC")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                mode === "PUBLIC"
                  ? "bg-[#0f2744] text-[#f6dc88] shadow-sm ring-1 ring-[#d4af37]/50"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-[#0f2744]/40 hover:bg-slate-100"
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              PUBLIC (Pelayanan Publik)
            </button>

            <button
              type="button"
              onClick={() => handleModeSelect("INTERNAL")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                mode === "INTERNAL"
                  ? "bg-[#0f2744] text-[#f6dc88] shadow-sm ring-1 ring-[#d4af37]/50"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-[#0f2744]/40 hover:bg-slate-100"
              }`}
            >
              {session.authenticated ? (
                <Building2 className="h-3.5 w-3.5" />
              ) : (
                <Lock className="h-3.5 w-3.5 text-[#b58900]" />
              )}
              INTERNAL ASN
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleNewConversation}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#d4af37]/60 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-[#0f2744] transition hover:bg-amber-100"
            >
              <PlusCircle className="h-3.5 w-3.5 text-[#b58900]" />
              Percakapan Baru
            </button>
          </div>
        </section>

        {/* System Readiness Notice */}
        {healthInfo && (!healthInfo.geminiConfigured || !healthInfo.embeddingReady) && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#b58900]" />
            <div className="space-y-0.5">
              <p className="font-semibold text-[#0f2744]">
                Konfigurasi Gemini / Embedding Belum Lengkap
              </p>
              <p className="text-slate-700">
                {!healthInfo.geminiConfigured &&
                  "GEMINI_API_KEY belum diset pada environment server. "}
                {!healthInfo.embeddingReady &&
                  "Knowledge index belum berisi vektor embedding aktif (jalankan `npm run kb:build` secara lokal dengan GEMINI_API_KEY). "}
                Lihat halaman{" "}
                <Link
                  href="/status"
                  className="font-semibold text-[#0f2744] underline hover:text-[#b58900]"
                >
                  Status Pemrosesan
                </Link>{" "}
                untuk detail diagnostik.
              </p>
            </div>
          </div>
        )}

        {/* Error Banner */}
        {errorBanner && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorBanner}</span>
          </div>
        )}

        {/* Conversation Area */}
        <section className="flex flex-1 flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
            {messages.length === 0 ? (
              <div className="mx-auto flex max-w-2xl flex-col items-center justify-center py-8 text-center">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#d4af37]/60 bg-gradient-to-br from-[#0f2744] to-[#173a63] text-[#f3d479] shadow-md">
                  <Sparkles className="h-7 w-7" />
                </div>
                <h1 className="text-xl font-bold text-[#0f2744] sm:text-2xl">
                  SITARIDIG CHATBOT
                </h1>
                <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-[#b58900]">
                  Sistem Tata Risalah Digital • Sekretariat DPRD Kabupaten Deli Serdang
                </p>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  {mode === "INTERNAL"
                    ? "Mode INTERNAL ASN aktif. Tanyakan SOP tata risalah persidangan, pedoman disiplin & cuti ASN, tata naskah dinas elektronik, atau template administrasi resmi."
                    : "Mode PUBLIC aktif. Tanyakan informasi pelayanan publik Sekretariat DPRD Kabupaten Deli Serdang, persyaratan permohonan informasi/aspirasi, alur layanan, FAQ, biaya, dan kontak instansi."}
                </p>

                <div className="mt-6 grid w-full grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
                  {suggestions.map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => submitQuestion(item)}
                      className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs font-medium leading-relaxed text-slate-700 transition hover:border-[#d4af37] hover:bg-amber-50/60 hover:text-[#0f2744]"
                    >
                      “{item}”
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${
                    msg.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  {msg.role === "assistant" && (
                    <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#d4af37]/50 bg-[#0f2744] text-[#f3d479] shadow-xs">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 sm:max-w-[78%] ${
                      msg.role === "user"
                        ? "bg-[#0f2744] text-white shadow-xs"
                        : msg.error
                          ? "border border-red-200 bg-red-50 text-red-900"
                          : "border border-slate-200 bg-slate-50/70 text-slate-900"
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-3 text-[11px] opacity-80">
                      <span
                        className={`font-semibold ${
                          msg.role === "user" ? "text-[#f3d479]" : "text-[#0f2744]"
                        }`}
                      >
                        {msg.role === "user"
                          ? "Anda"
                          : `SITARIDIG Assistant (${msg.mode})`}
                      </span>
                      <span>{msg.timestamp}</span>
                    </div>

                    {msg.role === "user" ? (
                      <p className="whitespace-pre-wrap text-sm leading-relaxed">
                        {msg.content}
                      </p>
                    ) : (
                      <MarkdownRenderer content={msg.content} />
                    )}

                    {/* Source Citations */}
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-4 border-t border-slate-200 pt-3">
                        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#0f2744]">
                          Referensi Sumber Resmi ({msg.sources.length})
                        </p>
                        <div className="grid grid-cols-1 gap-2">
                          {msg.sources.map((src) => (
                            <div
                              key={src.chunkId}
                              className="rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-2xs"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="flex items-start gap-2">
                                  <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#b58900]" />
                                  <div>
                                    <Link
                                      href={`/documents/${encodeURIComponent(
                                        src.documentId
                                      )}`}
                                      className="inline-flex items-center gap-1 font-semibold text-[#0f2744] hover:text-[#b58900]"
                                    >
                                      {src.title}
                                      <ExternalLink className="h-3 w-3" />
                                    </Link>
                                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                                      <span>{src.documentNumber}</span>
                                      <span>•</span>
                                      <span>Versi {src.version}</span>
                                      <span>•</span>
                                      <span>
                                        {src.pageNumber !== null
                                          ? `Hal. ${src.pageNumber}`
                                          : "Hal. -"}
                                      </span>
                                      {src.section && (
                                        <>
                                          <span>•</span>
                                          <span className="font-medium text-slate-700">
                                            {src.section}
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </div>
                                <span className="rounded-full border border-[#d4af37]/50 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-[#0f2744]">
                                  {(src.similarity * 100).toFixed(1)}% relevan
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {msg.disclaimer && !msg.error && (
                      <p className="mt-2.5 text-[10px] text-slate-500">
                        {msg.disclaimer}
                      </p>
                    )}
                  </div>

                  {msg.role === "user" && (
                    <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-[#0f2744] ring-1 ring-[#d4af37]/40">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              ))
            )}

            {loading && (
              <div className="flex items-start gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0f2744] text-[#f3d479]">
                  <Bot className="h-4 w-4" />
                </div>
                <div className="inline-flex items-center gap-2 rounded-2xl border border-[#d4af37]/50 bg-amber-50/70 px-4 py-3 text-xs font-medium text-[#0f2744]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#b58900]" />
                  Menelusuri dokumen resmi dan menyusun jawaban...
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitQuestion();
            }}
            className="border-t border-slate-200 bg-slate-50/80 p-3 sm:p-4"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label htmlFor="chat-input" className="sr-only">
                  Pertanyaan Anda
                </label>
                <textarea
                  id="chat-input"
                  rows={2}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      submitQuestion();
                    }
                  }}
                  placeholder={
                    mode === "INTERNAL"
                      ? "Tulis pertanyaan kedinasan ASN (tata risalah, SOP, regulasi internal, tata naskah, template)..."
                      : "Tulis pertanyaan seputar pelayanan publik atau informasi DPRD Deli Serdang..."
                  }
                  maxLength={2000}
                  className="w-full resize-none rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#0f2744] focus:ring-2 focus:ring-[#d4af37]/30"
                />
              </div>
              <button
                type="submit"
                disabled={loading || question.trim().length < 2}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0f2744] px-5 text-sm font-semibold text-[#f6dc88] shadow-sm transition hover:bg-[#173a63] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Kirim
              </button>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
              <span>
                Riwayat percakapan bersifat sementara di sesi browser (tanpa penyimpanan database).
              </span>
              <span>{question.length}/2000</span>
            </div>
          </form>
        </section>
      </main>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(next) => {
          setSession(next);
          setAuthModalOpen(false);
          if (next.authenticated) {
            setMode("INTERNAL");
          }
        }}
      />
    </div>
  );
}
