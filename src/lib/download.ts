/** Wait for slow connections as long as bytes keep arriving. Includes the wait for headers. */
export async function download(url: string, options: RequestInit = {}, progress?: (kb: number) => void) {
  const stop = new AbortController();
  const abort = () => stop.abort();
  const signal = options.signal;
  signal?.throwIfAborted();
  signal?.addEventListener("abort", abort);
  const idle = 30_000;
  let timeout = setTimeout(abort, idle);
  try {
    const response = await fetch(url, { ...options, signal: stop.signal });
    if (!response.ok || !response.body) throw new Error(`${url} did not load`);
    const reader = response.body.getReader();
    const chunks = [];
    let bytes = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value.length) continue;
      clearTimeout(timeout);
      timeout = setTimeout(abort, idle);
      chunks.push(value);
      bytes += value.length;
      progress?.(Math.round(bytes / 1024));
    }
    return new Blob(chunks, { type: response.headers.get("Content-Type") ?? "" });
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}
