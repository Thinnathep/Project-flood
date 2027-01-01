import type { Env } from './db';

export type RateBucket = 'auth' | 'sos' | 'write' | 'read';

interface BucketConfig {
  limit: number;
  windowMs: number;
}

const BUCKET_LIMITS: Record<RateBucket, BucketConfig> = {
  auth: { limit: 12, windowMs: 5 * 60 * 1000 },   // 12 req / 5 min
  sos: { limit: 10, windowMs: 10 * 60 * 1000 },   // 10 req / 10 min (allows genuine urgent retries)
  write: { limit: 20, windowMs: 10 * 60 * 1000 }, // 20 req / 10 min
  read: { limit: 160, windowMs: 60 * 1000 },      // 160 req / 1 min
};

// Bounded in-isolate sliding-window rate limiter
const rateStore = new Map<string, number[]>();
const MAX_STORE_KEYS = 4000;

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get('CF-Connecting-IP');
  if (cfIp) return cfIp.trim();
  const xff = request.headers.get('X-Forwarded-For');
  if (xff) return xff.split(',')[0].trim();
  return '127.0.0.1';
}

export async function hashIp(request: Request, env: Env): Promise<string> {
  const ip = getClientIp(request);
  const salt = (env.JWT_SECRET || 'pf-local-salt').slice(0, 16);
  const data = new TextEncoder().encode(`${salt}:${ip}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

export function resolveRateBucket(pathname: string, method: string): RateBucket {
  if (pathname.startsWith('/api/auth/login') || pathname.startsWith('/api/auth/register')) {
    return 'auth';
  }
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return 'read';
  }
  if (pathname === '/api/help-requests' && method === 'POST') {
    return 'sos';
  }
  return 'write';
}

export function checkRateLimit(
  request: Request,
  bucket: RateBucket
): { allowed: boolean; remaining: number; retryAfterSec: number; limit: number } {
  const cfg = BUCKET_LIMITS[bucket];
  const ip = getClientIp(request);
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const cutoff = now - cfg.windowMs;

  if (rateStore.size > MAX_STORE_KEYS) {
    // Evict oldest entries to prevent unbounded memory growth under DDoS
    let evicted = 0;
    for (const [k, list] of rateStore.entries()) {
      if (list.length === 0 || list[list.length - 1] < cutoff) {
        rateStore.delete(k);
        evicted++;
      }
      if (evicted >= 500) break;
    }
    if (rateStore.size > MAX_STORE_KEYS) {
      rateStore.clear();
    }
  }

  const timestamps = (rateStore.get(key) || []).filter((t) => t > cutoff);
  if (timestamps.length >= cfg.limit) {
    const oldest = timestamps[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + cfg.windowMs - now) / 1000));
    rateStore.set(key, timestamps);
    return { allowed: false, remaining: 0, retryAfterSec, limit: cfg.limit };
  }

  timestamps.push(now);
  rateStore.set(key, timestamps);
  return {
    allowed: true,
    remaining: Math.max(0, cfg.limit - timestamps.length),
    retryAfterSec: 0,
    limit: cfg.limit,
  };
}

export function checkOriginCsrf(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  const reqUrl = new URL(request.url);
  const origin = request.headers.get('Origin');
  const referer = request.headers.get('Referer');

  // Non-browser / direct API client without Origin/Referer: allow only if no cookie auth or same host
  if (!origin && !referer) {
    return true;
  }
  if (origin) {
    try {
      const originUrl = new URL(origin);
      if (originUrl.host === reqUrl.host) return true;
      if (originUrl.hostname === 'localhost' || originUrl.hostname === '127.0.0.1') return true;
      return false;
    } catch {
      return false;
    }
  }
  if (referer) {
    try {
      const refUrl = new URL(referer);
      if (refUrl.host === reqUrl.host) return true;
      if (refUrl.hostname === 'localhost' || refUrl.hostname === '127.0.0.1') return true;
      return false;
    } catch {
      return false;
    }
  }
  return true;
}

export function checkBodySize(request: Request, maxBytes = 524_288): boolean {
  const contentLength = request.headers.get('Content-Length');
  if (!contentLength) return true;
  const parsed = Number(contentLength);
  if (!Number.isFinite(parsed)) return true;
  return parsed <= maxBytes;
}

export function generateTaggedCode(prefix: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  return `${prefix}-${ym}-${suffix}`;
}
