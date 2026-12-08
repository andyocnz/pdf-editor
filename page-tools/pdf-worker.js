importScripts('/vendor/pdf-lib.js');

const { PDFDocument, PDFName } = self.PDFLib;
const pageLimit = 500;

function selectedPages(raw, count) {
  const pages = new Set();
  for (const piece of raw.trim().split(',')) {
    const match = piece.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!match) throw new Error('Enter page numbers or ranges separated by commas.');
    const start = Number(match[1]);
    const end = Number(match[2] ?? start);
    if (start < 1 || end < start || end > count) {
      throw new Error(`Use ascending ranges within pages 1 to ${count}.`);
    }
    if (end - start + 1 > pageLimit) throw new Error('Select up to 500 pages.');
    for (let number = start; number <= end; number += 1) pages.add(number - 1);
    if (pages.size > pageLimit) throw new Error('Select up to 500 pages.');
  }
  return [...pages];
}

async function loadPdf(file) {
  let document;
  try {
    document = await PDFDocument.load(await file.arrayBuffer(), {
      updateMetadata: false,
      throwOnInvalidObject: true,
    });
  } catch {
    throw new Error(`Could not open "${file.name}". Use a valid, unlocked PDF.`);
  }
  if (document.catalog.has(PDFName.of('AcroForm'))) {
    throw new Error(`"${file.name}" contains a form or signature. Use a flattened, unsigned copy.`);
  }
  return document;
}

async function addPhoto(output, file, paper) {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error(`Could not read "${file.name}". Use a valid JPG or PNG.`);
  try {
    const png = /\.png$/i.test(file.name);
    const scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const imageBlob = await canvas.convertToBlob({ type: png ? 'image/png' : 'image/jpeg', quality: 0.9 });
    const bytes = await imageBlob.arrayBuffer();
    const image = png ? await output.embedPng(bytes) : await output.embedJpg(bytes);
    const size = paper === 'letter' ? [612, 792] : [595.28, 841.89];
    const page = output.addPage(size);
    const { width, height } = image.scaleToFit(size[0] - 48, size[1] - 48);
    page.drawImage(image, { x: (size[0] - width) / 2, y: (size[1] - height) / 2, width, height });
  } finally {
    bitmap.close();
  }
}

self.onmessage = async ({ data: { files, mode, ranges, paper } }) => {
  try {
    const output = await PDFDocument.create();
    for (const file of files) {
      if (!/\.pdf$/i.test(file.name)) {
        if (output.getPageCount() >= pageLimit) throw new Error('The combined PDF can have up to 500 pages.');
        await addPhoto(output, file, paper);
        continue;
      }
      const source = await loadPdf(file);
      const count = source.getPageCount();
      if (mode === 'merge' && output.getPageCount() + count > pageLimit) {
        throw new Error('The combined PDF can have up to 500 pages.');
      }
      const indexes = mode === 'extract' ? selectedPages(ranges, count) : source.getPageIndices();
      const pages = await output.copyPages(source, indexes);
      for (const page of pages) output.addPage(page);
    }
    if (!output.getPageCount()) throw new Error('No pages were found in the selected files.');
    const bytes = await output.save({ updateFieldAppearances: false });
    self.postMessage({ bytes, count: output.getPageCount() }, [bytes.buffer]);
  } catch (error) {
    self.postMessage({ error: error.message || 'Could not create the PDF.' });
  }
};
