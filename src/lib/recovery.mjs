// No Cache Storage, auth calls, mutations, downloads from other hosts or synthetic HTTP responses.
export function eligible(request, origin, pages) {
  if (request.method !== 'GET' || request.headers.has('Range')) return false;
  const url = new URL(request.url);
  if (url.origin !== origin) return false;
  if (/^\/examples\/(csv-import-review|lookup|mapper|merge|subtract|update|rollback|foreign|remap)\.zip$/.test(url.pathname)) return true;
  if (request.mode === 'navigate') return pages.has(url.pathname);
  return url.pathname.startsWith('/_astro/') && ['style','script','worker','font','image'].includes(request.destination);
}

// Compressed and chunked responses may have no Content-Length. Read a bounded
// prefix of the decoded stream, leaving the actual response intact for the browser.
async function checkTransfer(response) {
  const limit = 512 * 1024;
  if (Number(response.headers.get('content-length')) > limit) return;
  const reader = response.clone().body.getReader();
  try {
    let bytes = 0;
    while (bytes <= limit) {
      const { done, value } = await reader.read();
      if (done) return;
      bytes += value.byteLength;
    }
    // The other branch of the tee is still being consumed by the browser.
    void reader.cancel().catch(() => {});
  } finally {
    reader.releaseLock();
  }
}

export async function recover(request, send = fetch, delay = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  for (let attempt = 0; ; attempt++) {
    try {
      // Pass HTTP responses through verbatim, including 404s, 429s and redirects.
      const response = await send(request);
      // Headers can arrive before a connection reset. Check small static transfers
      // before handing them off. Leave HTML streaming and preserve the original response.
      const path = new URL(request.url).pathname;
      if (response.status === 200 && !response.redirected && response.body &&
          (path.startsWith('/_astro/') || path.startsWith('/examples/'))) {
        await checkTransfer(response);
      }
      return response;
    } catch (error) {
      if (!(error instanceof TypeError) || request.signal.aborted || attempt === 2) throw error;
      await delay(attempt === 0 ? 250 : 900);
      if (request.signal.aborted) throw error;
    }
  }
}
