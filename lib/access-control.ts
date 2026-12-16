import crypto from "node:crypto";
import { cookies } from "next/headers";
import { isInternalScopeEnabled } from "@/lib/config";
import type {
  AccessMode,
  AuthSession,
  DocumentProcessingRecord,
  KnowledgeChunk,
  UserRole,
} from "@/types";

export const SESSION_COOKIE_NAME = "jdih_session";
const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 jam

const DEV_EPHEMERAL_SECRET = crypto.randomBytes(32).toString("hex");

function getSessionSecret(): string | null {
  const envSecret = process.env.AUTH_SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  if (process.env.NODE_ENV === "production") {
    return null;
  }
  return DEV_EPHEMERAL_SECRET;
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    // Tetap lakukan perbandingan dummy agar waktu eksekusi konstan
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

interface CredentialEntry {
  username: string;
  password: string;
  role: Exclude<UserRole, "PUBLIC">;
  displayName: string;
}

function getConfiguredCredentials(): {
  entries: CredentialEntry[];
  usingDevFallback: boolean;
} {
  const entries: CredentialEntry[] = [];
  const isProd = process.env.NODE_ENV === "production";

  const adminUser = process.env.ADMIN_USERNAME?.trim();
  const adminPass = process.env.ADMIN_PASSWORD;
  if (adminUser && adminPass) {
    entries.push({
      username: adminUser,
      password: adminPass,
      role: "ADMIN",
      displayName: "Administrator SITARIDIG",
    });
  }

  const asnUser = process.env.ASN_USERNAME?.trim();
  const asnPass = process.env.ASN_PASSWORD;
  if (asnUser && asnPass) {
    entries.push({
      username: asnUser,
      password: asnPass,
      role: "ASN",
      displayName: "ASN Sekretariat DPRD Deli Serdang",
    });
  }

  if (entries.length === 0 && !isProd) {
    return {
      entries: [
        {
          username: "admin.sitaridig",
          password: "AdminSitaridigLocal2026!",
          role: "ADMIN",
          displayName: "Administrator SITARIDIG (Dev)",
        },
        {
          username: "asn.sitaridig",
          password: "AsnSitaridigLocal2026!",
          role: "ASN",
          displayName: "ASN Sekretariat DPRD Deli Serdang (Dev)",
        },
      ],
      usingDevFallback: true,
    };
  }

  return { entries, usingDevFallback: false };
}

export function authenticateUser(
  username: string,
  password: string
): { ok: true; session: AuthSession } | { ok: false; error: string } {
  const secret = getSessionSecret();
  if (!secret) {
    return {
      ok: false,
      error:
        "Konfigurasi keamanan server (AUTH_SESSION_SECRET) belum diatur pada lingkungan produksi.",
    };
  }

  const { entries } = getConfiguredCredentials();
  if (entries.length === 0) {
    return {
      ok: false,
      error: "Kredensial ASN/Admin belum dikonfigurasi pada environment server.",
    };
  }

  for (const entry of entries) {
    const userMatch = timingSafeStringEqual(username, entry.username);
    const passMatch = timingSafeStringEqual(password, entry.password);
    if (userMatch && passMatch) {
      const expiresAt = Date.now() + SESSION_TTL_SECONDS * 1000;
      return {
        ok: true,
        session: {
          authenticated: true,
          username: entry.username,
          role: entry.role,
          displayName: entry.displayName,
          expiresAt,
        },
      };
    }
  }

  return { ok: false, error: "Username atau password tidak sesuai." };
}

export function signSessionToken(session: AuthSession): string {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error("AUTH_SESSION_SECRET tidak tersedia.");
  }

  const payload = Buffer.from(
    JSON.stringify({
      username: session.username,
      role: session.role,
      displayName: session.displayName,
      expiresAt: session.expiresAt ?? Date.now() + SESSION_TTL_SECONDS * 1000,
    }),
    "utf8"
  ).toString("base64url");

  const signature = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");

  return `${payload}.${signature}`;
}

