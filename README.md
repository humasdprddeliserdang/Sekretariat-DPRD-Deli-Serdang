# SITARIDIG (Sistem Tata Risalah Digital Sekretariat DPRD Kabupaten Deli Serdang) CHATBOT

**SITARIDIG CHATBOT** adalah aplikasi web full-stack berbasis **Next.js App Router**, **TypeScript**, **Tailwind CSS** (tema Biru Dongker / Navy & Emas / Gold), dan **Google Gemini API (`@google/genai`)** dengan arsitektur **file-based Knowledge Base** (JSON, Markdown, dan vektor embedding Gemini) — **tanpa Supabase, Firebase, SQLite, atau database eksternal apa pun**.

Aplikasi ini dirancang untuk dua mode layanan yang dipisahkan secara ketat di server:
1. **Mode PUBLIC**: Informasi pelayanan publik Sekretariat DPRD Kabupaten Deli Serdang, persyaratan permohonan informasi & salinan risalah terbuka, alur pelayanan, FAQ SITARIDIG, biaya & waktu layanan, serta kontak instansi.
2. **Mode INTERNAL ASN** *(memerlukan autentikasi ASN/Admin)*: Administrasi ASN Sekretariat DPRD, SOP tata risalah & persidangan, penyusunan laporan kedinasan, regulasi internal, dan template administrasi.

---

## 1. Arsitektur Aplikasi

| Komponen | Lokasi | Tanggung Jawab |
| --- | --- | --- |
| **Chat Engine** | `lib/chat-engine.ts`, `app/api/chat/route.ts` | Validasi pertanyaan & riwayat, pengecekan hak akses mode, embedding pertanyaan, pemanggilan retrieval, pengiriman konteks ke Gemini, dan pengembalian jawaban beserta referensi. |
| **Knowledge Engine** | `lib/knowledge-engine.ts`, `lib/retrieval.ts`, `lib/vector-math.ts` | Membaca `src/generated/kb-index.json` secara read-only, mengelola metadata & versi, menghitung cosine similarity dalam TypeScript, dan memfilter akses + status `Published` di server. |
| **Knowledge Management** | `app/dashboard/page.tsx`, `app/documents/[id]/page.tsx`, `app/status/page.tsx`, `app/api/knowledge/**` | Dashboard inventaris dokumen, metadata, versi, status publikasi, jumlah chunks, waktu pembaruan index, serta detail hasil pemrosesan. |
| **Gemini Engine** | `lib/gemini.ts`, `lib/embedding.ts`, `lib/system-prompt.ts` | Pembangkitan embedding (`gemini-embedding-001`, 768 dimensi), generasi jawaban terikat sumber (`gemini-2.5-flash`), pertahanan prompt injection, dan pemetaan error API. |
| **Keamanan & Akses** | `lib/access-control.ts`, `lib/rate-limit.ts`, `lib/validation.ts` | Autentikasi sesi HTTP-only cookie bertanda tangan HMAC-SHA256, RBAC (`PUBLIC`, `ASN`, `ADMIN`), rate limiting per IP, dan sanitasi input. |

---

## 2. Struktur Folder

```text
├── app/
│   ├── api/
│   │   ├── auth/          # login, logout, session
│   │   ├── chat/          # POST /api/chat (RAG endpoint)
│   │   ├── health/        # GET /api/health
│   │   └── knowledge/     # GET /api/knowledge & /api/knowledge/[id]
│   ├── dashboard/         # Dashboard Knowledge Base
│   ├── documents/[id]/    # Halaman detail dokumen & chunks
│   ├── status/            # Halaman status pemrosesan pipeline
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx           # Halaman utama Chatbot
├── components/            # Komponen UI React (tema Jingga)
├── knowledge-base/
│   ├── manifest.json      # Daftar metadata seluruh dokumen
│   ├── internal/          # sop/, regulasi/, administrasi/, template/
│   └── public/            # pelayanan/, regulasi/, faq/
├── lib/                   # Layanan AI, RAG, parser, chunker, RBAC, validasi
├── scripts/
│   ├── extract-documents.ts
│   ├── build-knowledge-base.ts
│   ├── validate-knowledge-base.ts
│   └── kb-utils.ts
├── src/generated/
│   └── kb-index.json      # Hasil index + vektor embedding (dibundel saat build)
├── tests/                 # Pengujian unit & integrasi (node:test via tsx)
├── types/                 # Definisi tipe TypeScript
├── .env.example
├── next.config.ts
└── vercel.json
```

---

## 3. Panduan Instalasi Lokal

### Prasyarat
- Node.js >= 20 (diuji pada Node.js v26.15.0)
- npm >= 10
- API Key Google Gemini (`GEMINI_API_KEY`) dari Google AI Studio

### Langkah Instalasi

1. **Instal dependensi:**
   ```bash
   npm install
   ```

2. **Konfigurasi environment variables:**
   Salin `.env.example` menjadi `.env.local` dan lengkapi nilainya:
   ```bash
   cp .env.example .env.local
   ```
   Isi minimal:
   - `GEMINI_API_KEY=...`
   - `AUTH_SESSION_SECRET=...` (string acak minimal 32 karakter)
   - `ADMIN_USERNAME` & `ADMIN_PASSWORD`
   - `ASN_USERNAME` & `ASN_PASSWORD`

   > **Catatan Keamanan:** Jangan pernah menggunakan prefix `NEXT_PUBLIC_` untuk `GEMINI_API_KEY`, `AUTH_SESSION_SECRET`, atau kredensial akun.

