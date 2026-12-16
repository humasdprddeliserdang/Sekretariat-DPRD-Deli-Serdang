"use client";

import React, { useState } from "react";
import { AlertCircle, KeyRound, Lock, X } from "lucide-react";
import type { AuthSession } from "@/types";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (session: AuthSession) => void;
}

export default function AuthModal({ open, onClose, onSuccess }: AuthModalProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login gagal.");
        return;
      }
      onSuccess(data.session);
      setUsername("");
      setPassword("");
    } catch {
      setError("Gagal terhubung ke server autentikasi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#091a30]/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-[#d4af37]/50 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0f2744] text-[#f3d479]">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#0f2744]">
                Autentikasi ASN & Admin SITARIDIG
              </h2>
              <p className="text-xs text-slate-500">
                Sekretariat DPRD Kabupaten Deli Serdang
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="auth-username"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Username
            </label>
            <input
              id="auth-username"
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Contoh: asn.sitaridig atau admin.sitaridig"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#0f2744] focus:ring-2 focus:ring-[#d4af37]/30"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan password akun"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#0f2744] focus:ring-2 focus:ring-[#d4af37]/30"
            />
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[11px] leading-relaxed text-slate-700">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#0f2744]">
              <KeyRound className="h-3.5 w-3.5 text-[#b58900]" />
              Keamanan Akses Server-Side
            </div>
            Validasi peran (<code className="font-mono">ASN</code> /{" "}
            <code className="font-mono">ADMIN</code>) menggunakan sesi cookie
            HTTP-only bertanda tangan HMAC di server. Kredensial produksi diatur
            melalui Environment Variables.
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-[#0f2744] px-4 py-2 text-xs font-semibold text-[#f6dc88] shadow-sm transition hover:bg-[#173a63] disabled:opacity-60"
            >
              {loading ? "Memverifikasi..." : "Masuk"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
