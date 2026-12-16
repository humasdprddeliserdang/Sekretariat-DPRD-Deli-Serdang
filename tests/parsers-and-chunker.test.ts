import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";
import { chunkDocumentText, estimateTokenCount } from "../lib/chunker";
import { parseDocumentBuffer } from "../lib/document-parser";

test("Chunker membagi teks panjang dengan target ~700 token dan mempertahankan nomor halaman & pasal", () => {
  const para =
    "Pasal ini mengatur tata cara pengelolaan dokumentasi hukum daerah dan pelayanan informasi publik secara transparan, akuntabel, dan bebas biaya digital bagi masyarakat. ";
  const page1Body = Array.from({ length: 28 }, (_, i) => `${i + 1}. ${para}`).join("\n\n");
  const page2Body = Array.from({ length: 18 }, (_, i) => `${i + 1}. ${para}`).join("\n\n");

  const markdown = [
    "<!-- Page 1 -->",
    "# Peraturan Daerah Uji",
    "### Pasal 1: Ketentuan Umum",
    page1Body,
    "<!-- Page 2 -->",
    "### Pasal 2: Biaya Layanan",
    page2Body,
  ].join("\n\n");

  const chunks = chunkDocumentText(markdown, 700, 100);
  assert.ok(chunks.length >= 2);
  assert.equal(chunks[0].pageNumber, 1);
  assert.ok(chunks[0].section?.includes("Pasal 1"));
  assert.ok(chunks.some((c) => c.pageNumber === 2));
  assert.ok(chunks.every((c) => estimateTokenCount(c.content) <= 950));
});

test("Document parser mendukung format MD, TXT, dan XLSX", async () => {
  const mdOut = await parseDocumentBuffer(
    Buffer.from("<!-- Page 1 -->\n# Judul\nIsi dokumen.", "utf8"),
    "md"
  );
  assert.match(mdOut.text, /Judul/);
  assert.equal(mdOut.pageCount, 1);

  const txtOut = await parseDocumentBuffer(
    Buffer.from("Dokumen teks biasa layanan publik.", "utf8"),
    "txt"
  );
  assert.match(txtOut.text, /Dokumen teks biasa/);

  // Bangun workbook XLSX in-memory untuk menguji parser XLSX nyata
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet("Tarif Layanan");
  sheet.addRow(["Jenis Layanan", "Biaya", "Waktu"]);
  sheet.addRow(["Unduh Produk Hukum JDIH", "Rp0 (Gratis)", "Seketika"]);
  const xlsxArrayBuffer = await wb.xlsx.writeBuffer();
  const xlsxOut = await parseDocumentBuffer(Buffer.from(xlsxArrayBuffer), "xlsx");

  assert.match(xlsxOut.text, /Tarif Layanan/);
  assert.match(xlsxOut.text, /Unduh Produk Hukum JDIH/);
  assert.match(xlsxOut.text, /Rp0 \(Gratis\)/);
});
