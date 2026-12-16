import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pastikan dokumen mentah internal tidak pernah terbawa ke serverless bundle publik di Vercel
  outputFileTracingExcludes: {
    "/*": ["./knowledge-base/internal/**"],
  },
  serverExternalPackages: ["pdf-parse", "mammoth", "exceljs", "tesseract.js"],
};

export default nextConfig;
