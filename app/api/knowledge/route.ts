import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/access-control";
import { getDashboardDocuments } from "@/lib/knowledge-engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession();
  const payload = getDashboardDocuments(session.role);
  return NextResponse.json({
    role: session.role,
    ...payload,
  });
}
