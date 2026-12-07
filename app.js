import { icon } from './icons.js';
import { exportPdf, loadPreview, openEditable, pageRotation, rectangle, renderPage, samplePdf, textEncoder } from './pdf.js';

const $ = (id) => document.getElementById(id);
const svgNode = (tag, attributes) => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
};
document.querySelectorAll('[data-icon]').forEach((element) => {
  element.innerHTML = icon(element.dataset.icon);
});

const toolDetails = {
  select: 'Select markup to move, edit, or remove it.',
  text: 'Click the page to place text.',
  draw: 'Drag on the page to draw.',
  highlight: 'Drag over an area to highlight it.',
  cover: 'Drag to cover an area visually. The original content remains in the PDF.',
};
const colors = { text: '#242238', draw: '#5944cf', highlight: '#ffdc4a' };
const history = [];
const future = [];
let bytes;
let preview;
let name;
let font;
let entries = [];
let originalEntries;
let savedEntries;
let current;
let tool = 'select';
let selected;
let zoom = null;
let pageView;
let renderedSource;
let renderToken = 0;
let thumbnails;
let gesture;
let textDraft;
let busy = false;

const entry = () => entries.find((page) => page.source === current);
const position = () => entries.findIndex((page) => page.source === current);
const selectedMark = () => entry()?.marks.find((mark) => mark.id === selected);
const dirty = () => preview && savedEntries !== entries;

function status(message) {
  $('status').textContent = message;
}

