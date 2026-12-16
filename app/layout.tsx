import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title:
    "SITARIDIG CHATBOT | Sistem Tata Risalah Digital Sekretariat DPRD Kab. Deli Serdang",
  description:
    "SITARIDIG (Sistem Tata Risalah Digital Sekretariat DPRD Kabupaten Deli Serdang) CHATBOT — Asisten cerdas ASN & pelayanan publik berbasis Next.js, Gemini AI, dan Knowledge Base terkurasi.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-[#f5f7fb] text-slate-900 antialiased selection:bg-amber-200 selection:text-[#0f2744]">
        {children}
      </body>
    </html>
  );
}
