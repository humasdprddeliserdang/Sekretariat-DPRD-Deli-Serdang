import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/access-control";
import {
  ChatAccessError,
  ChatValidationError,
  processChatRequest,
} from "@/lib/chat-engine";
import { GeminiServiceError } from "@/lib/gemini";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const clientId = getClientIdentifier(request.headers);
  const limit = checkRateLimit(`chat:${clientId}`);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error:
          "Batas permintaan percakapan sementara tercapai. Mohon tunggu sebentar sebelum mengirim pertanyaan berikutnya.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(limit.retryAfterSeconds),
          "X-RateLimit-Limit": String(limit.limit),
          "X-RateLimit-Remaining": "0",
        },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Body permintaan harus berupa JSON yang valid." },
      { status: 400 }
    );
  }

  try {
    const session = await getServerSession();
    const result = await processChatRequest({
      rawBody: body,
      role: session.role,
    });

    return NextResponse.json(result, {
      headers: {
        "X-RateLimit-Limit": String(limit.limit),
        "X-RateLimit-Remaining": String(limit.remaining),
      },
    });
  } catch (error) {
    if (error instanceof ChatValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof ChatAccessError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof GeminiServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      { error: "Terjadi kesalahan internal saat memproses pertanyaan." },
      { status: 500 }
    );
  }
}
