import { copyFile, cp, mkdir } from 'node:fs/promises';

const root = new URL('./', import.meta.url);
const output = new URL('dist/', root);
const vendor = new URL('vendor/', output);

await mkdir(vendor, { recursive: true });
await Promise.all([
  ...['index.html', 'styles.css', 'icons.js', 'app.js', 'pdf.js', 'pbiwise-logo.svg', 'pbiwise-icon.svg']
    .map((file) => copyFile(new URL(file, root), new URL(file, output))),
  ...['pdf.mjs', 'pdf.worker.mjs']
    .map((file) => copyFile(new URL(`node_modules/pdfjs-dist/build/${file}`, root), new URL(file, vendor))),
  copyFile(new URL('node_modules/pdf-lib/dist/pdf-lib.min.js', root), new URL('pdf-lib.js', vendor)),
  ...['cmaps', 'standard_fonts', 'wasm']
    .map((folder) => cp(new URL(`node_modules/pdfjs-dist/${folder}`, root), new URL(folder, vendor), { recursive: true })),
  cp(new URL('page-tools/', root), new URL('page-tools/', output), { recursive: true }),
  cp(new URL('brand/', root), new URL('brand/', output), { recursive: true }),
]);