export function verifySessionToken(token: string | undefined | null): AuthSession {
  const guestSession: AuthSession = {
    authenticated: false,
    username: "public",
    role: "PUBLIC",
    displayName: "Pengguna Publik",
  };

  if (!token || typeof token !== "string") {
    return guestSession;
  }

  const secret = getSessionSecret();
  if (!secret) {
    return guestSession;
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return guestSession;
  }

  const [payload, providedSig] = parts;
  if (!payload || !providedSig) {
    return guestSession;
  }

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");

  if (!timingSafeStringEqual(providedSig, expectedSig)) {
    return guestSession;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as {
      username?: string;
      role?: UserRole;
      displayName?: string;
      expiresAt?: number;
    };

    if (
      !decoded.expiresAt ||
      typeof decoded.expiresAt !== "number" ||
      Date.now() > decoded.expiresAt
    ) {
      return guestSession;
    }

    if (decoded.role !== "ADMIN" && decoded.role !== "ASN") {
      return guestSession;
    }

    return {
      authenticated: true,
      username: decoded.username || decoded.role.toLowerCase(),
      role: decoded.role,
      displayName: decoded.displayName || decoded.role,
      expiresAt: decoded.expiresAt,
    };
  } catch {
    return guestSession;
  }
}

export async function getServerSession(): Promise<AuthSession> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    return verifySessionToken(token);
  } catch {
    return {
      authenticated: false,
      username: "public",
      role: "PUBLIC",
      displayName: "Pengguna Publik",
    };
  }
}

export function canAccessMode(role: UserRole, requestedMode: AccessMode): boolean {
  if (requestedMode === "PUBLIC") {
    return true;
  }
  if (!isInternalScopeEnabled()) {
    return false;
  }
  return role === "ASN" || role === "ADMIN";
}

/**
 * Filter akses STRICT di sisi server sebelum similarity search / pengiriman konteks ke Gemini.
 * - Dokumen berstatus selain "Published" TIDAK PERNAH boleh masuk retrieval.
 * - Mode PUBLIC HANYA boleh mengakses dokumen dengan accessMode === "PUBLIC".
 * - Mode INTERNAL hanya boleh diakses oleh peran ASN atau ADMIN, dan tidak boleh aktif pada deployment public-only.
 */
export function filterChunksForAccess(
  chunks: KnowledgeChunk[],
  requestedMode: AccessMode,
  role: UserRole
): KnowledgeChunk[] {
  if (!canAccessMode(role, requestedMode)) {
    return [];
  }

  return chunks.filter((chunk) => {
    if (chunk.metadata.status !== "Published") {
      return false;
    }
    if (requestedMode === "PUBLIC") {
      return chunk.metadata.accessMode === "PUBLIC";
    }
    // Mode INTERNAL untuk ASN/ADMIN terautentikasi dapat merujuk dokumen INTERNAL maupun PUBLIC yang Published
    return (
      chunk.metadata.accessMode === "INTERNAL" ||
      chunk.metadata.accessMode === "PUBLIC"
    );
  });
}

export function filterProcessingRecordsForRole(
  records: DocumentProcessingRecord[],
  role: UserRole
): DocumentProcessingRecord[] {
  const internalEnabled = isInternalScopeEnabled();

  return records.filter((record) => {
    if (!internalEnabled && record.accessMode === "INTERNAL") {
      return false;
    }
    if (role === "ADMIN") {
      return true;
    }
    if (role === "ASN") {
      return record.status === "Published";
    }
    // PUBLIC: hanya metadata dokumen PUBLIC yang berstatus Published
    return record.accessMode === "PUBLIC" && record.status === "Published";
  });
}

export function canViewDocumentDetail(
  record: DocumentProcessingRecord,
  role: UserRole
): boolean {
  return filterProcessingRecordsForRole([record], role).length > 0;
}
