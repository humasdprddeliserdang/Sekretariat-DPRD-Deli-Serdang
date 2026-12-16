import { NextRequest, NextResponse } from "next/server";
import {
  authenticateUser,
  SESSION_COOKIE_NAME,
  signSessionToken,
} from "@/lib/access-control";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";
import { validateLoginRequest } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const clientId = getClientIdentifier(request.headers);
  const limit = checkRateLimit(`auth:${clientId}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error:
          "Terlalu banyak percobaan login. Silakan tunggu beberapa saat sebelum mencoba lagi.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(limit.retryAfterSeconds),
        },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan JSON tidak valid." },
      { status: 400 }
    );
  }

  const validation = validateLoginRequest(body);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const authResult = authenticateUser(
    validation.data.username,
    validation.data.password
  );
  if (!authResult.ok) {
    return NextResponse.json({ error: authResult.error }, { status: 401 });
  }

  const token = signSessionToken(authResult.session);
  const response = NextResponse.json({
    session: authResult.session,
  });

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8,
  });

  return response;
}
