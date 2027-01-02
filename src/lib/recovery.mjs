// No Cache Storage, auth calls, mutations or downloads from other hosts.
export function eligible(request, origin, pages) {
  if (request.method !== 'GET' || request.headers.has('Range')) return false;
  const url = new URL(request.url);
  if (url.origin !== origin) return false;
  if (/^\/examples\/(csv-import-review|lookup|mapper|merge|subtract|update|rollback|foreign|remap|template|picklist)\.zip$/.test(url.pathname)) return true;
  if (request.mode === 'navigate') return pages.has(url.pathname);
  return url.pathname.startsWith('/_astro/') && ['style','script','worker','font','image'].includes(request.destination);
}

// Compressed and chunked responses may have no Content-Length. Read a bounded
// prefix of the decoded stream, leaving the actual response intact for the browser.
async function checkTransfer(response, limit) {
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

// Only build-time content goes into the worker. Never embed a request URL,
// a page response, a file, or any session data in this document.
const embeddedKit = null; // replaced by the release build

// Exhausted navigation retries must never masquerade as a successful page.
export function connectionHelp(kit = embeddedKit) {
  if (kit) {
    return new Response(kit.html, {status:503, headers:{
      'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'none'; script-src 'sha256-" + kit.hash +
        "'; style-src 'unsafe-inline'; worker-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      'Referrer-Policy':'no-referrer',
    }});
  }
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Connection interrupted | FOVIQ Tools</title>
<style>body{font:17px/1.6 system-ui;max-width:34rem;margin:12vh auto;padding:1.25rem;color:#182034}
a{color:#2941bc}h1{line-height:1.15}strong{color:#4838aa}</style>
<main><strong>FOVIQ Tools</strong><h1>Connection interrupted</h1>
<p>This page could not load after three attempts. Check your connection, then <a href="">try again</a>.</p>
<p>If you can reach GitHub, <a href="https://github.com/tamurtariq/spreadsheet-health-checker/releases/latest/download/foviq-csv-offline.zip">download the offline CSV tools</a>. Unzip the folder and open index.html in your browser.</p></main></html>`, {
    status:503, headers:{
      'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
      'Referrer-Policy':'no-referrer',
    },
  });
}

export async function recover(request, send = fetch, delay = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  for (let attempt = 0; ; attempt++) {
    try {
      // Pass HTTP responses through verbatim, including 404s, 429s and redirects.
      const response = await send(request);
      // Headers can arrive before a connection reset. Check small static transfers
      // and short documents before returning the original response.
      const path = new URL(request.url).pathname;
      if (response.status === 200 && !response.redirected && response.body &&
          (path.startsWith('/_astro/') || path.startsWith('/examples/'))) {
        await checkTransfer(response, 512 * 1024);
      } else if (request.mode==='navigate' && response.status===200 && !response.redirected &&
          response.body && response.headers.get('content-type')?.startsWith('text/html')) {
        await checkTransfer(response, 96 * 1024);
      }
      return response;
    } catch (error) {
      if (!(error instanceof TypeError) || request.signal.aborted) throw error;
      if (attempt === 2) {
        if (request.mode==='navigate' && request.destination==='document' && request.method==='GET') {
          return connectionHelp();
        }
        throw error;
      }
      await delay(attempt === 0 ? 250 : 900);
      if (request.signal.aborted) throw error;
    }
  }
}
