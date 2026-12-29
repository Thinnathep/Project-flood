import { neon } from '@neondatabase/serverless';

export interface Env {
  DATABASE_URL: string;
  JWT_SECRET: string;
  CF_PAGES?: string;
  CF_PAGES_BRANCH?: string;
}

export function getSql(env: Env) {
  if (!env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not configured');
  }
  return neon(env.DATABASE_URL);
}

export function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

export function errorJson(message: string, status = 400) {
  return json({ error: message }, status);
}

export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return '-';
  const digits = phone.replace(/\s+/g, '');
  if (digits.length < 6) return '***';
  return `${digits.slice(0, 3)}-***-${digits.slice(-4)}`;
}

export function generateTrackingCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `CR-2027-${suffix}`;
}
