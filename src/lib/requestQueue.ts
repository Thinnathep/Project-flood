type QueueListener = (state: { activeRetries: number; message: string }) => void;

let activeRetries = 0;
let currentMessage = '';
const listeners = new Set<QueueListener>();

function emit() {
  for (const fn of listeners) {
    fn({ activeRetries, message: currentMessage });
  }
}

export function subscribeRequestQueue(listener: QueueListener): () => void {
  listeners.add(listener);
  listener({ activeRetries, message: currentMessage });
  return () => {
    listeners.delete(listener);
  };
}

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * Fetch wrapper with graceful 429 / 503 queueing & backoff.
 * When Cloudflare Rate Limiter returns 429 + Retry-After, automatically queues
 * and retries instead of failing abruptly during high-traffic spikes.
 */
export async function queuedFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
  maxRetries = 2
): Promise<Response> {
  let attempt = 0;

  while (true) {
    const res = await fetch(input, init);
    if ((res.status === 429 || res.status === 503) && attempt < maxRetries) {
      attempt++;
      const retryHeader = Number(res.headers.get('Retry-After'));
      const waitSec =
        Number.isFinite(retryHeader) && retryHeader > 0
          ? Math.min(12, retryHeader)
          : Math.min(8, attempt * 2);

      activeRetries++;
      currentMessage = `ระบบกำลังหนาแน่น — เข้าคิวส่งข้อมูลอัตโนมัติในอีก ${waitSec} วินาที...`;
      emit();
      try {
        await sleep(waitSec * 1000);
      } finally {
        activeRetries = Math.max(0, activeRetries - 1);
        if (activeRetries === 0) currentMessage = '';
        emit();
      }
      continue;
    }
    return res;
  }
}