3. **Validasi & Bangun Knowledge Index (Lokal):**
   ```bash
   npm run kb:validate
   npm run kb:build
   ```
   *(Jika hanya ingin menguji ekstraksi & chunking tanpa API key, gunakan `npx tsx scripts/build-knowledge-base.ts --dry-run`.)*

4. **Jalankan server pengembangan:**
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000`.

---

## 4. Panduan Pengelolaan Dokumen (Knowledge Base)

Seluruh dokumen sumber dikelola secara file-based melalui Git (bukan upload runtime):

1. **Tambahkan file dokumen** ke folder yang sesuai:
   - Dokumen publik: `knowledge-base/public/{pelayanan|regulasi|faq}/`
   - Dokumen internal: `knowledge-base/internal/{sop|regulasi|administrasi|template}/`
   - Format yang didukung oleh parser (`lib/document-parser.ts`): **Markdown (`.md`)**, **TXT (`.txt`)**, **PDF (`.pdf`)**, **DOCX (`.docx`)**, dan **XLSX (`.xlsx`)**.
   - Untuk menjaga metadata halaman dan pasal tetap presisi, disarankan menggunakan penanda `<!-- Page 1 -->`, `<!-- Page 2 -->` dan heading `## Bagian ...` / `### Pasal ...`.

2. **Penanganan PDF Hasil Scan (OCR Offline):**
   Jika dokumen sumber berupa PDF scan (berbasis gambar), jalankan proses OCR secara **offline** di mesin lokal:
   ```bash
   npm run kb:extract -- --ocr --write-md
   ```
   Skrip akan merender halaman PDF dan menjalankan `tesseract.js` secara lokal, lalu menyimpan hasil `.extracted.md` untuk ditinjau sebelum diindeks.

3. **Daftarkan metadata di `knowledge-base/manifest.json`:**
   Lengkapi field wajib: `id`, `title`, `category`, `accessMode` (`PUBLIC` atau `INTERNAL`), `documentNumber`, `version`, `effectiveDate`, `status` (`Published`, `Draft`, `Archived`, `Inactive`), `workUnit`, `filePath`, dan `format`.
   > Hanya dokumen berstatus **`Published`** yang akan diindeks ke vector search dan dapat dijawab oleh chatbot.

4. **Validasi, Bangun Index, dan Commit ke Git:**
   ```bash
   npm run kb:validate
   npm run kb:build
   git add knowledge-base/ src/generated/kb-index.json
   git commit -m "chore(kb): update knowledge base index"
   ```

---

## 5. Panduan Deployment ke Vercel

Aplikasi ini kompatibel penuh dengan Vercel serverless Node.js runtime:
- **Tanpa penulisan filesystem saat runtime** (hanya membaca `src/generated/kb-index.json` yang ikut dibundel).
- **Tidak memakai SQLite atau `/tmp` untuk data persisten**.

### Skenario A: Deployment Publik (Mencegah Dokumen Internal Masuk Bundle Publik)
Untuk deployment portal masyarakat umum agar file & chunk internal **sama sekali tidak masuk** ke deployment publik:
1. Bangun index khusus publik sebelum commit/deploy:
   ```bash
   npm run kb:build:public
   ```
2. Pastikan di Vercel Project Settings → Environment Variables diset:
   - `APP_DEPLOYMENT_SCOPE=public`
   - `GEMINI_API_KEY=...`
   - `GEMINI_CHAT_MODEL=gemini-2.5-flash`
   - `GEMINI_EMBEDDING_MODEL=gemini-embedding-001`
   - `GEMINI_EMBEDDING_DIMENSIONS=768`
3. `next.config.ts` sudah mengonfigurasi `outputFileTracingExcludes` untuk mengecualikan `./knowledge-base/internal/**` dari bundle serverless.

### Skenario B: Deployment Terpadu (Publik + Internal ASN dengan RBAC)
1. Bangun index penuh:
   ```bash
   npm run kb:build
   ```
2. Set Environment Variables di Vercel:
   - `APP_DEPLOYMENT_SCOPE=full`
   - `GEMINI_API_KEY=...`
   - `AUTH_SESSION_SECRET=...` *(wajib di produksi)*
   - `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ASN_USERNAME`, `ASN_PASSWORD`
3. Deploy ulang melalui integrasi Git Vercel setiap kali `src/generated/kb-index.json` diperbarui.

---

## 6. Pengujian & Verifikasi

```bash
npm run typecheck
npm run lint
npm run kb:validate
npm test
npm run build
```

---

## 7. Transparansi Keterbatasan Teknis

- **Rate Limiting**: Menggunakan *in-memory sliding window* (`lib/rate-limit.ts`) karena tidak menggunakan Redis/database eksternal. Pada lingkungan Vercel multi-instance, batas request berlaku per instance serverless; untuk proteksi global lintas region, aktifkan Vercel WAF / Rate Limiting di level edge.
- **Riwayat Percakapan**: Bersifat sementara di state browser selama sesi aktif dan tidak disimpan ke database mana pun.
- **Upload Runtime**: Sengaja tidak disediakan fitur upload dokumen permanen dari UI karena Vercel serverless tidak memiliki penyimpanan disk persisten; pembaruan dokumen dilakukan melalui Git + `npm run kb:build`.
