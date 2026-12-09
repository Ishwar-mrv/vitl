interface RateLimitRecord {
  attempts: number;
  resetTime: number;
}

const rateLimitStore = new Map<string, RateLimitRecord>();
const MAX_STORE_SIZE = 2000;

/**
 * Extracts a normalized client IP from trusted proxy headers.
 * Uses only the left-most IP of x-forwarded-for to avoid trivial multi-value spoofing.
 */
export function getClientIp(request: Request): string {
  const vercelIp = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercelIp) return vercelIp;

  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;

  return "unknown";
}

/**
 * Checks and increments an in-memory fixed-window rate limit counter.
 */
export function checkRateLimit(
  key: string,
  limit = 5,
  windowMs = 15 * 60 * 1000
): { limited: true; resetTime: number } | { limited: false } {
  const now = Date.now();

  // Opportunistic cleanup so long-lived runtimes stay bounded
  if (rateLimitStore.size > MAX_STORE_SIZE) {
    for (const [k, record] of rateLimitStore.entries()) {
      if (now > record.resetTime) {
        rateLimitStore.delete(k);
      }
    }
    if (rateLimitStore.size > MAX_STORE_SIZE) {
      const oldestKey = rateLimitStore.keys().next().value;
      if (oldestKey) rateLimitStore.delete(oldestKey);
    }
  }

  const record = rateLimitStore.get(key);
  if (!record || now > record.resetTime) {
    rateLimitStore.set(key, { attempts: 1, resetTime: now + windowMs });
    return { limited: false };
  }

  record.attempts += 1;
  if (record.attempts > limit) {
    return { limited: true, resetTime: record.resetTime };
  }

  return { limited: false };
}
