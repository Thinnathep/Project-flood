export async function withEdgeCache(
  request: Request,
  ttlSec: number,
  swrSec: number,
  producer: () => Promise<Response>
): Promise<Response> {
  // Only cache anonymous public GET requests
  const hasSessionCookie = (request.headers.get('Cookie') || '').includes('pf_session=');
  if (request.method !== 'GET' || hasSessionCookie) {
    return producer();
  }

  const cacheStorage = typeof caches !== 'undefined' ? (caches as unknown as { default?: Cache }) : null;
  const edgeCache = cacheStorage?.default;
  if (!edgeCache) {
    return producer();
  }

  const cacheKey = new Request(request.url, { method: 'GET' });
  try {
    const cached = await edgeCache.match(cacheKey);
    if (cached) {
      const hitHeaders = new Headers(cached.headers);
      hitHeaders.set('X-PF-Cache', 'HIT');
      return new Response(cached.body, {
        status: cached.status,
        headers: hitHeaders,
      });
    }
  } catch {
    // ignore cache match failure
  }

  const fresh = await producer();
  if (fresh.status === 200) {
    const headers = new Headers(fresh.headers);
    headers.set(
      'Cache-Control',
      `public, max-age=${Math.min(10, ttlSec)}, s-maxage=${ttlSec}, stale-while-revalidate=${swrSec}`
    );
    headers.set('X-PF-Cache', 'MISS');
    const cacheable = new Response(fresh.body, {
      status: fresh.status,
      headers,
    });
    try {
      await edgeCache.put(cacheKey, cacheable.clone());
    } catch {
      // ignore edge cache put error on local dev
    }
    return cacheable;
  }

  return fresh;
}
