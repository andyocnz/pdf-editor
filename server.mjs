import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';

const files = new Map([
  ['/', 'index.html'],
  ['/styles.css', 'styles.css'],
  ['/app.js', 'app.js'],
  ['/pdf.js', 'pdf.js'],
  ['/icons.js', 'icons.js'],
  ['/pbiwise-logo.svg', 'pbiwise-logo.svg'],
  ['/pbiwise-icon.svg', 'pbiwise-icon.svg'],
  ['/vendor/pdf.mjs', 'node_modules/pdfjs-dist/build/pdf.mjs'],
  ['/vendor/pdf.worker.mjs', 'node_modules/pdfjs-dist/build/pdf.worker.mjs'],
  ['/vendor/pdf-lib.js', 'node_modules/pdf-lib/dist/pdf-lib.min.js'],
]);
const asset = /^\/vendor\/(cmaps|standard_fonts|wasm)\/[\w.-]+$/;
const pageTool = /^\/page-tools\/(?:merge\/|extract\/|(?:page-tools|pdf-worker)\.js|page-tools\.css)$/;
const brandAsset = /^\/brand\/(?:brand\.css|plus-jakarta-sans-latin(?:-ext)?\.woff2|OFL\.txt)$/;
const types = {
  html: 'text/html', css: 'text/css', js: 'text/javascript',
  mjs: 'text/javascript', svg: 'image/svg+xml', wasm: 'application/wasm', woff2: 'font/woff2', txt: 'text/plain',
};
const port = Number(process.env.PDF_EDITOR_PORT || 4173);
const base = `http://127.0.0.1:${port}`;
const headers = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' blob: data:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
};

const server = createServer(async (request, response) => {
  const pathname = request.url?.split('?')[0];
  const file = files.get(pathname) ?? (pageTool.test(pathname) || brandAsset.test(pathname)
    ? pathname.slice(1) + (pathname.endsWith('/') ? 'index.html' : '')
    : asset.test(pathname) ? `node_modules/pdfjs-dist/${pathname.slice('/vendor/'.length)}` : null);
  if (request.headers.host !== `127.0.0.1:${port}` && request.headers.host !== `localhost:${port}`) {
    response.writeHead(403, headers).end();
    return;
  }
  if (!file || !['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(404, headers).end();
    return;
  }
  try {
    const data = await readFile(new URL(file, import.meta.url));
    response.writeHead(200, {
      ...headers,
      'Content-Type': types[file.split('.').at(-1)] || 'application/octet-stream',
      'Content-Length': data.length,
    }).end(request.method === 'HEAD' ? undefined : data);
  } catch {
    response.writeHead(404, headers).end();
  }
});

server.on('error', async (error) => {
  if (error.code === 'EADDRINUSE' && process.argv.includes('--open')) {
    const response = await fetch(base, { signal: AbortSignal.timeout(1500) }).catch(() => null);
    if (response?.ok && (await response.text()).includes('id="pbiwise-pdf-app"')) {
      openBrowser();
      return;
    }
  }
  console.error(`Unable to start PBIWise PDF Editor on port ${port}. ${error.message}`);
  process.exitCode = 1;
});

function openBrowser() {
  if (process.platform === 'win32') {
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', base], { windowsHide: true });
  }
}

server.listen(port, '127.0.0.1', () => {
  console.log(`PBIWise PDF Editor is running at ${base}`);
  if (process.argv.includes('--open')) openBrowser();
});
