import { getDocument, GlobalWorkerOptions } from '/vendor/pdf.mjs';

GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.mjs';

const { PDFDocument, StandardFonts, rgb, degrees, LineCapStyle } = window.PDFLib;

export function loadPreview(bytes) {
  return getDocument({
    data: bytes.slice(),
    cMapUrl: '/vendor/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/vendor/standard_fonts/',
    wasmUrl: '/vendor/wasm/',
    isEvalSupported: false,
  });
}

const normalize = (angle) => ((angle % 360) + 360) % 360;
export const pageRotation = (pdfPage, entry) => normalize(pdfPage.rotate + entry.rotation);

export async function renderPage(canvas, page, viewport, sizeLimit = 4096) {
  const density = Math.min(devicePixelRatio || 1, sizeLimit / Math.max(viewport.width, viewport.height));
  canvas.width = Math.max(1, Math.round(viewport.width * density));
  canvas.height = Math.max(1, Math.round(viewport.height * density));
  await page.render({
    canvas,
    viewport,
    transform: [canvas.width / viewport.width, 0, 0, canvas.height / viewport.height, 0, 0],
  }).promise;
}

export function rectangle(a, b) {
  return {
    x: Math.min(a.x, b.x), y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y),
  };
}

function colorOf(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return rgb((value >>> 16) / 255, ((value >>> 8) & 255) / 255, (value & 255) / 255);
}

// Each mark keeps the page orientation from when it was added.
// All dimensions are at PDF.js scale 1 so zoom never affects the exported size.
function drawMark(page, source, font, mark) {
  const viewport = source.getViewport({ scale: 1, rotation: mark.angle });
  const toPDF = (x, y) => {
    const [pdfX, pdfY] = viewport.convertToPdfPoint(x, y);
    return { x: pdfX, y: pdfY };
  };
  const zero = toPDF(0, 0);
  const unit = toPDF(1, 0);
  const ratio = Math.hypot(unit.x - zero.x, unit.y - zero.y);
  const color = colorOf(mark.color);

  if (mark.type === 'text') {
    mark.text.split('\n').forEach((line, index) => {
      if (!line) return;
      page.drawText(line, {
        ...toPDF(mark.x, mark.y + mark.size * (1 + index * 1.2)),
        font, size: mark.size * ratio, color, rotate: degrees(mark.angle),
      });
    });
    return;
  }

  if (mark.type === 'draw') {
    const thickness = 2.5 * ratio;
    const points = mark.points.map(({ x, y }) => toPDF(x, y));
    if (points.length === 1) {
      page.drawCircle({ ...points[0], size: thickness / 2, color });
    }
    for (let i = 1; i < points.length; i += 1) {
      page.drawLine({
        start: points[i - 1], end: points[i], thickness, color, lineCap: LineCapStyle.Round,
      });
    }
    return;
  }

  const a = toPDF(mark.x, mark.y);
  const b = toPDF(mark.x + mark.width, mark.y + mark.height);
  page.drawRectangle({
    ...rectangle(a, b), color, opacity: mark.type === 'highlight' ? 0.36 : 1,
  });
}

export async function openEditable(bytes) {
  return PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true });
}

export async function textEncoder() {
  const doc = await PDFDocument.create();
  return doc.embedFont(StandardFonts.Helvetica);
}

export async function exportPdf(bytes, preview, entries) {
  const doc = await openEditable(bytes);
  const pages = doc.getPages();
  const font = entries.some((entry) => entry.marks.some((mark) => mark.type === 'text'))
    ? await doc.embedFont(StandardFonts.Helvetica)
    : null;

  for (const entry of entries) {
    const page = pages[entry.source - 1];
    if (!entry.rotation && !entry.marks.length) continue;
    const source = await preview.getPage(entry.source);
    if (entry.rotation) page.setRotation(degrees(pageRotation(source, entry)));
    for (const mark of entry.marks) drawMark(page, source, font, mark);
  }

  if (entries.length !== pages.length || entries.some((entry, index) => entry.source !== index + 1)) {
    // Reinsert the same page objects to retain references from the document catalog.
    for (let i = pages.length - 1; i >= 0; i -= 1) doc.removePage(i);
    for (const entry of entries) doc.addPage(pages[entry.source - 1]);
  }
  return doc.save({ updateFieldAppearances: false });
}

export async function samplePdf() {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.11, 0.10, 0.18);
  const muted = rgb(0.36, 0.34, 0.46);
  const accent = rgb(0.34, 0.24, 0.78);
  const paper = [540, 680];
  const page = doc.addPage(paper);
  page.drawRectangle({ x: 0, y: 670, width: 540, height: 10, color: accent });
  const text = (value, x, y, size, font = regular, color = ink) =>
    page.drawText(value, { x, y, size, font, color });
  text('PROJECT NOTES', 44, 616, 11, bold, accent);
  text('Studio planning', 44, 566, 36, bold);
  text('Working notes for the next design review', 45, 534, 14, regular, muted);
  page.drawRectangle({ x: 44, y: 500, width: 452, height: 1, color: rgb(0.86, 0.85, 0.91) });
  const items = ['Confirm the review date and invite the team.', 'Collect the latest drafts in the project folder.', 'Write down any decisions that need a follow-up.'];
  items.forEach((item, index) => {
    const y = 454 - index * 42;
    page.drawRectangle({ x: 44, y: y - 1, width: 12, height: 12, borderWidth: 1, borderColor: muted });
    text(item, 68, y, 13);
  });
  text('Notes', 44, 290, 17, bold);
  [250, 213, 176].forEach((y) => {
    page.drawRectangle({ x: 44, y, width: 452, height: 1, color: rgb(0.90, 0.89, 0.94) });
  });
  const second = doc.addPage(paper);
  second.drawText('Follow-up', { x: 44, y: 566, size: 36, font: bold, color: ink });
  second.drawText('Use this page for meeting notes and next steps.', { x: 44, y: 527, size: 14, font: regular, color: muted });
  return doc.save();
}
