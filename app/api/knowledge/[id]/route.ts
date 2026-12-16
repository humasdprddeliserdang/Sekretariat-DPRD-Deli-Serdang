import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/access-control";
import { getDocumentDetail } from "@/lib/knowledge-engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || id.length > 64) {
    return NextResponse.json(
      { error: "Document ID tidak valid." },
      { status: 400 }
    );
  }

  const session = await getServerSession();
  const detail = getDocumentDetail(decodeURIComponent(id), session.role);

  if (!detail) {
    // Jangan bedakan 403 vs 404 agar keberadaan dokumen internal tidak terekspos ke publik
    return NextResponse.json(
      { error: "Dokumen tidak ditemukan atau Anda tidak memiliki hak akses." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    role: session.role,
    ...detail,
  });
}
