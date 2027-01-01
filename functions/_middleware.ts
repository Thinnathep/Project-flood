import type { Env } from './_lib/db';
import {
  checkBodySize,
  checkOriginCsrf,
  checkRateLimit,
  resolveRateBucket,
} from './_lib/security';

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, next } = context;
  const url = new URL(request.url);

  // Only guard /api/* routes in middleware
  if (!url.pathname.startsWith('/api/')) {
    return next();
  }

  // 1. Body size protection (512 KB max)
  if (!checkBodySize(request, 524_288)) {
    return new Response(
      JSON.stringify({ error: 'ขนาดข้อมูลใหญ่เกินกำหนด (สูงสุด 512 KB) กรุณาลดขนาดไฟล์หรือรูปภาพ' }),
      {
        status: 413,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }
    );
  }

  // 2. Origin / CSRF defense for mutating requests
  if (!checkOriginCsrf(request)) {
    return new Response(
      JSON.stringify({ error: 'คำขอไม่ผ่านการตรวจสอบแหล่งที่มา (Origin Check Failed)' }),
      {
        status: 403,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }
    );
  }

  // 3. Sliding-window rate limit per IP & bucket
  const bucket = resolveRateBucket(url.pathname, request.method);
  const rl = checkRateLimit(request, bucket);
  if (!rl.allowed) {
    return new Response(
      JSON.stringify({
        error: `มีคำขอเข้ามามากเกินไปชั่วคราว กรุณารอ ${rl.retryAfterSec} วินาที ระบบจะจัดคิวส่งให้อัตโนมัติ`,
        retry_after_sec: rl.retryAfterSec,
        queued_hint: true,
      }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Retry-After': String(rl.retryAfterSec),
          'X-RateLimit-Limit': String(rl.limit),
          'X-RateLimit-Remaining': '0',
          'Cache-Control': 'no-store',
        },
      }
    );
  }

  try {
    const response = await next();
    const secured = new Response(response.body, response);
    secured.headers.set('X-Content-Type-Options', 'nosniff');
    secured.headers.set('X-Frame-Options', 'DENY');
    secured.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    secured.headers.set('X-RateLimit-Limit', String(rl.limit));
    secured.headers.set('X-RateLimit-Remaining', String(rl.remaining));
    return secured;
  } catch {
    return new Response(
      JSON.stringify({ error: 'ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง' }),
      {
        status: 500,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      }
    );
  }
};
