export function sanitizeHttpUrl(raw: string | null | undefined, maxLen = 500): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLen) return null;
  // Reject control characters or whitespace inside URL
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizePlainText(raw: unknown, maxLen = 200): string {
  if (typeof raw !== 'string') return '';
  // Strip ASCII control chars except newline/tab, collapse excessive whitespace
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeStringArray(
  raw: unknown,
  maxItems = 25,
  maxItemLen = 80,
): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const cleaned = sanitizePlainText(item, maxItemLen);
    if (cleaned) out.push(cleaned);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function safeJsonParse<T>(raw: string | undefined | null, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw.trim()) as T;
  } catch {
    return fallback;
  }
}

export function createSlidingWindowLimiter(options: {
  windowMs: number;
  maxRequests: number;
}) {
  const hits = new Map<string, number[]>();

  return {
    check(key: string, now = Date.now()): { allowed: boolean; retryAfterSec: number } {
      const normalizedKey = key || 'unknown';
      const cutoff = now - options.windowMs;
      const existing = (hits.get(normalizedKey) ?? []).filter((ts) => ts > cutoff);

      if (existing.length >= options.maxRequests) {
        const oldest = existing[0] ?? now;
        const retryAfterSec = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
        hits.set(normalizedKey, existing);
        return { allowed: false, retryAfterSec };
      }

      existing.push(now);
      hits.set(normalizedKey, existing);

      // Bound map growth under high cardinality
      if (hits.size > 2000) {
        for (const [k, timestamps] of hits.entries()) {
          if (timestamps.every((t) => t <= cutoff)) {
            hits.delete(k);
          }
        }
      }

      return { allowed: true, retryAfterSec: 0 };
    },
  };
}
