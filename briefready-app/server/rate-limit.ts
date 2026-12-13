// In-memory sliding-window rate limiter per IP.
// Note: For multi-instance production deployments, replace with Upstash Redis / Vercel KV.

const buckets = new Map<string, number[]>()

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
  const key = `${scope}:${getClientIp(req)}`
  const now = Date.now()
  const cutoff = now - windowMs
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