function refresh() {
  const ready = Boolean(preview);
  const index = position();
  const mark = selectedMark();
  $('document-title').hidden = !ready;
  $('page-count').textContent = entries.length;
  $('empty-pages').hidden = ready;
  $('page-actions').hidden = !ready;
  $('options').hidden = !ready;
  $('view-controls').hidden = !ready;
  $('paper-wrap').hidden = !ready;
  $('welcome').hidden = ready;
  $('filename').textContent = name || '';
  $('filename').title = name || '';
  $('download').disabled = !ready || busy;
  $('open').disabled = busy;
  $('choose').disabled = busy;
  $('sample').disabled = busy;
  $('previous').disabled = index <= 0;
  $('next').disabled = index >= entries.length - 1;
  $('move-up').disabled = index <= 0;
  $('move-down').disabled = index >= entries.length - 1;
  $('remove-page').disabled = entries.length <= 1;
  $('undo').disabled = !history.length;
  $('redo').disabled = !future.length;
  $('page-position').textContent = ready ? `${index + 1} / ${entries.length}` : '';
  $('tool-hint').textContent = toolDetails[tool];
  $('size-option').hidden = tool !== 'text';
  $('color-option').hidden = !colors[tool];
  if (colors[tool]) $('color').value = colors[tool];
  $('edit-mark').hidden = mark?.type !== 'text';
  $('delete-mark').hidden = !mark;
  $('overlay').dataset.tool = tool;
  document.querySelectorAll('[data-tool].tool').forEach((button) => {
    const active = button.dataset.tool === tool;
    button.disabled = !ready;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', active);
  });
  document.querySelectorAll('.page-card').forEach((button) => {
    const active = Number(button.dataset.source) === current;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
}

function setTool(next) {
  tool = next;
  selected = undefined;
  refresh();
  paintMarks();
}

async function loadFile(getBytes, fileName) {
  if (busy || (dirty() && !window.confirm('Discard unsaved edits and open another PDF?'))) return;
  busy = true;
  refresh();
  status('Opening PDF…');
  let task;
  try {
    const nextBytes = await getBytes();
    const editDoc = await openEditable(nextBytes);
    task = loadPreview(nextBytes);
    const nextPreview = await task.promise;
    if (!nextPreview.numPages || editDoc.getPageCount() !== nextPreview.numPages) {
      throw new Error('The PDF page structure could not be read consistently.');
    }
    font ||= await textEncoder();
    renderToken += 1;
    const previousPreview = preview;
    bytes = nextBytes;
    preview = nextPreview;
    if (previousPreview) void previousPreview.destroy().catch(() => {});
    name = fileName;
    entries = Array.from({ length: preview.numPages }, (_, i) => ({ source: i + 1, rotation: 0, marks: [] }));
    originalEntries = savedEntries = entries;
    current = 1;
    history.length = 0;
    future.length = 0;
    zoom = null;
    pageView = undefined;
    renderedSource = undefined;
    gesture = undefined;
    tool = 'select';
    selected = undefined;
    buildPageList();
    status('PDF opened');
    refresh();
    await showPage(true);
  } catch (error) {
    if (task && task !== preview?.loadingTask) void task.destroy().catch(() => {});
    const message = /encrypt|password/i.test(error.message)
      ? 'Open an unlocked copy to edit this PDF.'
      : 'Could not open this PDF. Check that the file is a valid PDF.';
    status(message);
  } finally {
    busy = false;
    refresh();
  }
}

function openFile(file) {
  if (file) void loadFile(async () => new Uint8Array(await file.arrayBuffer()), file.name);
}

function buildPageList() {
  thumbnails?.disconnect();
  const list = $('page-list');
  const document = preview;
  thumbnails = new IntersectionObserver((items, observer) => {
    for (const item of items) {
      if (!item.isIntersecting) continue;
      observer.unobserve(item.target);
      const { source, rotation } = item.target.dataset;
      void document.getPage(Number(source)).then((page) => {
        if (!item.target.isConnected) return;
        const angle = pageRotation(page, { rotation: Number(rotation) });
        const size = page.getViewport({ scale: 1, rotation: angle });
        const viewport = page.getViewport({ scale: Math.min(112 / size.width, 130 / size.height), rotation: angle });
        return renderPage(item.target.querySelector('canvas'), page, viewport, 220);
      }).catch(() => {});
    }
  }, { root: list, rootMargin: '160px' });
  const buttons = entries.map((page, index) => {
    const button = window.document.createElement('button');
    button.className = 'page-card';
    button.dataset.source = page.source;
    button.dataset.rotation = page.rotation;
    button.setAttribute('aria-label', `Page ${index + 1}`);
    button.innerHTML = `<span class="thumbnail"><canvas aria-hidden="true"></canvas></span><span>${index + 1}</span>`;
    button.addEventListener('click', () => goTo(page.source));
    return button;
  });
  list.replaceChildren(...buttons);
  buttons.forEach((button) => thumbnails.observe(button));
}

async function showPage(resetScroll = false) {
  if (!preview || !entry()) return;
  const token = ++renderToken;
  const source = current;
  const activeEntry = entry();
  try {
    const page = await preview.getPage(source);
    if (token !== renderToken) return;
    const angle = pageRotation(page, activeEntry);
    const unit = page.getViewport({ scale: 1, rotation: angle });
    const margin = $('viewport').clientWidth <= 620 ? 28 : 96;
    const available = Math.max(100, $('viewport').clientWidth - margin);
    const scale = zoom ?? Math.min(1.35, available / unit.width);
    const viewport = page.getViewport({ scale, rotation: angle });
    const overlay = $('overlay');
    const canvas = document.createElement('canvas');
    canvas.id = 'page-canvas';
    canvas.setAttribute('aria-label', `Preview of page ${position() + 1}`);
    await renderPage(canvas, page, viewport);
    if (token !== renderToken) return;
    $('page-canvas').replaceWith(canvas);
    $('paper').style.width = `${viewport.width}px`;
    $('paper').style.height = `${viewport.height}px`;
    overlay.setAttribute('viewBox', `0 0 ${unit.width} ${unit.height}`);
    pageView = { page, unit, angle };
    renderedSource = source;
    $('zoom-fit').textContent = `${Math.round(scale * 100)}%`;
    paintMarks();
    if (resetScroll) $('viewport').scrollTo(0, 0);
  } catch (error) {
    if (token === renderToken) status(`Could not display this page. ${error.message}`);
  }
}

function goTo(source) {
  if (current === source || !entries.some((page) => page.source === source)) return;
  current = source;
  selected = undefined;
  gesture = undefined;
  refresh();
  void showPage(true);
  $('page-list').querySelector('.active')?.scrollIntoView({ block: 'nearest' });
}

function replaceEntries(next, nextCurrent = current, rebuild = false) {
  history.push({ entries, current });
  future.length = 0;
  entries = next;
  current = nextCurrent;
  updateDocument(rebuild);
}

function updateDocument(rebuild) {
  if (rebuild) {
    gesture = undefined;
    buildPageList();
    void showPage();
  }
  if (!selectedMark()) selected = undefined;
  refresh();
  paintMarks();
  status(dirty() ? 'Unsaved edits' : 'PDF ready');
}

function travel(from, to) {
  const snapshot = from.pop();
  if (!snapshot) return;
  const rebuild = current !== snapshot.current || entries.length !== snapshot.entries.length ||
    entries.some((page, index) => page.source !== snapshot.entries[index].source || page.rotation !== snapshot.entries[index].rotation);
  to.push({ entries, current });
  ({ entries, current } = snapshot);
  selected = undefined;
  updateDocument(rebuild);
}

function changeMarks(next) {
  replaceEntries(entries.map((page) => page.source === current ? { ...page, marks: next } : page));
}

function deleteMark() {
  if (!selectedMark()) return;
  changeMarks(entry().marks.filter((mark) => mark.id !== selected));
}

function movePage(step) {
  const index = position();
  const target = index + step;
  if (target < 0 || target >= entries.length) return;
  const next = entries.slice();
  [next[index], next[target]] = [next[target], next[index]];
  replaceEntries(next, current, true);
  $('page-list').querySelector('.active')?.scrollIntoView({ block: 'nearest' });
}

function coordinates(event, angle = pageView.angle) {
  const overlay = $('overlay');
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(overlay.getScreenCTM().inverse());
  const source = pageView.unit.convertToPdfPoint(
    Math.max(0, Math.min(pageView.unit.width, point.x)),
    Math.max(0, Math.min(pageView.unit.height, point.y)),
  );
  const unit = pageView.page.getViewport({ scale: 1, rotation: angle });
  const [x, y] = unit.convertToViewportPoint(...source);
  return { x, y };
}

function markTransform(angle) {
  if (angle === pageView.angle) return '';
  const original = pageView.page.getViewport({ scale: 1, rotation: angle });
  const toCurrent = (x, y) => pageView.unit.convertToViewportPoint(...original.convertToPdfPoint(x, y));
  const [x, y] = toCurrent(0, 0);
  const [rightX, rightY] = toCurrent(1, 0);
  const [downX, downY] = toCurrent(0, 1);
  return `matrix(${rightX - x} ${rightY - y} ${downX - x} ${downY - y} ${x} ${y})`;
}

function markElement(mark) {
  const group = svgNode('g', { 'data-mark': mark.id, transform: markTransform(mark.angle) });
  if (mark.type === 'text') {
    const text = svgNode('text', { fill: mark.color, 'font-size': mark.size, 'font-family': 'Arial, sans-serif', 'xml:space': 'preserve' });
    mark.text.split('\n').forEach((line, index) => {
      const span = svgNode('tspan', { x: mark.x, y: mark.y + mark.size * (1 + index * 1.2) });
      span.textContent = line;
      text.append(span);
    });
    group.append(text);
  } else if (mark.type === 'draw') {
    if (mark.points.length === 1) {
      group.append(svgNode('circle', { cx: mark.points[0].x, cy: mark.points[0].y, r: 1.25, fill: mark.color }));
    } else {
      group.append(svgNode('polyline', {
        points: mark.points.map(({ x, y }) => `${x},${y}`).join(' '),
        fill: 'none', stroke: mark.color, 'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
      }));
    }
  } else {
    const { x, y, width, height } = mark;
    group.append(svgNode('rect', { x, y, width, height, fill: mark.color, opacity: mark.type === 'highlight' ? 0.36 : 1 }));
  }
  return group;
}

function paintMarks() {
  if (!pageView || current !== renderedSource) return;
  const draft = gesture?.mark;
  const marks = entry().marks.filter((mark) => mark.id !== draft?.id);
  if (draft) {
    if (gesture.moving) marks.splice(entry().marks.findIndex((mark) => mark.id === draft.id), 0, draft);
    else marks.push(draft);
  }
  const elements = marks.map(markElement);
  $('overlay').replaceChildren(...elements);
  const active = elements.find((element) => element.dataset.mark === selected);
  if (active) {
    const { x, y, width, height } = active.getBBox();
    active.append(svgNode('rect', {
      class: 'selection', x: x - 4, y: y - 4, width: width + 8, height: height + 8,
    }));
  }
}

function textDialog(mark, editing = false) {
  textDraft = { mark, editing };
  $('text-title').textContent = editing ? 'Edit text' : 'Add text';
  $('text-value').value = mark.text || '';
  $('text-error').hidden = true;
  $('text-dialog').showModal();
  $('text-value').focus();
}

function startGesture(event) {
  if (!pageView || current !== renderedSource || pageView.angle !== pageRotation(pageView.page, entry()) ||
      event.button !== 0 || gesture) return;
  const overlay = $('overlay');
  if (tool === 'select') {
    selected = event.target.closest('[data-mark]')?.dataset.mark;
    const mark = selectedMark();
    refresh();
    paintMarks();
    if (!mark) return;
    gesture = { id: event.pointerId, moving: mark, start: coordinates(event, mark.angle), mark };
  } else {
    const start = coordinates(event);
    const mark = {
      id: crypto.randomUUID(), type: tool, angle: pageView.angle,
      color: colors[tool] || '#ffffff', ...start,
    };
    if (tool === 'text') {
      textDialog({ ...mark, size: Math.max(8, Math.min(96, Number($('size').value) || 18)) });
      return;
    }
    gesture = {
      id: event.pointerId, start,
      mark: tool === 'draw' ? { ...mark, points: [start] } : { ...mark, width: 0, height: 0 },
    };
  }
  overlay.setPointerCapture(event.pointerId);
  event.preventDefault();
  paintMarks();
}

function moveGesture(event) {
  if (!gesture || event.pointerId !== gesture.id) return;
  const { mark, moving, start } = gesture;
  const point = coordinates(event, mark.angle);
  if (moving) {
    const dx = point.x - start.x;
    const dy = point.y - start.y;
    if (Math.hypot(dx, dy) < 1) {
      gesture.mark = moving;
    } else if (moving.points) {
      gesture.mark = { ...moving, points: moving.points.map(({ x, y }) => ({ x: x + dx, y: y + dy })) };
    } else {
      gesture.mark = { ...moving, x: moving.x + dx, y: moving.y + dy };
    }
  } else if (mark.type === 'draw') {
    const last = mark.points.at(-1);
    if (Math.hypot(point.x - last.x, point.y - last.y) < 0.8) return;
    mark.points.push(point);
  } else {
    Object.assign(mark, rectangle(start, point));
  }
  paintMarks();
}

function finishGesture(event) {
  if (!gesture || event.pointerId !== gesture.id) return;
  if (event.type === 'pointerup') moveGesture(event);
  const { mark, moving } = gesture;
  gesture = undefined;
  if (event.type !== 'pointerup' || moving === mark || (!moving && !mark.points && (mark.width < 2 || mark.height < 2))) {
    paintMarks();
    return;
  }
  changeMarks(moving ? entry().marks.map((item) => item.id === mark.id ? mark : item) : [...entry().marks, mark]);
}

async function download() {
  if (!preview || busy) return;
  const snapshot = entries;
  busy = true;
  refresh();
  status('Preparing download…');
  try {
    const result = snapshot === originalEntries
      ? bytes
      : await exportPdf(bytes, preview, snapshot);
    const url = URL.createObjectURL(new Blob([result], { type: 'application/pdf' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${name.replace(/\.pdf$/i, '')}-edited.pdf`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    savedEntries = snapshot;
    status(dirty() ? 'PDF downloaded · Unsaved edits' : 'PDF downloaded');
  } catch (error) {
    status(`Could not export PDF. ${error.message}`);
  } finally {
    busy = false;
    refresh();
  }
}

function adjustZoom(factor) {
  if (!pageView) return;
  const displayed = parseFloat($('paper').style.width) / pageView.unit.width;
  zoom = Math.max(0.25, Math.min(4, (zoom ?? displayed) * factor));
  void showPage();
}

$('open').addEventListener('click', () => $('file').click());
$('choose').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', (event) => {
  openFile(event.target.files[0]);
  event.target.value = '';
});
$('sample').addEventListener('click', () => void loadFile(samplePdf, 'Studio planning.pdf'));
$('download').addEventListener('click', () => void download());
$('tools').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-tool]');
  if (button && preview) setTool(button.dataset.tool);
});
$('color').addEventListener('input', (event) => { colors[tool] = event.target.value; });
$('undo').addEventListener('click', () => travel(history, future));
$('redo').addEventListener('click', () => travel(future, history));
$('previous').addEventListener('click', () => goTo(entries[position() - 1]?.source));
$('next').addEventListener('click', () => goTo(entries[position() + 1]?.source));
$('move-up').addEventListener('click', () => movePage(-1));
$('move-down').addEventListener('click', () => movePage(1));
$('rotate').addEventListener('click', () => {
  replaceEntries(entries.map((page) => page.source === current ? { ...page, rotation: (page.rotation + 90) % 360 } : page), current, true);
});
$('remove-page').addEventListener('click', () => {
  if (entries.length <= 1) return;
  const index = position();
  const next = entries.filter((page) => page.source !== current);
  replaceEntries(next, next[Math.min(index, next.length - 1)].source, true);
});
$('zoom-fit').addEventListener('click', () => { zoom = null; void showPage(); });
$('zoom-in').addEventListener('click', () => adjustZoom(1.2));
$('zoom-out').addEventListener('click', () => adjustZoom(1 / 1.2));
$('delete-mark').addEventListener('click', deleteMark);
$('edit-mark').addEventListener('click', () => textDialog(selectedMark(), true));
$('overlay').addEventListener('pointerdown', startGesture);
$('overlay').addEventListener('pointermove', moveGesture);
$('overlay').addEventListener('pointerup', finishGesture);
$('overlay').addEventListener('pointercancel', finishGesture);
$('cancel-text').addEventListener('click', () => $('text-dialog').close());
$('text-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const text = $('text-value').value.trimEnd().replaceAll('\t', '    ');
  if (!text.trim()) return;
  try {
    text.split('\n').forEach((line) => font.encodeText(line));
  } catch {
    $('text-error').textContent = 'Some characters are unavailable in this font. Try plain Latin text and punctuation.';
    $('text-error').hidden = false;
    return;
  }
  const { mark, editing } = textDraft;
  const next = { ...mark, text };
  if (editing) changeMarks(entry().marks.map((item) => item.id === next.id ? next : item));
  else changeMarks([...entry().marks, next]);
  $('text-dialog').close();
});

let dragDepth = 0;
window.addEventListener('dragenter', (event) => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  dragDepth += 1;
  $('drop-zone').classList.add('dragging');
  $('drop-overlay').hidden = !preview;
});
window.addEventListener('dragover', (event) => {
  if (event.dataTransfer.types.includes('Files')) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }
});
window.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) {
    $('drop-overlay').hidden = true;
    $('drop-zone').classList.remove('dragging');
  }
});
window.addEventListener('drop', (event) => {
  if (!event.dataTransfer.files.length) return;
  event.preventDefault();
  dragDepth = 0;
  $('drop-overlay').hidden = true;
  $('drop-zone').classList.remove('dragging');
  openFile(event.dataTransfer.files[0]);
});

window.addEventListener('keydown', (event) => {
  if (!preview || $('text-dialog').open || event.target.matches('input, textarea, select')) return;
  const key = event.key.toLowerCase();
  if (event.ctrlKey || event.metaKey) {
    if (key === 'z' || key === 'y') {
      event.preventDefault();
      if (key === 'y' || event.shiftKey) travel(future, history);
      else travel(history, future);
    }
    return;
  }
  const shortcut = { v: 'select', t: 'text', d: 'draw', h: 'highlight', w: 'cover', escape: 'select' }[key];
  if (shortcut) setTool(shortcut);
  else if (key === 'delete' && selectedMark()) deleteMark();
});
window.addEventListener('beforeunload', (event) => {
  if (dirty()) event.preventDefault();
});
let observedWidth;
new ResizeObserver(() => {
  const width = $('viewport').clientWidth;
  if (width !== observedWidth && preview && zoom === null) void showPage();
  observedWidth = width;
}).observe($('viewport'));

refresh();
