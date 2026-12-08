const mode = document.body.dataset.mode;
const merge = mode === 'merge';
const form = document.querySelector('#page-form');
const input = document.querySelector('#files');
const order = document.querySelector('#file-order');
const status = document.querySelector('#status');
const submit = form.querySelector('button[type="submit"]');
const files = [];
const fileLimit = 50 * 1024 * 1024;

function renderOrder() {
  submit.disabled = files.length < (merge ? 2 : 1);
  if (!merge) return;
  order.replaceChildren(...files.map((file, index) => {
    const item = document.createElement('li');
    const title = document.createElement('span');
    title.textContent = file.name;
    item.append(title);
    for (const [label, offset] of [['Up', -1], ['Down', 1], ['Remove', 0]]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'button compact secondary';
      button.textContent = label;
      button.setAttribute('aria-label', `${label} ${file.name}`);
      const next = index + offset;
      button.disabled = next < 0 || next >= files.length;
      button.addEventListener('click', () => {
        if (offset) [files[index], files[next]] = [files[next], files[index]];
        else files.splice(index, 1);
        renderOrder();
        order.children[Math.min(next, files.length - 1)]?.querySelector('button:enabled')?.focus();
      });
      item.append(button);
    }
    return item;
  }));
}

input.addEventListener('change', () => {
  const added = Array.from(input.files);
  if (!added.length) return;
  const allowed = merge ? /\.(pdf|jpe?g|png)$/i : /\.pdf$/i;
  const pending = merge ? [...files, ...added] : added;
  if (merge) input.value = '';
  else files.length = 0;
  if (pending.some(file => !file.size || !allowed.test(file.name))) {
    status.textContent = merge ? 'Choose non-empty PDF, JPG or PNG files.' : 'Choose a non-empty PDF.';
  } else if (pending.length > 100 || pending.reduce((sum, file) => sum + file.size, 0) > fileLimit) {
    status.textContent = 'Choose up to 100 files and 50 MB total.';
  } else {
    files.splice(0, files.length, ...pending);
    status.textContent = merge ? `${files.length} files selected.` : `Selected ${files[0].name}.`;
  }
  renderOrder();
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (submit.disabled) return;
  const controls = [...form.querySelectorAll('input, select, button:not(:disabled)')];
  controls.forEach(control => { control.disabled = true; });
  status.textContent = 'Creating your PDF on this device…';
  let worker;
  const finish = (message) => {
    worker?.terminate();
    controls.forEach(control => { control.disabled = false; });
    status.textContent = message;
  };
  try {
    worker = new Worker('/page-tools/pdf-worker.js');
    worker.onerror = () => finish('Could not start PDF processing. Try reloading this page.');
    worker.onmessage = ({ data: { bytes, count, error } }) => {
      if (error) return finish(error);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = merge ? 'combined.pdf' : 'extracted-pages.pdf';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      finish(`PDF ready. ${count} ${count === 1 ? 'page' : 'pages'}.`);
    };
    worker.postMessage({
      files,
      mode,
      ranges: document.querySelector('#ranges')?.value,
      paper: document.querySelector('#paper')?.value,
    });
  } catch {
    finish('Could not start PDF processing. Try reloading this page.');
  }
});
