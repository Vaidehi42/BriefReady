// In-memory sliding-window rate limiter per IP.
// Note: For multi-instance production deployments, replace with Upstash Redis / Vercel KV.

const buckets = new Map<string, number[]>()
const MAX_KEYS = 5000

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return req.headers.get('x-real-ip')?.trim() || 'unknown'
}

export function checkRateLimit(
  req: Request,
  scope: string,
  limit: number,
  windowMs = 60_000,
): { allowed: true } | { allowed: false; retryAfterSec: number } {
  const now = Date.now()
  const cutoff = now - windowMs

  // Purge expired buckets
  for (const [k, list] of buckets.entries()) {
    const active = list.filter((t) => t > cutoff)
    if (active.length === 0) buckets.delete(k)
    else if (active.length !== list.length) buckets.set(k, active)
  }

  const key = `${scope}:${getClientIp(req)}`
  if (!buckets.has(key) && buckets.size >= MAX_KEYS) {
    const firstKey = buckets.keys().next().value
    if (firstKey !== undefined) buckets.delete(firstKey)
  }

  const timestamps = (buckets.get(key) ?? []).filter((t) => t > cutoff)
  if (timestamps.length >= limit) {
    const oldest = timestamps[0] ?? now
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000))
    buckets.set(key, timestamps)
    return { allowed: false, retryAfterSec }
  }

  timestamps.push(now)
  buckets.set(key, timestamps)
  return { allowed: true }
}
