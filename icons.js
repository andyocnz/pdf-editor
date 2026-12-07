const paths = {
  logo: '<path d="M7 3h7l4 4v14H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M13 3v5h5M8.5 12.5h6M8.5 16h5"/>',
  file: '<path d="M6 3h8l4 4v14H6zM14 3v5h4"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  upload: '<path d="M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
  cursor: '<path d="m5 3 14 9-7 1-3 7z"/>',
  text: '<path d="M4 6V4h16v2M12 4v16m-4 0h8"/>',
  pen: '<path d="m4 20 4.5-1 11-11a2.5 2.5 0 0 0-3.5-3.5l-11 11L4 20Zm10-13 3 3"/>',
  highlight: '<path d="m6 15 8.5-11 5 4-8.5 11zM6 15l-2 4 4 1 3-1M3 22h18"/>',
  cover: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 10h8m-8 4h8"/>',
  undo: '<path d="M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-2"/>',
  redo: '<path d="m16 5 4 4-4 4m4-4H10a5 5 0 0 0 0 10h2"/>',
  left: '<path d="m14 6-6 6 6 6"/>', right: '<path d="m10 6 6 6-6 6"/>',
  up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  rotate: '<path d="M4 10a8 8 0 1 1 2 7M4 5v5h5"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>',
  'arrow-right': '<path d="M4 12h15m-6-6 6 6-6 6"/>',
};

export function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}
