import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/access-control";
import { isInternalScopeEnabled } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession();
  return NextResponse.json({
    ...session,
    internalModeAvailable: isInternalScopeEnabled(),
  });
}
