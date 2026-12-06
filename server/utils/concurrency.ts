/**
 * Executes async tasks with bounded parallelism to maximize throughput
 * while respecting memory and upstream API rate limits.
 */
export async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const limit = Math.max(1, Math.min(concurrency, items.length));
  const results = new Array<R>(items.length);
  let nextIdx = 0;

  const runners = Array.from({ length: limit }, async () => {
    while (true) {
      const cur = nextIdx++;
      if (cur >= items.length) break;
      results[cur] = await worker(items[cur], cur);
    }
  });

  await Promise.all(runners);
  return results;
}

/**
 * Fetch wrapper with request timeout and exponential-backoff retry on transient 429/5xx/network errors.
 */
export async function fetchWithTimeoutRetry(
  url: string,
  init: RequestInit,
  options: { timeoutMs?: number; maxRetries?: number } = {}
): Promise<Response> {
  const timeoutMs = options.timeoutMs ?? 45_000;
  const maxRetries = options.maxRetries ?? 2;
  let lastErr: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if ((res.status === 429 || res.status >= 500) && attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 450 * Math.pow(2, attempt)));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 450 * Math.pow(2, attempt)));
        continue;
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Upstream network request timed out');
}
