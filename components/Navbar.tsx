"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BookOpen,
  Landmark,
  LogIn,
  LogOut,
  Menu,
  MessageSquareText,
  ShieldCheck,
  X,
} from "lucide-react";
import AuthModal from "@/components/AuthModal";
import type { AuthSession } from "@/types";

interface NavbarProps {
  session: AuthSession & { internalModeAvailable?: boolean };
  onSessionChange: (nextSession: AuthSession) => void;
}

export default function Navbar({ session, onSessionChange }: NavbarProps) {
  const pathname = usePathname();
  const [authOpen, setAuthOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const navItems = [
    { href: "/", label: "Chatbot", icon: MessageSquareText },
    { href: "/dashboard", label: "Knowledge Base", icon: BookOpen },
    { href: "/status", label: "Status Pemrosesan", icon: Activity },
  ];

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      onSessionChange({
        authenticated: false,
        username: "public",
        role: "PUBLIC",
        displayName: "Pengguna Publik",
      });
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b-2 border-[#d4af37]/60 bg-[#0f2744] text-white shadow-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link href="/" className="group flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#e5c158]/60 bg-gradient-to-br from-[#d4af37] to-[#a97c00] text-[#091a30] shadow-sm transition-transform group-hover:scale-105">
                <Landmark className="h-5 w-5" />
              </div>
              <div>
                <span className="block text-base font-bold tracking-tight text-white">
                  SITARIDIG CHATBOT
                </span>
                <span className="block text-[11px] font-medium text-[#f3d479]">
                  Sekretariat DPRD Kab. Deli Serdang
                </span>
              </div>
            </Link>
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-1.5 md:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#173a63] text-[#f6dc88] ring-1 ring-[#d4af37]/60"
                      : "text-slate-200 hover:bg-[#173a63]/70 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Auth & Role Status */}
          <div className="hidden items-center gap-3 md:flex">
            {session.authenticated ? (
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1.5 rounded-full border border-[#d4af37]/50 bg-[#173a63] px-3 py-1.5 text-xs font-semibold text-[#f6dc88]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#e5c158]" />
                  <span>{session.role}</span>
                  <span className="text-[#d4af37]/70">•</span>
                  <span className="max-w-[140px] truncate font-medium text-white">
                    {session.username}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400/40 bg-[#091a30] px-3 py-1.5 text-xs font-semibold text-slate-100 transition hover:border-[#d4af37] hover:text-[#f6dc88] disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Keluar
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-[#173a63] px-3 py-1 text-xs font-medium text-slate-200">
                  Mode Publik
                </span>
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#d4af37] to-[#b58900] px-3.5 py-2 text-xs font-bold text-[#091a30] shadow-sm transition hover:from-[#e5c158] hover:to-[#c99700]"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Masuk ASN / Admin
                </button>
              </div>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            aria-label="Buka menu"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex items-center justify-center rounded-lg p-2 text-slate-100 hover:bg-[#173a63] md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-[#1e4370] bg-[#0b1f38] px-4 py-3 md:hidden">
            <nav className="flex flex-col gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                      isActive
                        ? "bg-[#173a63] text-[#f6dc88]"
                        : "text-slate-200 hover:bg-[#173a63]"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="mt-3 border-t border-[#1e4370] pt-3">
              {session.authenticated ? (
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#f6dc88]">
                    {session.role} ({session.username})
                  </span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-500 px-3 py-1.5 text-xs font-medium text-white"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Keluar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setAuthOpen(true);
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#d4af37] px-3.5 py-2 text-xs font-bold text-[#091a30]"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Masuk ASN / Admin
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={(next) => {
          onSessionChange(next);
          setAuthOpen(false);
        }}
      />
    </>
  );
}
