import { getRateLimitConfig } from "@/lib/config";

interface BucketEntry {
  timestamps: number[];
}

const buckets = new Map<string, BucketEntry>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  key: string,
  overrideLimit?: number,
  overrideWindowMs?: number
): RateLimitResult {
  const config = getRateLimitConfig();
  const limit = overrideLimit ?? config.maxRequests;
  const windowMs = overrideWindowMs ?? config.windowMs;
  const now = Date.now();
  const windowStart = now - windowMs;

  const entry = buckets.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((ts) => ts > windowStart);

  if (entry.timestamps.length >= limit) {
    const oldest = entry.timestamps[0] ?? now;
    const retryAfterMs = Math.max(1000, oldest + windowMs - now);
    buckets.set(key, entry);
    return {
      allowed: false,
      remaining: 0,
      limit,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  entry.timestamps.push(now);
  buckets.set(key, entry);

  // Periodic cleanup to prevent unbounded memory growth
  if (buckets.size > 5000) {
    for (const [k, val] of buckets.entries()) {
      const active = val.timestamps.filter((ts) => ts > windowStart);
      if (active.length === 0) {
        buckets.delete(k);
      } else {
        val.timestamps = active;
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, limit - entry.timestamps.length),
    limit,
    retryAfterSeconds: 0,
  };
}

export function getClientIdentifier(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const firstIp = forwarded.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local-client";
}
